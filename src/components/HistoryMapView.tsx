import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { BASE_LABEL, choicesAt, loadBaseChoice, rasterOf, resolveBase, saveBaseChoice, styleOf, type BaseChoice } from '../lib/basemaps';
import { RECENT_DAYS, availableSports, availableYears, buildHeat, buildTimeline, filterActivities, summaryAt, timelineGeoJson, type HistoryFilter } from '../lib/historyMap';

const HEAT_STYLE = [
  { lvl: 1, color: '#0072FF', width: 2, opacity: 0.6 },
  { lvl: 2, color: '#00D2FF', width: 2.5, opacity: 0.75 },
  { lvl: 3, color: '#FF9500', width: 3, opacity: 0.9 },
  { lvl: 4, color: '#FF6B00', width: 3.5, opacity: 1 }
];
const PLAY_SECONDS = 12; // durée de la lecture de toute la chronologie
const EMPTY = { type: 'FeatureCollection' as const, features: [] as any[] };

/** Toutes vos traces sur une carte : chaleur (nombre de passages) ou chronologie (les sorties apparaissent au fil des dates). */
export const HistoryMapView: React.FC<{ activities: ActivityRecord[]; mode?: 'chaleur' | 'temps' }> = ({ activities, mode: forcedMode }) => {
  const [ownMode, setMode] = useState<'chaleur' | 'temps'>('chaleur');
  const mode = forcedMode ?? ownMode; // imposé par l'écran Cartes (qui porte alors le choix chaleur / temps)
  const [filter, setFilter] = useState<HistoryFilter>({ sport: 'all', year: 'all' });
  const [baseChoice, setBaseChoice] = useState<BaseChoice>(loadBaseChoice);
  useEffect(() => { saveBaseChoice(baseChoice); }, [baseChoice]);
  const [tileError, setTileError] = useState('');
  const [mapGen, setMapGen] = useState(0); // +1 à chaque carte prête : les effets de données se rejouent sur la nouvelle carte
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);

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
      center: viewRef.current?.center ?? [6.5, 45], zoom: viewRef.current?.zoom ?? 5
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.on('error', (e: any) => { if (e?.sourceId === 'baseRaster' || (!raster && !e?.sourceId)) setTileError(`Fond « ${BASE_LABEL[baseLayer]} » indisponible (réseau ou serveur). Essayez l’autre fond.`); });
    map.on('load', () => {
      map.addSource('heat', { type: 'geojson', data: EMPTY });
      // liseré blanc sous les traces : lisible sur un fond clair (topo, plan) comme sombre (satellite)
      map.addLayer({ id: 'heat-casing', type: 'line', source: 'heat', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } });
      for (const s of HEAT_STYLE) map.addLayer({ id: `heat-${s.lvl}`, type: 'line', source: 'heat', filter: ['==', ['get', 'lvl'], s.lvl], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': s.color, 'line-width': s.width, 'line-opacity': s.opacity } });
      map.addSource('time', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'time-casing', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } });
      map.addLayer({ id: 'time-old', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0072FF', 'line-width': 2.5, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'time-recent', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ef4444', 'line-width': 4, 'line-opacity': 1 } });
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
    for (const id of ['heat-casing', ...HEAT_STYLE.map((s) => `heat-${s.lvl}`)]) map.setLayoutProperty(id, 'visibility', heatVisible ? 'visible' : 'none');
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
    // pl-16 : laisse la place au bouton « + » de la carte, posé en haut à gauche de ce panneau
    return <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 pl-16 min-h-[64px] text-sm text-slate-300">Aucune sortie avec trace GPS pour l’instant. Enregistrez-en une avec le bouton rouge « Enregistrer », ou importez un fichier GPX, TCX ou FIT depuis le Journal : la carte de vos traces apparaîtra ici.</div>;
  }
  const sel = 'px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800';
  return (
    <div className="space-y-3 text-xs">
      {hasData && <div ref={containerRef} className="w-full h-[60vh] min-h-[320px] rounded-2xl overflow-hidden border border-slate-800" />}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {!forcedMode && ([['chaleur', 'Carte de chaleur'], ['temps', 'Carte du temps']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setMode(id); setPlaying(false); }} className={`px-3 py-1.5 rounded-lg font-semibold ${mode === id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{label}</button>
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
            <p className="text-slate-300">{heat.used} sortie(s) · jusqu’à {heat.maxPasses} passage(s) au même endroit.</p>
            <p className="flex flex-wrap items-center gap-3 text-slate-400">
              Légende :
              {[['#0072FF', '1 passage'], ['#00D2FF', '2'], ['#FF9500', '3 à 5'], ['#FF6B00', '6 et plus']].map(([c, t]) => (
                <span key={t} className="flex items-center gap-1"><span className="inline-block w-4 h-1.5 rounded" style={{ background: c }} />{t}</span>
              ))}
            </p>
            {heat.capped && <p className="text-amber-300">Seules les 800 sorties les plus récentes sont affichées. Filtrez par année pour voir les autres.</p>}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <button type="button" onClick={togglePlay} disabled={timeline.lastDay <= timeline.firstDay} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold disabled:opacity-40">{playing ? 'Pause' : 'Lecture'}</button>
              <input type="range" aria-label="Date" className="flex-1" min={timeline.firstDay} max={timeline.lastDay} step={1} value={Math.min(timeline.lastDay, Math.max(timeline.firstDay, Math.round(cursor)))} disabled={timeline.lastDay <= timeline.firstDay} onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }} />
            </div>
            <p className="text-slate-300" role="status">{summaryAt(timeline, Math.round(cursor)).label} · {summary.count} sortie(s) · {summary.km} km · +{summary.gainM} m cumulés. En rouge : les {RECENT_DAYS} derniers jours ; en bleu : les plus anciennes.</p>
          </div>
        )}
        {tileError && <p className="text-amber-300">{tileError}</p>}
      </div>
    </div>
  );
};
