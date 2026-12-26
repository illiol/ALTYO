import { gainText, hasAltitude } from '../lib/elevation';
import { pluriel } from '../lib/pluriel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { BASE_LABEL, choicesAt, isBaseError, loadBaseChoice, mapOptionsOf, rasterOf, resolveBase, saveBaseChoice, styleOf, type BaseChoice } from '../lib/basemaps';
import { RECENT_DAYS, availableSports, availableYears, buildHeat, buildTimeline, filterActivities, nearestActivity, summaryAt, timelineGeoJson, type HistoryFilter } from '../lib/historyMap';
import { buildActivitySummary, indexAtKm, profileOf } from '../lib/altyoMapData';
import { BottomSheet } from './BottomSheet';
import { activityTitle } from '../lib/journal';
import { mapColor } from '../lib/theme';
import { ElevationProfile } from './ElevationProfile';
import { formatDuration, formatNumber } from '../lib/format';

// Lu à l'affichage : un template v6 apporte ses propres couleurs
const heatStyle = () => [
  { lvl: 1, color: mapColor('--z2', '#0072FF'), width: 2, opacity: 0.6 },
  { lvl: 2, color: mapColor('--z3', '#00D2FF'), width: 2.5, opacity: 0.75 },
  { lvl: 3, color: mapColor('--z4', '#FF9500'), width: 3, opacity: 0.9 },
  { lvl: 4, color: mapColor('--z5', '#FF6B00'), width: 3.5, opacity: 1 }
];
const PLAY_SECONDS = 12; // durée de la lecture de toute la chronologie
const EMPTY = { type: 'FeatureCollection' as const, features: [] as any[] };

/** Toutes vos traces sur une carte : chaleur (nombre de passages) ou chronologie (les sorties apparaissent au fil des dates). */
export const HistoryMapView: React.FC<{ activities: ActivityRecord[]; mode?: 'chaleur' | 'temps'; onOpenActivity?: (id: string) => void; views?: React.ReactNode }> = ({ activities, mode: forcedMode, onOpenActivity, views }) => {
  const [ownMode, setMode] = useState<'chaleur' | 'temps'>('chaleur');
  const mode = forcedMode ?? ownMode; // imposé par l'écran Cartes (qui porte alors le choix chaleur / temps)
  const [filter, setFilter] = useState<HistoryFilter>({ sport: 'all', year: 'all' });
  const [baseChoice, setBaseChoice] = useState<BaseChoice>(loadBaseChoice);
  useEffect(() => { saveBaseChoice(baseChoice); }, [baseChoice]);
  const [tileError, setTileError] = useState('');
  const [mapGen, setMapGen] = useState(0); // +1 à chaque carte prête : les effets de données se rejouent sur la nouvelle carte
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<ActivityRecord | null>(null); // trace touchée : panneau glissant
  const pickRef = useRef<(lon: number, lat: number, zoom: number) => void>(() => {});
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const years = useMemo(() => availableYears(activities), [activities]);
  const sports = useMemo(() => availableSports(activities), [activities]);
  const filtered = useMemo(() => filterActivities(activities, filter), [activities, filter]);
  const timeline = useMemo(() => buildTimeline(filtered), [filtered]);
  const heat = useMemo(() => (mode === 'chaleur' ? buildHeat(filtered) : null), [filtered, mode]);
  const summary = summaryAt(timeline, cursor);
  // « Plan » ou « Photo » : IGN si la première sortie est en France, sinon plan OpenStreetMap / satellite
  const first = useMemo(() => activities.find((a) => a.points.length >= 2)?.points[0], [activities]);
  const baseLayer = resolveBase(baseChoice, first?.lat ?? 45, first?.lon ?? 6.5);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hasData = filtered.length > 0;
  const viewRef = useRef<{ center: [number, number]; zoom: number } | null>(null); // conservé quand on change de fond
  const fittedRef = useRef<unknown>(null);

  // Fond de carte : la carte est recréée seulement quand le fond change
  useEffect(() => {
    if (!containerRef.current || !hasData) return;
    const raster = rasterOf(baseLayer);
    setTileError('');
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: raster
        ? {
            version: 8,
            sources: { baseRaster: { type: 'raster', tiles: [raster.url], tileSize: 256, attribution: raster.attribution, ...(raster.maxzoom ? { maxzoom: raster.maxzoom } : {}) } },
            layers: [{ id: 'base-layer', type: 'raster', source: 'baseRaster' }]
          }
        : styleOf(baseLayer),
      ...mapOptionsOf(baseLayer),
      center: viewRef.current?.center ?? [6.5, 45], zoom: viewRef.current?.zoom ?? 5
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.on('error', (e: any) => { if (isBaseError(baseLayer, e?.sourceId)) setTileError(`Fond « ${BASE_LABEL[baseLayer]} » indisponible (réseau ou serveur). Essaie l’autre fond.`); });
    map.on('load', () => {
      map.addSource('heat', { type: 'geojson', data: EMPTY });
      // liseré blanc sous les traces : lisible sur un fond clair (topo, plan) comme sombre (satellite)
      map.addLayer({ id: 'heat-casing', type: 'line', source: 'heat', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } });
      for (const s of heatStyle()) map.addLayer({ id: `heat-${s.lvl}`, type: 'line', source: 'heat', filter: ['==', ['get', 'lvl'], s.lvl], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': s.color, 'line-width': s.width, 'line-opacity': s.opacity } });
      map.addSource('time', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'time-casing', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } });
      map.addLayer({ id: 'time-old', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0072FF', 'line-width': 2.5, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'time-recent', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ef4444', 'line-width': 4, 'line-opacity': 1 } });
      map.addSource('sel', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'sel-casing', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } });
      map.addLayer({ id: 'sel-line', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E5484D', 'line-width': 5 } });
      // Toucher une trace : tolérance de 24 pixels, convertie en distance au sol au zoom courant
      map.on('click', (e) => pickRef.current(e.lngLat.lng, e.lngLat.lat, map.getZoom()));
      mapRef.current = map;
      setMapGen((g) => g + 1);
    });
    return () => { const c = map.getCenter(); viewRef.current = { center: [c.lng, c.lat], zoom: map.getZoom() }; map.remove(); mapRef.current = null; };
  }, [baseLayer, hasData]);

  // Données et cadrage : à chaque changement de filtre ou de mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const heatVisible = mode === 'chaleur', timeVisible = mode === 'temps';
    for (const id of ['heat-casing', ...heatStyle().map((s) => `heat-${s.lvl}`)]) map.setLayoutProperty(id, 'visibility', heatVisible ? 'visible' : 'none');
    map.setLayoutProperty('time-casing', 'visibility', timeVisible ? 'visible' : 'none');
    map.setLayoutProperty('time-old', 'visibility', timeVisible ? 'visible' : 'none');
    map.setLayoutProperty('time-recent', 'visibility', timeVisible ? 'visible' : 'none');
    (map.getSource('heat') as maplibregl.GeoJSONSource).setData(heat ? { type: 'FeatureCollection', features: heat.features as any[] } : EMPTY);
    (map.getSource('time') as maplibregl.GeoJSONSource).setData(timelineGeoJson(timeline) as any);
  }, [mapGen, mode, heat, timeline]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !timeline.entries.length || fittedRef.current === timeline) return;
    fittedRef.current = timeline;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const en of timeline.entries) for (const [lon, lat] of en.coords) { w = Math.min(w, lon); e = Math.max(e, lon); s = Math.min(s, lat); n = Math.max(n, lat); }
    map.fitBounds([[w, s], [e, n]], { padding: 40, duration: 0, maxZoom: 15 });
  }, [mapGen, timeline]);

  // Chronologie : curseur → filtres des deux couches (aucun rechargement de données)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setFilter('time-casing', ['<=', ['get', 'day'], cursor]);
    map.setFilter('time-old', ['all', ['<=', ['get', 'day'], cursor], ['<=', ['get', 'day'], cursor - RECENT_DAYS]]);
    map.setFilter('time-recent', ['all', ['<=', ['get', 'day'], cursor], ['>', ['get', 'day'], cursor - RECENT_DAYS]]);
  }, [mapGen, cursor, timeline]);

  useEffect(() => setPlaying(false), [mode]);

  pickRef.current = (lon, lat, zoom) => {
    const mPerPx = (156543 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
    setPicked(nearestActivity(filtered.filter((a) => a.points.length >= 2), lon, lat, (24 * mPerPx) / 1000));
  };
  const pickedPts = useMemo(() => (picked ? buildActivitySummary(picked).points : []), [picked]);
  const pickedProfile = useMemo(() => (picked && hasAltitude(picked) ? profileOf(pickedPts) : []), [picked, pickedPts]);
  // Trace choisie : surlignée ; le repère du profil est retiré quand on ferme le panneau
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    (map.getSource('sel') as maplibregl.GeoJSONSource).setData(picked ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: picked.points.map((p) => [p.lon, p.lat]) } } as any : EMPTY);
    if (!picked) { markerRef.current?.remove(); markerRef.current = null; }
  }, [mapGen, picked]);
  // Doigt sur le profil → repère sur la carte, sans repasser par React
  const scrub = (km: number) => {
    const map = mapRef.current;
    if (!map || !picked) return;
    const p = pickedPts[indexAtKm(pickedPts, km)];
    if (!p) return;
    markerRef.current ??= new maplibregl.Marker({ color: '#E5484D' });
    markerRef.current.setLngLat([p.lng, p.lat]).addTo(map);
  };

  // Un nouveau filtre ramène le curseur à la fin (tout est visible)
  useEffect(() => { setCursor(timeline.lastDay); setPlaying(false); }, [timeline]);

  useEffect(() => {
    if (!playing || timeline.lastDay <= timeline.firstDay) return;
    const perMs = (timeline.lastDay - timeline.firstDay) / (PLAY_SECONDS * 1000);
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(100, now - last); last = now;
      setCursor((c) => {
        const next = c + dt * perMs;
        if (next >= timeline.lastDay) { setPlaying(false); return timeline.lastDay; }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, timeline]);

  const togglePlay = () => {
    if (playing) return setPlaying(false);
    if (cursor >= timeline.lastDay) setCursor(timeline.firstDay - 1);
    setPlaying(true);
  };

  if (!activities.some((a) => a.points.length >= 2)) {
    return (
      <div className="space-y-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-sm text-slate-300">La carte de tes traces apparaîtra ici dès qu’une sortie aura une trace GPS : enregistre-la avec le bouton rouge « Enregistrer », ou importe un fichier.</div>
        {views}
      </div>
    );
  }
  const sel = 'px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800';
  return (
    <div className="space-y-3 text-xs">
      {hasData && <div ref={containerRef} className="w-full h-[60vh] min-h-[320px] rounded-2xl overflow-hidden border border-slate-800" />}
      {views}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {!forcedMode && ([['chaleur', 'Carte de chaleur'], ['temps', 'Carte du temps']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setMode(id); setPlaying(false); }} className={`px-3 py-1.5 rounded-lg font-semibold ${mode === id ? 'bg-sky-500/[0.14] ring-1 ring-sky-500 text-sky-400' : 'bg-slate-800 text-slate-300'}`}>{label}</button>
          ))}
          <select aria-label="Sport" value={filter.sport} onChange={(e) => setFilter((f) => ({ ...f, sport: e.target.value as SportId | 'all' }))} className={sel}>
            <option value="all">Tous les sports</option>
            {sports.map((s) => <option key={s} value={s}>{getSportById(s).label}</option>)}
          </select>
          <select aria-label="Année" value={String(filter.year)} onChange={(e) => setFilter((f) => ({ ...f, year: e.target.value === 'all' ? 'all' : Number(e.target.value) }))} className={sel}>
            <option value="all">Toutes les années</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select aria-label="Fond de carte" value={baseChoice} onChange={(e) => setBaseChoice(e.target.value as BaseChoice)} className={sel}>
            {choicesAt(first?.lat ?? 45, first?.lon ?? 6.5).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>

        {!hasData ? (
          <p className="text-slate-400">Aucune sortie avec trace GPS pour ce filtre.</p>
        ) : mode === 'chaleur' && heat ? (
          <div className="space-y-1">
            <p className="text-slate-300">{pluriel(`${heat.used} sortie(s) · jusqu’à ${heat.maxPasses} passage(s) au même endroit.`)}</p>
            <p className="flex flex-wrap items-center gap-3 text-slate-400">
              Légende :
              {heatStyle().map((s, i) => [s.color, ['1 passage', '2', '3 à 5', '6 et plus'][i]]).map(([c, t]) => (
                <span key={t} className="flex items-center gap-1"><span className="inline-block w-4 h-1.5 rounded" style={{ background: c }} />{t}</span>
              ))}
            </p>
            {heat.capped && <p className="text-amber-300">Seules les 800 sorties les plus récentes sont affichées. Filtre par année pour voir les autres.</p>}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <button type="button" onClick={togglePlay} disabled={timeline.lastDay <= timeline.firstDay} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold disabled:opacity-40">{playing ? 'Pause' : 'Lecture'}</button>
              <input type="range" aria-label="Date" className="flex-1" min={timeline.firstDay} max={timeline.lastDay} step={1} value={Math.min(timeline.lastDay, Math.max(timeline.firstDay, Math.round(cursor)))} disabled={timeline.lastDay <= timeline.firstDay} onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }} />
            </div>
            <p className="text-slate-300" role="status">{summaryAt(timeline, Math.round(cursor)).label} · {pluriel(`${summary.count} sortie(s)`)} · {formatNumber(summary.km)} km{summary.gainM > 0 && ` · +${formatNumber(summary.gainM, 0)} m cumulés`}. En rouge : les {RECENT_DAYS} derniers jours ; en bleu : les plus anciennes.</p>
          </div>
        )}
        {hasData && <p className="text-slate-400">Touche une trace pour voir son profil.</p>}
        {tileError && <p className="text-amber-300">{tileError}</p>}
      </div>
      {picked && (
        <BottomSheet title={`Trace : ${activityTitle(picked)}`} onClose={() => setPicked(null)} initial="replie">
          <div className="space-y-3 text-sm">
            <div>
              <h2 className="text-lg font-bold leading-tight nom">{activityTitle(picked)}</h2>
              <p className="text-slate-300 tabular-nums">
                {new Date(picked.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} · {formatNumber(picked.distanceKm, 1, 1)} km · {gainText(picked)} · {picked.durationSec ? formatDuration(picked.durationSec) : 'durée indisponible'}
              </p>
            </div>
            {pickedProfile.length > 1
              ? <ElevationProfile profile={pickedProfile} height={88} onScrub={scrub} label="Profil d’altitude de la trace" />
              : <p className="text-slate-400">Pas d’altitude dans cette trace.</p>}
            {pickedProfile.length > 1 && <p className="text-slate-400">Glisse le doigt sur le profil : le repère rouge suit sur la carte.</p>}
            {onOpenActivity && (
              <button type="button" onClick={() => onOpenActivity(picked.id)} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 font-semibold">Ouvrir la fiche de la sortie</button>
            )}
          </div>
        </BottomSheet>
      )}
    </div>
  );
};
