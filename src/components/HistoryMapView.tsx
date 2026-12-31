import { gainText, hasAltitude } from '../lib/elevation';
import { pluriel } from '../lib/pluriel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { BASE_LABEL, choicesAt, isBaseError, loadBaseChoice, mapOptionsOf, rasterOf, resolveBase, saveBaseChoice, styleOf, type BaseChoice } from '../lib/basemaps';
import { MAX_ACTIVITIES, RECENT_DAYS, availableSports, availableYears, buildTimeline, filterActivities, hexZoom, nearestActivity, summaryAt, timelineGeoJson, type FavoriteRoute, type HistoryFilter } from '../lib/historyMap';
import { buildActivitySummary, indexAtKm, profileOf } from '../lib/altyoMapData';
import { ensureTileProtocol, tileSrc } from '../lib/mapProtocol';
import { baseSavedAt } from '../lib/mapStatus';
import { BottomSheet } from './BottomSheet';
import { activityTitle } from '../lib/journal';
import { mapColor, useBlock, useLook } from '../lib/theme';
import { circleRadiusKm, timeSpent } from '../lib/timeSpent';
import { startHistoryCalc, type Calc, type HistoryCalc } from '../lib/historyCalc';
import { Altitudes, Lieux, SansHeure } from './TimeSpentBlocks';
import { isClair } from '../features/templates/images';
import { ElevationProfile } from './ElevationProfile';
import { formatDuration, formatNumber } from '../lib/format';

// Lu à l'affichage : un template v6 apporte ses propres couleurs
const heatStyle = () => [
  { lvl: 1, color: mapColor('--z2', '#0072FF'), width: 2, opacity: 0.6 },
  { lvl: 2, color: mapColor('--z3', '#00D2FF'), width: 2.5, opacity: 0.75 },
  { lvl: 3, color: mapColor('--z4', '#FF9500'), width: 3, opacity: 0.9 },
  { lvl: 4, color: mapColor('--z5', '#FF6B00'), width: 3.5, opacity: 1 }
];
/** Dégradé du template, de 1 passage à 6 et plus : clair sur carte assombrie, foncé sur carte éclaircie. */
const heatRamp = () => [mapColor('--c1', '#0072FF'), mapColor('--c2', '#00D2FF'), mapColor('--c3', '#FF9500'), mapColor('--c4', '#FF6B00')];
const byLevel = (v: (string | number)[]) => ['match', ['get', 'lvl'], 1, v[0], 2, v[1], 3, v[2], v[3]] as any;
const passes = (steps: number[]) => [1, ...steps].map((a, i) => (i === 3 ? `${a} et plus` : `${steps[i] - 1 > a ? `${a} à ${steps[i] - 1}` : a}${i ? '' : steps[0] > 2 ? ' passages' : ' passage'}`));
/** Voile aux couleurs du template, posé sur le fond de carte pour faire ressortir les données. */
const voile = (id: string): maplibregl.LayerSpecification => {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--slate-950').trim().split(/\s+/).join(',');
  return { id, type: 'background', paint: { 'background-color': bg ? `rgb(${bg})` : '#0B0F14', 'background-opacity': isClair() ? 0.45 : 0.72 } };
};
/** Couches du temps passé : largeur selon le temps (altitude), ou traces fines sous les cercles (cercles). */
function spentLayers(kind: string): maplibregl.LayerSpecification[] {
  if (kind === 'classique') return [];
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const, ramp = byLevel(heatRamp());
  return [voile('spent-voile'), kind === 'altitude'
    ? { id: 'spent-line', type: 'line', source: 'spent', layout: { ...layout, 'line-sort-key': ['get', 'lvl'] }, paint: { 'line-color': ramp, 'line-width': byLevel([3, 6, 10, 15]) } }
    : { id: 'spent-line', type: 'line', source: 'spent', layout, paint: { 'line-color': isClair() ? '#5B6770' : '#AEB8B4', 'line-width': 1.5 } }];
}
/** Couches de la chaleur selon la présentation. Hexagones et lueur : la carte est voilée aux couleurs du template pour les faire ressortir. */
function heatLayers(kind: string): maplibregl.LayerSpecification[] {
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  // liseré blanc sous les traces : lisible sur un fond clair (topo, plan) comme sombre (satellite)
  if (kind === 'classique') return [
    { id: 'heat-casing', type: 'line', source: 'heat', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } },
    ...heatStyle().map((s): maplibregl.LayerSpecification => ({ id: `heat-${s.lvl}`, type: 'line', source: 'heat', filter: ['==', ['get', 'lvl'], s.lvl], layout: round, paint: { 'line-color': s.color, 'line-width': s.width, 'line-opacity': s.opacity } }))
  ];
  const color = byLevel(heatRamp());
  if (kind === 'hexagones') return [voile('heat-voile'), { id: 'heat-hex', type: 'fill', source: 'hex', paint: { 'fill-color': color, 'fill-opacity': 0.82, 'fill-antialias': true } }];
  return [voile('heat-voile'),
    { id: 'heat-halo', type: 'line', source: 'heat', layout: round, paint: { 'line-color': color, 'line-width': byLevel([8, 11, 14, 18]), 'line-blur': 5, 'line-opacity': 0.35 } },
    { id: 'heat-core', type: 'line', source: 'heat', layout: { ...round, 'line-sort-key': ['get', 'lvl'] }, paint: { 'line-color': color, 'line-width': byLevel([2, 2.8, 3.8, 5]) } }];
}
const PLAY_SECONDS = 12; // durée de la lecture de toute la chronologie
const EMPTY = { type: 'FeatureCollection' as const, features: [] as any[] };

/** Résultat calculé hors du fil principal ; null tant qu'il n'est pas prêt ou si `args` est null. Gardé à l'écran quand seuls `args` changent (zoom, zone). */
function useCalc<K extends keyof Calc>(calc: HistoryCalc | null, filter: HistoryFilter, fn: K, args: Parameters<Calc[K]> | null): ReturnType<Calc[K]> | null {
  const [got, setGot] = useState<{ calc: HistoryCalc; filter: HistoryFilter; out: ReturnType<Calc[K]> } | null>(null);
  const key = JSON.stringify(args);
  useEffect(() => {
    if (!calc || !args) return;
    let on = true;
    calc.ask(filter, fn, ...args).then((out) => on && setGot({ calc, filter, out }), (e) => on && setGot(() => { throw e; }));
    return () => { on = false; };
  }, [calc, filter, fn, key]);
  return args && got?.calc === calc && got.filter === filter ? got.out : null;
}

/** Les parcours les plus refaits ; en toucher un le montre sur la carte. */
function Preferes({ routes, count, onPick }: { routes: FavoriteRoute[]; count: number; onPick: (a: ActivityRecord) => void }) {
  return (
    <section aria-label="Tes parcours préférés" className="pt-3 space-y-2">
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold">Tes parcours préférés</h2><span className="text-slate-400">{pluriel(`${count} sortie(s)`)}</span></div>
      {routes.length ? <ul>{routes.map((r) => (
        <li key={r.last.id}><button type="button" onClick={() => onPick(r.last)} className="w-full min-h-[52px] py-1.5 text-left space-y-1.5">
          <span className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold nom">{r.title}{r.km > 0 && <span className="font-normal text-slate-400">, {formatNumber(r.km, 1)} km</span>}</span><span className="shrink-0 text-slate-400">{r.count} fois</span></span>
          <span aria-hidden="true" className="block h-1.5 rounded-full bg-slate-700"><span className="block h-full rounded-full bg-sky-500" style={{ width: `${(r.count / routes[0].count) * 100}%` }} /></span>
        </button></li>
      ))}</ul> : <p className="text-sm text-slate-400">Aucun parcours refait avec ces filtres. Deux sorties comptent ensemble quand leurs tracés se recouvrent à 60 % ou plus.</p>}
    </section>
  );
}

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
  const kind = useBlock('chaleur'), theme = useLook().theme;
  const [zoom, setZoom] = useState(12); // hexagones : leur taille suit le zoom
  const [calc, setCalc] = useState<HistoryCalc | null>(null);
  useEffect(() => { const c = startHistoryCalc(activities); setCalc(c); return () => c.stop(); }, [activities]);
  const hex = useCalc(calc, filter, 'hex', mode === 'chaleur' && kind === 'hexagones' ? [zoom] : null);
  const heat = useCalc(calc, filter, 'heat', mode === 'chaleur' && kind !== 'hexagones' ? [kind !== 'classique'] : null);
  const found = useCalc(calc, filter, 'favorites', mode === 'chaleur' && kind !== 'classique' ? [] : null);
  const favorites = useMemo(() => found?.flatMap(({ lastId, ...r }) => { const last = filtered.find((a) => a.id === lastId); return last ? [{ ...r, last }] : []; }), [found, filtered]);
  const passed = kind === 'hexagones' ? hex : heat;
  // Carte du temps v6 ; « au fil des dates » rouvre la chronologie d'origine
  const spentKind = useBlock('temps'), [replay, setReplay] = useState(false);
  const showSpent = mode === 'temps' && spentKind !== 'classique' && !replay;
  const spent = useCalc(calc, filter, 'spent', showSpent ? [spentKind === 'altitude'] : null);
  const spentData = useMemo(() => (!spent ? EMPTY : spentKind === 'altitude' ? { type: 'FeatureCollection' as const, features: spent.lines } : timelineGeoJson(timeline)), [spent, spentKind, timeline]);
  const [view, setView] = useState<{ bbox: [number, number, number, number]; zoom: number } | null>(null);
  const radiusKm = view ? circleRadiusKm(view.zoom, (view.bbox[1] + view.bbox[3]) / 2) : 0.5;
  const places = useCalc(calc, filter, 'places', showSpent && spentKind === 'cercles' && view ? [view.bbox, radiusKm] : null);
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
    ensureTileProtocol();
    setTileError('');
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: raster
        ? {
            version: 8,
            sources: { baseRaster: { type: 'raster', tiles: [tileSrc(raster.url)], tileSize: 256, attribution: raster.attribution, ...(raster.maxzoom ? { maxzoom: raster.maxzoom } : {}) } },
            layers: [{ id: 'base-layer', type: 'raster', source: 'baseRaster' }]
          }
        : styleOf(baseLayer),
      ...mapOptionsOf(baseLayer),
      center: viewRef.current?.center ?? [first?.lon ?? 6.5, first?.lat ?? 45], zoom: viewRef.current?.zoom ?? 5
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.on('error', (e: any) => { if (isBaseError(baseLayer, e?.sourceId)) setTileError(baseSavedAt(BASE_LABEL[baseLayer], map.getCenter()) ? '' : `Fond « ${BASE_LABEL[baseLayer]} » indisponible (réseau ou serveur). Essaie l’autre fond.`); });
    map.on('load', () => {
      map.addSource('heat', { type: 'geojson', data: EMPTY });
      if (kind === 'hexagones') { map.addSource('hex', { type: 'geojson', data: EMPTY }); setZoom(hexZoom(map.getZoom())); map.on('zoomend', () => setZoom(hexZoom(map.getZoom()))); }
      for (const l of heatLayers(kind)) map.addLayer(l);
      map.addSource('time', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'time-casing', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.5 } });
      map.addLayer({ id: 'time-old', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0072FF', 'line-width': 2.5, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'time-recent', type: 'line', source: 'time', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ef4444', 'line-width': 4, 'line-opacity': 1 } });
      if (spentKind !== 'classique') map.addSource('spent', { type: 'geojson', data: EMPTY });
      for (const l of spentLayers(spentKind)) map.addLayer(l);
      if (spentKind === 'cercles') {
        const see = () => { const b = map.getBounds(); setView({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: map.getZoom() }); };
        see(); map.on('moveend', see);
      }
      map.addSource('sel', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'sel-casing', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } });
      map.addLayer({ id: 'sel-line', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E5484D', 'line-width': 5 } });
      // Toucher une trace : tolérance de 24 pixels, convertie en distance au sol au zoom courant
      map.on('click', (e) => pickRef.current(e.lngLat.lng, e.lngLat.lat, map.getZoom()));
      mapRef.current = map;
      setMapGen((g) => g + 1);
    });
    return () => { const c = map.getCenter(); viewRef.current = { center: [c.lng, c.lat], zoom: map.getZoom() }; map.remove(); mapRef.current = null; };
  }, [baseLayer, hasData, kind, spentKind, theme]);

  // Données et cadrage : à chaque changement de filtre ou de mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const heatVisible = mode === 'chaleur', timeVisible = mode === 'temps' && !showSpent;
    for (const { id } of heatLayers(kind)) map.setLayoutProperty(id, 'visibility', heatVisible ? 'visible' : 'none');
    for (const { id } of spentLayers(spentKind)) map.setLayoutProperty(id, 'visibility', showSpent ? 'visible' : 'none');
    map.setLayoutProperty('time-casing', 'visibility', timeVisible ? 'visible' : 'none');
    map.setLayoutProperty('time-old', 'visibility', timeVisible ? 'visible' : 'none');
    map.setLayoutProperty('time-recent', 'visibility', timeVisible ? 'visible' : 'none');
    (map.getSource('heat') as maplibregl.GeoJSONSource).setData(heat ? { type: 'FeatureCollection', features: heat.features as any[] } : EMPTY);
    (map.getSource('time') as maplibregl.GeoJSONSource).setData((timeVisible ? timelineGeoJson(timeline) : EMPTY) as any);
  }, [mapGen, mode, heat, timeline, showSpent, spentKind]);
  useEffect(() => { (mapRef.current?.getSource('spent') as maplibregl.GeoJSONSource | undefined)?.setData(spentData as any); }, [mapGen, spentData]);
  // Cercles : marqueurs HTML (le texte d'une couche demanderait des polices en ligne), sans bloquer le doigt sur la carte
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !places) return;
    const top = places.circles[0] ? Math.max(...places.circles.map((c) => c.sec)) : 1;
    const ms = places.circles.map((c) => {
      const el = document.createElement('div'), d = Math.round(44 + 24 * Math.sqrt(c.sec / top));
      el.className = 'rounded-full bg-sky-500 text-slate-950 text-xs font-bold leading-none flex items-center justify-center text-center pointer-events-none';
      el.style.width = el.style.height = `${d}px`;
      el.textContent = c.sec >= 3570 ? `${formatNumber(c.sec / 3600, c.sec < 36000 ? 1 : 0)} h` : `${Math.round(c.sec / 60)} min`;
      return new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map);
    });
    return () => ms.forEach((m) => m.remove());
  }, [mapGen, places]);
  useEffect(() => { (mapRef.current?.getSource('hex') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: hex?.features ?? [] }); }, [mapGen, hex]);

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
  const pickedSpent = useMemo(() => (picked && showSpent && spentKind === 'altitude' ? timeSpent([picked]) : null), [picked, showSpent, spentKind]);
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

  const showRoute = (a: ActivityRecord) => {
    let w = 180, s = 90, e = -180, n = -90;
    for (const p of a.points) { w = Math.min(w, p.lon); e = Math.max(e, p.lon); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
    setPicked(a);
    mapRef.current?.fitBounds([[w, s], [e, n]], { padding: { top: 40, left: 40, right: 64, bottom: 110 }, duration: 400, maxZoom: 15 });
    containerRef.current?.scrollIntoView({ block: 'center' });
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
        ) : mode === 'chaleur' ? !passed ? <p role="status" className="text-slate-300">Calcul de tes traces…</p> : (
          <div className="space-y-1">
            <p className="text-slate-300">{pluriel(`${Math.min(filtered.length, MAX_ACTIVITIES)} sortie(s) · jusqu’à ${passed.maxPasses} passage(s) ${hex ? 'par hexagone' : 'au même endroit'}.`)}</p>
            <p className="flex flex-wrap items-center gap-3 text-slate-400">
              Légende :
              {(kind === 'classique' ? heatStyle().map((s) => s.color) : heatRamp()).map((c, i) => [c, passes(passed.steps)[i]]).map(([c, t]) => (
                <span key={t} className="flex items-center gap-1"><span className={`inline-block ${kind === 'hexagones' ? 'w-3.5 h-4' : 'w-4 h-1.5 rounded'}`} style={{ background: c, ...(kind === 'hexagones' ? { clipPath: 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)' } : {}) }} />{t}</span>
              ))}
            </p>
            {filtered.length > MAX_ACTIVITIES && <p className="text-amber-300">Seules les 800 sorties les plus récentes sont affichées. Filtre par année pour voir les autres.</p>}
            {favorites && <Preferes routes={favorites} count={filtered.length} onPick={showRoute} />}
          </div>
        ) : showSpent ? !spent ? <p role="status" className="text-slate-300">Calcul du temps passé…</p> : (
          <div className="space-y-3">
            {spentKind === 'altitude' ? <Altitudes spent={spent} /> : places && <Lieux places={places} radiusKm={radiusKm} />}
            <SansHeure n={spent.skipped} />
            {filtered.length > MAX_ACTIVITIES && <p className="text-amber-300">Seules les {MAX_ACTIVITIES} sorties les plus récentes comptent. Filtre par année pour voir les autres.</p>}
            <button type="button" onClick={() => setReplay(true)} className="w-full min-h-[48px] rounded-xl border border-slate-600 text-sm font-semibold text-slate-100">Voir mes sorties au fil des dates</button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <button type="button" onClick={togglePlay} disabled={timeline.lastDay <= timeline.firstDay} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold disabled:opacity-40">{playing ? 'Pause' : 'Lecture'}</button>
              <input type="range" aria-label="Date" className="flex-1" min={timeline.firstDay} max={timeline.lastDay} step={1} value={Math.min(timeline.lastDay, Math.max(timeline.firstDay, Math.round(cursor)))} disabled={timeline.lastDay <= timeline.firstDay} onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }} />
            </div>
            <p className="text-slate-300" role="status">{summaryAt(timeline, Math.round(cursor)).label} · {pluriel(`${summary.count} sortie(s)`)} · {formatNumber(summary.km)} km{summary.gainM > 0 && ` · +${formatNumber(summary.gainM, 0)} m cumulés`}. En rouge : les {RECENT_DAYS} derniers jours ; en bleu : les plus anciennes.</p>
            {spentKind !== 'classique' && <button type="button" onClick={() => { setPlaying(false); setReplay(false); }} className="w-full min-h-[48px] rounded-xl border border-slate-600 text-sm font-semibold text-slate-100">Revenir au temps passé</button>}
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
            {pickedSpent && <Altitudes one spent={pickedSpent} />}
            {onOpenActivity && (
              <button type="button" onClick={() => onOpenActivity(picked.id)} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 font-semibold">Ouvrir la fiche de la sortie</button>
            )}
          </div>
        </BottomSheet>
      )}
    </div>
  );
};
