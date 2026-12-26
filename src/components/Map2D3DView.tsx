import { gainText, hasAltitude, knownGain } from '../lib/elevation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Play, Pause, RotateCcw, Locate } from 'lucide-react';
import { ActivityRecord } from '../types/altyo';
import {
  buildReplaySamples,
  Camera3DMode,
  ColorMetric3D,
  decimateTrackPoints,
  getMetricColor,
  nearestSampleIndex,
  getSampleAtElapsedMs,
  ReplaySample
} from '../lib/replay3d';
import { evaluateGhost, formatGap, gapMs } from '../lib/ghost';
import { POI_LABEL, type PoiType, type PointOfInterest } from '../lib/mapLayers';
import { BASE_LABEL, inFrance, isPlan, isBaseError, loadBaseChoice, mapOptionsOf, rasterOf, resolveBase, saveBaseChoice, styleOf, type BaseChoice } from '../lib/basemaps';
import { detectClimbs, kmMarks, summitIndex } from '../lib/trackInsights';
import { TrackInsightsPanel } from './TrackInsightsPanel';
import { enableTerrain, ensureTileProtocol, tileSrc } from '../lib/mapProtocol';
import { DEM_URL, DEM_ZMAX } from '../lib/routePlanner';
import { MapControlsOverlay } from './MapControlsOverlay';
import { MapStatusBar } from './MapStatusBar';
import { useEcoGuard } from '../lib/ecoMode';
import { baseSavedAt, coverageAt, statusChips, useOnline } from '../lib/mapStatus';
import { loadZones, reliefSaved } from '../lib/offlineTiles';
import { initialView, locateOnce } from '../lib/lastPosition';
import { activityTitle, fullDate, kmText } from '../lib/journal';
import { OVERLAYS, loadOverlays, overlayAvailable, saveOverlays, type OverlayPrefs } from '../lib/mapOverlays';
import { formatClock, formatDuration, formatNumber } from '../lib/format';
import { chip } from '../lib/chip';
import { poiMarker } from '../lib/poiMarker';
import { toIso } from '../domain/planCalendar';
import { errorText } from '../lib/errorText';

export { TILE_LAYERS } from '../lib/basemaps';
export type { BaseLayerId } from '../lib/basemaps';

interface Props {
  activities: ActivityRecord[];
  selectedActivityId?: string;
  /** Points d'intérêt saisis par l'utilisateur et ceux des GPX de courses cibles. */
  pois?: PointOfInterest[];
  racePois?: PointOfInterest[];
  onAddPoi?: (p: PointOfInterest) => void;
  /** Choix de la vue, posé sous la carte. */
  views?: React.ReactNode;
  onRemovePoi?: (id: string) => void;
  /** FTP de l'athlète (W) : sert à colorer la trace par zones de puissance. */
  ftpWatts?: number;
}

const EXAGGERATION = 1.35;
const PITCH = 62;
const REPLAY_PITCH = 50; // moins de relief lointain à dessiner que dans la vue d'ensemble
const BEARING = 20;


const METRICS: { id: ColorMetric3D; label: string; legend: { color: string; text: string }[] }[] = [
  {
    id: 'slope', label: 'Pente',
    legend: [
      { color: '#00D2FF', text: 'presque plat' }, { color: '#FF9500', text: 'montée (5 % et plus)' },
      { color: '#ef4444', text: 'forte montée (12 % et plus)' }, { color: '#0072FF', text: 'descente raide (8 % et plus)' }
    ]
  },
  {
    id: 'hr', label: 'Fréquence cardiaque',
    legend: [
      { color: '#00D2FF', text: 'moins de 132' }, { color: '#FF9500', text: '132 à 151' }, { color: '#FF6B00', text: '152 à 169' },
      { color: '#ef4444', text: '170 et plus (battements par minute)' }, { color: '#64748b', text: 'pas de mesure' }
    ]
  },
  {
    id: 'slopeBands', label: 'Pente par tranches',
    legend: [
      { color: '#00D2FF', text: 'moins de 10 %' }, { color: '#FF9500', text: '10 à 20 %' }, { color: '#FF6B00', text: '20 à 30 %' }, { color: '#ef4444', text: '30 % et plus (montée ou descente)' }
    ]
  },
  {
    id: 'pace', label: 'Allure',
    legend: [{ color: '#0072FF', text: 'plus rapide que ta moyenne (+10 %)' }, { color: '#00D2FF', text: 'proche de ta moyenne' }, { color: '#FF9500', text: 'plus lent (−10 %)' }, { color: '#64748b', text: 'à l’arrêt' }]
  },
  {
    id: 'vam', label: 'Vitesse ascensionnelle',
    legend: [{ color: '#ef4444', text: '900 m/h et plus' }, { color: '#FF9500', text: '500 à 900 m/h' }, { color: '#00D2FF', text: '150 à 500 m/h' }, { color: '#0072FF', text: 'descente (−150 m/h et moins)' }, { color: '#64748b', text: 'plat ou pas d’horodatage' }]
  },
  {
    id: 'power', label: 'Puissance',
    legend: [{ color: '#00D2FF', text: 'moins de 55 % de la FTP' }, { color: '#3DDC97', text: '55 à 75 %' }, { color: '#FF9500', text: '76 à 90 %' }, { color: '#FF6B00', text: '91 à 105 %' }, { color: '#ef4444', text: 'plus de 105 %' }, { color: '#64748b', text: 'pas de mesure' }]
  },
  {
    id: 'speed', label: 'Vitesse',
    legend: [{ color: '#FF9500', text: 'moins de 12 km/h' }, { color: '#00D2FF', text: '12 à 24 km/h' }, { color: '#0072FF', text: '25 km/h et plus' }]
  }
];

export function metricsFor(sport: string, hasPower: boolean, hasFtp: boolean): ColorMetric3D[] {
  if (['trail', 'running', 'hiking'].includes(sport)) return ['slope', 'slopeBands', 'pace', 'hr', 'vam'];
  if (['road_cycling', 'mtb', 'gravel'].includes(sport)) return hasPower && hasFtp ? ['slope', 'speed', 'power', 'hr', 'vam'] : ['slope', 'speed', 'hr', 'vam'];
  if (['ski_touring', 'ski_nordic'].includes(sport)) return ['slopeBands', 'slope', 'hr', 'vam', 'speed'];
  return ['slope', 'hr', 'speed', 'vam'];
}

const SKI_BANDS: [number, number, number] = [47, 58, 70];
const SKI_LEGEND = [{ color: '#00D2FF', text: 'moins de 25°' }, { color: '#FF9500', text: '25 à 30°' }, { color: '#FF6B00', text: '30 à 35°' }, { color: '#ef4444', text: '35° et plus (montée ou descente)' }];

/** Un trait par suite de points de même couleur : bien moins d'objets à dessiner qu'un trait par segment. */
function buildColoredGeoJson(samples: ReplaySample[], metric: ColorMetric3D, ref?: number, bands?: [number, number, number]) {
  const features: { type: 'Feature'; properties: { color: string }; geometry: { type: 'LineString'; coordinates: number[][] } }[] = [];
  samples.forEach((s, i) => {
    if (!i) return;
    const color = getMetricColor(s, metric, bands, ref), last = features[features.length - 1], at = [s.lon, s.lat, s.ele], prev = samples[i - 1];
    if (last?.properties.color === color) last.geometry.coordinates.push(at);
    else features.push({ type: 'Feature', properties: { color }, geometry: { type: 'LineString', coordinates: [[prev.lon, prev.lat, prev.ele], at] } });
  });
  return { type: 'FeatureCollection' as const, features };
}

/**
 * En relief, MapLibre relit la carte graphique 10 fois par seconde et par repère pour savoir s'il est caché par une montagne :
 * avec 20 repères, la lecture saccade. Le contrôle est suspendu pendant le replay et reprend à la pause.
 */
function calmMarker(m: maplibregl.Marker, playing: { current: boolean }): maplibregl.Marker {
  const x = m as unknown as { _updateOpacity?: (force?: boolean) => void }, check = x._updateOpacity;
  if (check) x._updateOpacity = (force) => { if (!playing.current) check.call(m, force); };
  return m;
}

const bounds = (coords: [number, number][]): [[number, number], [number, number]] => {
  const lons = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};

export const Map2D3DView: React.FC<Props> = ({
  activities,
  selectedActivityId,
  pois = [],
  racePois = [],
  onAddPoi,
  views,
  onRemovePoi,
  ftpWatts
}) => {
  const gpsActivities = useMemo(() => activities.filter((a) => a.points.length >= 2), [activities]);
  const [primaryId, setPrimaryId] = useState<string>(selectedActivityId || gpsActivities[0]?.id || '');
  const [compareId, setCompareId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const viewModeRef = useRef(viewMode); viewModeRef.current = viewMode;
  const [playing, setPlaying] = useState<boolean>(false);
  const playingRef = useRef(playing); playingRef.current = playing;
  const [ecoNotice, setEcoNotice] = useState('');
  useEffect(() => { if (viewMode === '3d') setEcoNotice(''); }, [viewMode]);
  useEcoGuard(() => mapInstanceRef.current, viewMode === '3d', (why) => { setViewMode('2d'); setEcoNotice(why); }, playingRef);
  const [baseChoice, setBaseChoice] = useState<BaseChoice>(loadBaseChoice);
  useEffect(() => { saveBaseChoice(baseChoice); }, [baseChoice]);
  const [layersOpen, setLayersOpen] = useState(false);
  const [tileError, setTileError] = useState('');

  const [cameraMode, setCameraMode] = useState<Camera3DMode>('overview');
  const [colorMetric, setColorMetric] = useState<ColorMetric3D>('slope');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(10);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  // Pendant la lecture, la position avance ici à chaque image ; React n'est prévenu que 8 fois par seconde (textes, profil)
  const elapsedRef = useRef(0);
  const seek = (ms: number) => { elapsedRef.current = ms; setElapsedMs(ms); };

  const [showPois, setShowPois] = useState(true);
  const [poiType, setPoiType] = useState<PoiType>('sommet');
  const [poiName, setPoiName] = useState('');
  const [poiNote, setPoiNote] = useState('');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef<boolean>(false);
  const markerInstanceRef = useRef<maplibregl.Marker | null>(null);
  const ghostMarkerRef = useRef<maplibregl.Marker | null>(null);
  const progressIdxRef = useRef(0);
  const cameraModeRef = useRef<Camera3DMode>(cameraMode);
  cameraModeRef.current = cameraMode;

  useEffect(() => {
    if (selectedActivityId && gpsActivities.some((a) => a.id === selectedActivityId)) {
      setPrimaryId(selectedActivityId);
    }
  }, [selectedActivityId, gpsActivities]);

  const primaryTrack = useMemo(
    () => gpsActivities.find((a) => a.id === primaryId) || gpsActivities[0] || null,
    [gpsActivities, primaryId]
  );
  const compareTrack = useMemo(
    () => gpsActivities.find((a) => a.id === compareId) || null,
    [gpsActivities, compareId]
  );

  const samples = useMemo(() => {
    if (!primaryTrack) return [];
    return buildReplaySamples(primaryTrack.points, primaryTrack.durationSec, 900);
  }, [primaryTrack]);

  const timeKnown = !!primaryTrack && (primaryTrack.durationSec > 0 || primaryTrack.points.some((p) => p.time));
  const totalDurationMs = samples.length ? samples[samples.length - 1].tMs : 0;
  const hasPower = useMemo(() => samples.some((x) => x.power), [samples]);
  const availableMetrics = useMemo(() => metricsFor(primaryTrack?.sport ?? '', hasPower, !!ftpWatts), [primaryTrack?.sport, hasPower, ftpWatts]);
  useEffect(() => { if (!availableMetrics.includes(colorMetric)) setColorMetric(availableMetrics[0]); }, [availableMetrics, colorMetric]);

  const isSki = ['ski_touring', 'ski_nordic'].includes(primaryTrack?.sport ?? '');
  const bands = isSki ? SKI_BANDS : undefined;
  const metricRef = colorMetric === 'power' ? ftpWatts : primaryTrack?.avgSpeedKmh;
  const climbs = useMemo(() => detectClimbs(samples, 'montee', ['road_cycling', 'mtb', 'gravel'].includes(primaryTrack?.sport ?? '') ? 30 : 40), [samples, primaryTrack?.sport]);
  const [showMarks, setShowMarks] = useState(true);
  const posMarkerRef = useRef<maplibregl.Marker | null>(null);
  const posMapRef = useRef<maplibregl.Map | null>(null);
  const [overlays, setOverlays] = useState<OverlayPrefs>(loadOverlays);
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;

  const fallbackView = useMemo(() => initialView({}), []); // dernière position connue, sinon la France
  const where = samples[0] ?? fallbackView;
  const resolvedBase = resolveBase(baseChoice, where.lat, where.lon);
  const france = inFrance(where.lat, where.lon);
  const online = useOnline();
  const statusLine = statusChips({ online, gps: 'off', coverage: coverageAt(loadZones(), where.lon, where.lat) });

  const ghost = useMemo(
    () => (primaryTrack && compareTrack && samples.length ? evaluateGhost(primaryTrack, samples, compareTrack) : null),
    [primaryTrack, compareTrack, samples]
  );
  const ghostRef = useRef(ghost);
  ghostRef.current = ghost;

  const activeSample = useMemo(() => getSampleAtElapsedMs(samples, elapsedMs), [samples, elapsedMs]);

  useEffect(() => {
    if (!primaryTrack && gpsActivities[0]) setPrimaryId(gpsActivities[0].id);
  }, [gpsActivities, primaryTrack]);

  useEffect(() => {
    seek(0);
    setPlaying(false);
  }, [primaryTrack?.id]);

  useEffect(() => {
    if (!playing || totalDurationMs <= 0) return;
    let rafId = 0, last = performance.now(), told = last;
    const step = (now: number) => {
      const dt = Math.min(250, now - last), ms = Math.min(totalDurationMs, elapsedRef.current + dt * speedMultiplier);
      last = now;
      elapsedRef.current = ms;
      const s = getSampleAtElapsedMs(samples, ms), map = mapInstanceRef.current;
      if (s && map && mapLoadedRef.current) {
        progressIdxRef.current = s.index;
        markerInstanceRef.current?.setLngLat([s.lon, s.lat]);
        const g = ghostRef.current?.ok ? getSampleAtElapsedMs(ghostRef.current.samples, ms) : null;
        if (g) ghostMarkerRef.current?.setLngLat([g.lon, g.lat]);
        if (cameraModeRef.current === 'follow') {
          const flat = viewModeRef.current === '2d', c = map.getCenter(), k = 1 - Math.exp(-dt / 180), to = (from: number, target: number) => from + (target - from) * k;
          const turn = ((s.bearingDeg - map.getBearing() + 540) % 360) - 180;
          map.jumpTo({
            center: [to(c.lng, s.lon), to(c.lat, s.lat)],
            // lecture rapide : un cran plus large, trois fois moins de carte et de relief à charger en route
            zoom: to(map.getZoom(), Math.max(map.getZoom(), speedMultiplier >= 50 ? 13.4 : 14.2)),
            pitch: to(map.getPitch(), flat ? 0 : REPLAY_PITCH),
            bearing: flat ? to(map.getBearing(), 0) : map.getBearing() + turn * (1 - Math.exp(-dt / 600))
          });
        }
      }
      if (ms >= totalDurationMs || now - told >= 125) { told = now; setElapsedMs(ms); }
      if (ms >= totalDurationMs) setPlaying(false);
      else rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(rafId); setElapsedMs(elapsedRef.current); };
  }, [playing, speedMultiplier, totalDurationMs, samples]);

  // Pendant la lecture : image moins fine (l'écran d'un téléphone a 3 points par pixel, 1,5 suffit en mouvement)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!playing || !map || window.devicePixelRatio <= 1.5) return;
    map.setPixelRatio(1.5);
    return () => { if (mapInstanceRef.current === map) map.setPixelRatio(window.devicePixelRatio); };
  }, [playing]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      mapLoadedRef.current = false;
    }

    ensureTileProtocol();
    const start = samples[0] || where;
    const raster = rasterOf(resolvedBase);
    setTileError('');

    const dem = {
      type: 'raster-dem' as const,
      tiles: [tileSrc(DEM_URL)],
      encoding: 'terrarium' as const,
      tileSize: 256,
      maxzoom: DEM_ZMAX,
      attribution: 'Relief : Mapzen / AWS Terrain Tiles'
    };
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: raster
        ? {
            version: 8,
            sources: { baseRaster: { type: 'raster', tiles: [tileSrc(raster.url)], tileSize: 256, attribution: raster.attribution, ...(raster.maxzoom ? { maxzoom: raster.maxzoom } : {}) }, terrainDem: dem },
            layers: [{ id: 'base-layer', type: 'raster', source: 'baseRaster' }],
            terrain: viewMode === '3d' ? { source: 'terrainDem', exaggeration: EXAGGERATION } : undefined
          }
        : styleOf(resolvedBase),
      ...mapOptionsOf(resolvedBase),
      center: [start.lon, start.lat],
      zoom: samples[0] ? 13.2 : fallbackView.zoom,
      pitch: viewMode === '3d' ? PITCH : 0,
      bearing: viewMode === '3d' ? BEARING : 0,
      maxPitch: 75
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('error', (e: any) => {
      const src = e?.sourceId;
      const c = map.getCenter();
      // fond ou relief gardé ici : seules des tuiles du pourtour manquent, pas de message
      if (src === 'terrainDem') reliefSaved(c.lng, c.lat).then((ok) => { if (!ok && mapInstanceRef.current === map) setTileError('Relief 3D indisponible (réseau) : la carte reste affichée à plat.'); });
      else if (isBaseError(resolvedBase, src) && !baseSavedAt(BASE_LABEL[resolvedBase], c)) {
        setTileError(`Fond « ${BASE_LABEL[resolvedBase]} » indisponible (réseau ou serveur). Essaie l’autre fond.`);
      }
    });

    const onUserInteract = () => {
      if (cameraModeRef.current === 'follow') setCameraMode('free');
    };
    map.on('dragstart', onUserInteract);
    map.on('wheel', onUserInteract);

    const el = document.createElement('div');
    el.className = 'relative w-7 h-7 flex items-center justify-center';
    el.innerHTML = '<span class="absolute inset-0 rounded-full bg-amber-400/50 motion-safe:animate-ping"></span><span class="relative w-5 h-5 rounded-full bg-amber-400 border-2 border-white shadow-[0_0_18px_rgba(251,191,36,0.95)]"></span>';
    markerInstanceRef.current = samples.length ? calmMarker(new maplibregl.Marker({ element: el }), playingRef).setLngLat([start.lon, start.lat]).addTo(map) : null;
    if (samples.length >= 2) {
      const pin = (txt: string, title: string, cls: string) => {
        const e = document.createElement('div');
        e.className = `w-6 h-6 rounded-full border-2 border-white text-xs font-bold flex items-center justify-center shadow ${cls}`;
        e.textContent = txt; e.title = title;
        return e;
      };
      const end = samples[samples.length - 1];
      calmMarker(new maplibregl.Marker({ element: pin('D', 'Départ', 'bg-emerald-400 text-slate-950') }), playingRef).setLngLat([start.lon, start.lat]).addTo(map);
      calmMarker(new maplibregl.Marker({ element: pin('A', 'Arrivée', 'bg-rose-500 text-white') }), playingRef).setLngLat([end.lon, end.lat]).addTo(map);
    }
    if (ghostRef.current?.ok) {
      const gEl = document.createElement('div');
      gEl.className = 'w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow-[0_0_16px_rgba(56,189,248,0.95)]';
      ghostMarkerRef.current = calmMarker(new maplibregl.Marker({ element: gEl }), playingRef).setLngLat([ghostRef.current.samples[0].lon, ghostRef.current.samples[0].lat]).addTo(map);
    }

    map.on('click', (e) => {
      const i = nearestSampleIndex(samples, e.lngLat.lng, e.lngLat.lat);
      if (i < 0) return;
      const p = map.project([samples[i].lon, samples[i].lat]);
      if (Math.hypot(p.x - e.point.x, p.y - e.point.y) > 40) return;
      setPlaying(false);
      seek(samples[i].tMs);
    });

    map.on('load', () => {
      if (!map.getSource('terrainDem')) {
        map.addSource('terrainDem', dem);
        if (viewMode === '3d') enableTerrain(map, () => (viewModeRef.current === '3d' ? { source: 'terrainDem', exaggeration: EXAGGERATION } : null));
      }
      mapLoadedRef.current = true;
      for (const o of OVERLAYS) {
        if (!o.url || !overlayAvailable(o, resolvedBase, france)) continue;
        try {
          map.addSource(`ov-${o.id}`, { type: 'raster', tiles: [tileSrc(o.url)], tileSize: 256, attribution: o.attribution, maxzoom: 17 });
          map.addLayer({ id: `ov-${o.id}`, type: 'raster', source: `ov-${o.id}`, layout: { visibility: overlaysRef.current.on[o.id] ? 'visible' : 'none' }, paint: { 'raster-opacity': overlaysRef.current.opacity } });
        } catch { /* optionnel */ }
      }
      if (isPlan(resolvedBase)) {
        try {
          map.addSource('hillshadeDem', dem);
          map.addLayer({ id: 'relief-shade', type: 'hillshade', source: 'hillshadeDem', layout: { visibility: overlaysRef.current.on.ombrage ? 'visible' : 'none' }, paint: { 'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#0B1120', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#64748b' } });
        } catch { /* optionnel */ }
      }
      if (samples.length >= 2) {
        map.addSource('full-route', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: samples.map((s) => [s.lon, s.lat, s.ele]) } }
        });
        map.addLayer({ id: 'full-route-ghost', type: 'line', source: 'full-route', paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.75 } });
        map.addSource('colored-route', { type: 'geojson', data: buildColoredGeoJson(samples, colorMetric, metricRef, bands) });
        map.addLayer({ id: 'colored-route-layer', type: 'line', source: 'colored-route', paint: { 'line-color': ['get', 'color'], 'line-width': 5.5, 'line-opacity': 0.5 } });
        map.addSource('progress-route', { type: 'geojson', data: buildColoredGeoJson(samples.slice(0, 1), colorMetric, metricRef, bands) });
        map.addLayer({ id: 'progress-route-layer', type: 'line', source: 'progress-route', paint: { 'line-color': ['get', 'color'], 'line-width': 6.5 } });

        if (cameraModeRef.current === 'overview' || viewMode === '2d') {
          map.fitBounds(bounds(samples.map((s) => [s.lon, s.lat])), { padding: 36, pitch: viewMode === '3d' ? 52 : 0, duration: 400 });
        }
      }

      if (compareTrack && compareTrack.points.length >= 2) {
        const cmpPts = decimateTrackPoints(compareTrack.points, 600);
        map.addSource('compare-route-3d', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: cmpPts.map((p) => [p.lon, p.lat, p.ele]) } }
        });
        map.addLayer({ id: 'compare-route-3d-line', type: 'line', source: 'compare-route-3d', paint: { 'line-color': '#00D2FF', 'line-width': 3.5, 'line-dasharray': [2, 2] } });
      }
    });

    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerInstanceRef.current = null;
      ghostMarkerRef.current = null;
      mapLoadedRef.current = false;
    };
  }, [resolvedBase, primaryTrack, compareTrack]);

  useEffect(() => {
    if (playing || !ghost?.ok) return;
    const g = getSampleAtElapsedMs(ghost.samples, elapsedMs);
    if (g) ghostMarkerRef.current?.setLngLat([g.lon, g.lat]);
  }, [elapsedMs, ghost, playing]);

  useEffect(() => {
    saveOverlays(overlays);
    const map = mapInstanceRef.current;
    if (!map || !mapLoadedRef.current) return;
    for (const o of OVERLAYS) {
      const id = o.id === 'ombrage' ? 'relief-shade' : `ov-${o.id}`;
      if (!map.getLayer(id)) continue;
      map.setLayoutProperty(id, 'visibility', overlays.on[o.id] ? 'visible' : 'none');
      if (o.id !== 'ombrage') map.setPaintProperty(id, 'raster-opacity', overlays.opacity);
    }
  }, [overlays]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (viewMode === '3d') {
      enableTerrain(map, () => (viewModeRef.current === '3d' ? { source: 'terrainDem', exaggeration: EXAGGERATION } : null));
      map.easeTo({ pitch: PITCH, bearing: BEARING, duration: 250 });
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 250 });
    }
  }, [viewMode]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapLoadedRef.current || samples.length < 2) return;
    const src = map.getSource('colored-route') as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(buildColoredGeoJson(samples, colorMetric, metricRef, bands));
  }, [colorMetric, samples, metricRef, isSki]);

  if (!playing) progressIdxRef.current = activeSample?.index ?? 0;
  useEffect(() => {
    if (samples.length < 2) return;
    let shown = -1;
    const tick = () => {
      const src = mapLoadedRef.current ? (mapInstanceRef.current?.getSource('progress-route') as maplibregl.GeoJSONSource | undefined) : undefined;
      const i = progressIdxRef.current;
      if (!src || i === shown) return;
      shown = i;
      src.setData(buildColoredGeoJson(samples.slice(0, i + 1), colorMetric, metricRef, bands));
    };
    tick();
    const id = setInterval(tick, 1000); // chaque ajout redessine tout le relief sous la trace : une fois par seconde
    return () => clearInterval(id);
  }, [samples, colorMetric, metricRef, isSki, resolvedBase, primaryTrack, compareTrack]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (playing || !map || !activeSample || !mapLoadedRef.current) return; // en lecture, la boucle d'images s'en charge
    markerInstanceRef.current?.setLngLat([activeSample.lon, activeSample.lat]);

    if (cameraMode === 'follow') {
      map.easeTo({
        center: [activeSample.lon, activeSample.lat],
        bearing: viewMode === '3d' ? activeSample.bearingDeg : 0,
        pitch: viewMode === '3d' ? REPLAY_PITCH : 0,
        zoom: Math.max(map.getZoom(), 13.4),
        duration: 250
      });
    } else if (cameraMode === 'overview' && samples.length >= 2) {
      map.fitBounds(bounds(samples.map((s) => [s.lon, s.lat])), {
        padding: 36,
        pitch: viewMode === '3d' ? PITCH : 0,
        bearing: viewMode === '3d' ? BEARING : 0,
        duration: 250
      });
    }
  }, [activeSample, cameraMode, viewMode, samples, playing]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !showMarks || samples.length < 2) return;
    const mk = (el: HTMLElement, i: number) => calmMarker(new maplibregl.Marker({ element: el }), playingRef).setLngLat([samples[i].lon, samples[i].lat]).addTo(map);
    const ms: maplibregl.Marker[] = [];
    for (const { km, idx } of kmMarks(samples)) {
      const el = document.createElement('div');
      el.className = 'px-1 rounded bg-slate-950/85 border border-slate-600 text-xs leading-4 text-slate-100 font-semibold pointer-events-none';
      el.textContent = String(km);
      ms.push(mk(el, idx));
    }
    climbs.forEach((c, n) => {
      const el = document.createElement('div');
      el.className = 'w-5 h-5 rounded-full bg-amber-400 text-slate-950 border-2 border-white text-xs font-bold flex items-center justify-center';
      el.textContent = String(n + 1);
      el.title = `Montée ${n + 1} : +${formatNumber(c.deltaM, 0)} m sur ${formatNumber(c.distKm)} km`;
      ms.push(mk(el, c.startIdx));
    });
    const top = summitIndex(samples);
    const el = document.createElement('div');
    el.className = 'px-1.5 py-0.5 rounded-full bg-rose-500 text-white border-2 border-white text-xs font-bold';
    el.textContent = `▲ ${formatNumber(samples[top].ele, 0)} m`;
    el.title = 'Point culminant';
    ms.push(mk(el, top));
    return () => ms.forEach((m) => m.remove());
  }, [samples, climbs, showMarks, resolvedBase, primaryTrack, compareTrack]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !showPois) return;
    const markers = [...racePois, ...pois].map((p) => calmMarker(poiMarker(p), playingRef).addTo(map));
    return () => markers.forEach((m) => m.remove());
  }, [pois, racePois, showPois, resolvedBase, primaryTrack, compareTrack]);

  const handlePosition = (lat: number, lon: number, center: boolean) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (posMarkerRef.current && posMapRef.current !== map) { posMarkerRef.current.remove(); posMarkerRef.current = null; }
    if (!posMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'w-4 h-4 rounded-full bg-blue-500 border-2 border-white shadow-[0_0_0_6px_rgba(59,130,246,0.3)]';
      el.setAttribute('aria-label', 'Ma position');
      posMarkerRef.current = calmMarker(new maplibregl.Marker({ element: el }), playingRef).setLngLat([lon, lat]).addTo(map);
      posMapRef.current = map;
    } else posMarkerRef.current.setLngLat([lon, lat]);
    if (center) { setCameraMode('free'); map.easeTo({ center: [lon, lat], duration: 400 }); }
  };
  useEffect(() => () => { posMarkerRef.current?.remove(); }, []);

  const handleAddPoi = () => {
    if (!activeSample || !onAddPoi || !poiName.trim()) return;
    onAddPoi({
      id: `poi_${Date.now()}`, name: poiName.trim(), type: poiType, lat: activeSample.lat, lon: activeSample.lon,
      note: poiNote.trim() || undefined, source: 'Saisie ALTYO', date: toIso()
    });
    setPoiName('');
    setPoiNote('');
  };

  const elevationChart = useMemo(() => {
    if (samples.length < 2) return null;
    const eles = samples.map((s) => s.ele);
    const minE = Math.min(...eles);
    const maxE = Math.max(...eles);
    const spanE = Math.max(10, maxE - minE);

    const coords = samples.map((s, idx) => {
      const x = (idx / (samples.length - 1)) * 400;
      const y = 70 - ((s.ele - minE) / spanE) * 58;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const runs: { color: string; points: string[] }[] = [];
    samples.forEach((s, idx) => {
      if (idx === 0) return;
      const color = getMetricColor(s, colorMetric, bands, metricRef);
      const last = runs[runs.length - 1];
      if (last && last.color === color) last.points.push(coords[idx]);
      else runs.push({ color, points: [coords[idx - 1], coords[idx]] });
    });
    const metricMissing = colorMetric === 'hr' ? !samples.some((s) => s.hr) : false;

    const activeIdx = activeSample ? Math.min(samples.length - 1, activeSample.index) : 0;
    return {
      minE: Math.round(minE),
      maxE: Math.round(maxE),
      runs: runs.map((r) => ({ color: r.color, points: r.points.join(' ') })),
      metricMissing,
      areaPolygon: `0,72 ${coords.join(' ')} 400,72`,
      climbBands: climbs.map((c) => ({ x: (c.startIdx / (samples.length - 1)) * 400, w: Math.max(2, ((c.endIdx - c.startIdx) / (samples.length - 1)) * 400) })),
      activeX: (activeIdx / (samples.length - 1)) * 400,
      activeY: 70 - (((activeSample?.ele ?? minE) - minE) / spanE) * 58
    };
  }, [samples, activeSample, colorMetric, metricRef, isSki, climbs]);

  const handleProfileClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (samples.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    seek(samples[Math.round(ratio * (samples.length - 1))].tMs);
  };

  const togglePlay = () => {
    if (elapsedMs >= totalDurationMs) seek(0);
    if (!playing) setCameraMode('follow');
    setPlaying((p) => !p);
  };

  const metric = METRICS.find((m) => m.id === colorMetric) ?? METRICS[0];

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
        <div ref={mapContainerRef} className="w-full h-[58vh] min-h-[340px] max-h-[620px]" />

        {gpsActivities.length > 0 && (
          <select
            aria-label="Choisir une sortie"
            value={primaryTrack?.id || ''}
            onChange={(e) => setPrimaryId(e.target.value)}
            className="absolute top-2 left-2 z-10 max-w-[55%] px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-xs text-slate-100"
          >
            {gpsActivities.map((a) => (
              <option key={a.id} value={a.id}>{activityTitle(a)} — {fullDate(a.date)}{a.distanceKm ? ` — ${kmText(a.distanceKm)}` : ''}</option>
            ))}
          </select>
        )}

        <MapControlsOverlay
          viewMode={viewMode}
          onToggleViewMode={() => setViewMode((v) => (v === '3d' ? '2d' : '3d'))}
          layersOpen={layersOpen}
          onToggleLayers={() => setLayersOpen((o) => !o)}
          onCloseLayers={() => setLayersOpen(false)}
          lat={where.lat}
          lon={where.lon}
          france={france}
          baseChoice={baseChoice}
          resolvedBase={resolvedBase}
          onSelectBase={setBaseChoice}
          overlays={overlays}
          onChangeOverlays={setOverlays}
          onLocate={() => locateOnce().then((p) => handlePosition(p.lat, p.lon, true), (e) => setTileError(errorText(e)))}
        />

        {gpsActivities.length === 0 && (
          <p className="absolute left-3 right-24 bottom-3 z-10 rounded-lg bg-slate-950/90 border border-slate-700 text-sm text-slate-300 p-2">
            Aucune trace GPS pour l’instant. Importe une sortie (GPX, TCX ou FIT) depuis « + ».
          </p>
        )}
        {totalDurationMs > 0 && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Mettre le replay en pause' : 'Lancer le replay'}
            className="absolute top-16 left-2 z-10 h-12 min-w-[48px] px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-lg shadow-black/50 flex items-center justify-center gap-2 active:scale-95 transition"
          >
            {playing ? <Pause className="w-5 h-5" /> : <><Play className="w-5 h-5" />{elapsedMs === 0 && <span>Rejouer</span>}</>}
          </button>
        )}
        {ecoNotice && <div role="status" className="absolute bottom-12 left-2 right-14 z-10 rounded-lg bg-slate-950/90 border border-amber-400/60 text-amber-200 text-xs font-medium px-3 py-2 flex items-center gap-2"><span className="flex-1">{ecoNotice}{/économe/.test(ecoNotice) ? '' : ' Touche « 3D » pour le rétablir.'}</span><button type="button" onClick={() => setEcoNotice('')} aria-label="Fermer le message" className="min-h-[44px] min-w-[44px]">✕</button></div>}
        <MapStatusBar chips={statusLine} className="absolute bottom-2 left-2 right-14 z-10 pointer-events-none" />
        {tileError && (
          <div role="alert" className="absolute bottom-12 left-2 right-14 z-10 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">
            {tileError}
          </div>
        )}
      </div>

      {views}
      <p className="text-sm text-slate-400">Choisis une sortie pour lire ses informations, rejouer la trace et toucher le profil d’altitude.</p>

      {primaryTrack && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold nom">{activityTitle(primaryTrack)}</h3>
            <p className="text-sm text-slate-300">
              {fullDate(primaryTrack.date)} · {kmText(primaryTrack.distanceKm) ?? 'sans distance'} · {knownGain(primaryTrack) !== null && 'dénivelé positif '}{gainText(primaryTrack)} · {primaryTrack.durationSec ? formatDuration(primaryTrack.durationSec) : 'durée indisponible'}
              {primaryTrack.avgSpeedKmh ? ` · moy ${formatNumber(primaryTrack.avgSpeedKmh)} km/h` : ''}
              {primaryTrack.trainingLoad ? ` · charge ${primaryTrack.trainingLoad}` : ''}
            </p>
          </div>

          {activeSample && (
            <dl className="grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-1 text-xs">
              <div><dt className="text-slate-300">Altitude</dt><dd className="font-semibold">{hasAltitude(primaryTrack) ? `${formatNumber(activeSample.ele, 0)} m` : 'indisponible'}</dd></div>
              <div><dt className="text-slate-300">Pente</dt><dd className="font-semibold">{hasAltitude(primaryTrack) ? `${activeSample.slopePct > 0 ? '+' : ''}${formatNumber(activeSample.slopePct)} %` : 'indisponible'}</dd></div>
              <div><dt className="text-slate-300">Distance parcourue</dt><dd className="font-semibold">{formatNumber(activeSample.distKm)} km</dd></div>
              <div><dt className="text-slate-300">Vitesse</dt><dd className="font-semibold">{timeKnown ? `${formatNumber(activeSample.speedKmh)} km/h` : 'indisponible'}</dd></div>
              <div><dt className="text-slate-300">Fréquence cardiaque</dt><dd className="font-semibold">{activeSample.hr ? `${activeSample.hr} battements/min` : 'indisponible'}</dd></div>
            </dl>
          )}

          {totalDurationMs > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="px-3.5 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold text-xs flex items-center gap-1.5"
                  >
                    {playing ? <><Pause className="w-3.5 h-3.5" /> Pause</> : <><Play className="w-3.5 h-3.5" /> Rejouer</>}
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); seek(0); }} className="w-12 h-12 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300" aria-label="Revenir au départ">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); setCameraMode('overview'); }} className="w-12 h-12 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300" aria-label="Voir toute la sortie">
                    <Locate className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1 text-xs" role="group" aria-label="Vitesse du replay">
                  {[10, 50, 200].map((mult) => (
                    <button type="button" key={mult} aria-pressed={speedMultiplier === mult} onClick={() => setSpeedMultiplier(mult)} className={chip(speedMultiplier === mult)}>×{mult}</button>
                  ))}
                </div>
                <div className="text-xs font-mono text-slate-300">{timeKnown ? `${formatClock(elapsedMs / 1000)} / ${formatClock(totalDurationMs / 1000)}` : 'Fichier sans heures'}</div>
              </div>

              <input type="range" aria-label="Position dans la sortie" min={0} max={totalDurationMs} step={250} value={elapsedMs} onChange={(e) => seek(Number(e.target.value))} className="w-full accent-emerald-500" />

              {elevationChart && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>{hasAltitude(primaryTrack) ? 'Profil d’altitude (touche le graphique pour déplacer le curseur)' : 'Pas d’altitude dans cette trace'}</span>
                    {hasAltitude(primaryTrack) && <span>de {elevationChart.minE} à {formatNumber(elevationChart.maxE, 0)} m</span>}
                  </div>
                  {elevationChart.metricMissing && <p className="text-sm text-slate-400">Fréquence cardiaque indisponible pour cette trace.</p>}
                  <svg viewBox="0 0 400 72" onClick={handleProfileClick} className="w-full h-20 rounded-xl bg-slate-950 border border-slate-800 cursor-crosshair">
                    <polygon points={elevationChart.areaPolygon} fill="rgba(56, 189, 248, 0.14)" />
                    {elevationChart.climbBands.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={72} fill="rgba(255, 149, 0, 0.13)" />)}
                    {elevationChart.runs.map((r, i) => (
                      <polyline key={i} fill="none" stroke={r.color} strokeWidth="2.2" strokeLinecap="round" points={r.points} />
                    ))}
                    <line x1={elevationChart.activeX} y1={0} x2={elevationChart.activeX} y2={72} stroke="#FF9500" strokeWidth="1.5" strokeDasharray="3 2" />
                    <circle cx={elevationChart.activeX} cy={elevationChart.activeY} r="4.5" fill="#FF9500" stroke="#0B1120" strokeWidth="1.5" />
                  </svg>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {primaryTrack && samples.length >= 5 && (
        <TrackInsightsPanel samples={samples} activity={primaryTrack} onSeek={(i) => { setPlaying(false); seek(samples[i].tMs); }} />
      )}

        <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
          <summary className="cursor-pointer text-sm font-semibold">Options de la trace et comparaison</summary>

          <div className="space-y-2">
            <p className="text-slate-300 font-medium">Couleur de la trace</p>
            <div className="flex flex-wrap gap-2">
              {availableMetrics.map((id) => METRICS.find((m) => m.id === id)!).map((m) => (
                <button type="button" key={m.id} aria-pressed={colorMetric === m.id} onClick={() => setColorMetric(m.id)} className={chip(colorMetric === m.id)}>{m.label}</button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-slate-300 font-medium"><input type="checkbox" checked={showMarks} onChange={(e) => setShowMarks(e.target.checked)} /> Repères sur la carte (km, montées, point culminant)</label>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-slate-300">
              {(metric.id === 'slopeBands' && isSki ? SKI_LEGEND : metric.legend).map((l) => (
                <li key={l.text} className="flex items-center gap-1"><span className="inline-block w-3 h-1.5 rounded" style={{ background: l.color }} aria-hidden="true" />{l.text}</li>
              ))}
            </ul>
          </div>

          {gpsActivities.length > 1 && primaryTrack && (
            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">Comparer avec une autre sortie (fantôme)</span>
              <select value={compareId} onChange={(e) => setCompareId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
                <option value="">Aucune</option>
                {gpsActivities.filter((a) => a.id !== primaryTrack.id).map((a) => (
                  <option key={a.id} value={a.id}>{a.title} ({formatNumber(a.distanceKm)} km, {gainText(a)})</option>
                ))}
              </select>
            </label>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-slate-300 font-medium">
              <input type="checkbox" checked={showPois} onChange={(e) => setShowPois(e.target.checked)} /> Points d’intérêt sur la carte ({pois.length + racePois.length})
            </label>
            {showPois && onAddPoi && primaryTrack && (
              <div className="space-y-1">
                <p className="text-slate-300">Le point est posé à la position du curseur de la sortie.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={poiType} onChange={(e) => setPoiType(e.target.value as PoiType)} aria-label="Type de point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2">
                    {(Object.keys(POI_LABEL) as PoiType[]).map((t) => <option key={t} value={t}>{POI_LABEL[t]}</option>)}
                  </select>
                  <input value={poiName} onChange={(e) => setPoiName(e.target.value)} placeholder="Nom" aria-label="Nom du point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2" />
                  <input value={poiNote} onChange={(e) => setPoiNote(e.target.value)} placeholder="Note (facultatif)" aria-label="Note du point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2" />
                  <button type="button" disabled={!activeSample || !poiName.trim()} onClick={handleAddPoi} className="px-3 py-2 rounded-lg bg-sky-500/20 text-sky-300 disabled:opacity-40">Ajouter ce point</button>
                </div>
                {pois.length > 0 && (
                  <ul className="space-y-0.5 text-slate-300">
                    {pois.map((p) => (
                      <li key={p.id} className="flex justify-between gap-2">
                        <span className="nom">{POI_LABEL[p.type]} · {p.name}{p.date && ` · ${fullDate(p.date)}`}</span>
                        {onRemovePoi && <button type="button" onClick={() => { if (window.confirm(`Supprimer le point « ${p.name} » ?`)) onRemovePoi(p.id); }} className="text-slate-400 hover:text-rose-400">Supprimer</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </details>

      {primaryTrack && compareTrack && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-xs">
          <h4 className="font-semibold text-slate-200">Comparaison de deux sorties</h4>
          <div className="grid grid-cols-4 gap-2 text-slate-300 border-b border-slate-800 pb-1">
            <span />
            <span className="text-emerald-400">Sortie affichée</span>
            <span className="text-sky-400">Comparée</span>
            <span>Écart</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Distance</span>
            <span>{formatNumber(primaryTrack.distanceKm)} km</span>
            <span>{formatNumber(compareTrack.distanceKm)} km</span>
            <span>{formatNumber(primaryTrack.distanceKm - compareTrack.distanceKm)} km</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Dénivelé positif</span>
            <span>{gainText(primaryTrack).replace('dénivelé ', '')}</span>
            <span>{gainText(compareTrack).replace('dénivelé ', '')}</span>
            <span>{knownGain(primaryTrack) !== null && knownGain(compareTrack) !== null ? `${primaryTrack.elevationGainM - compareTrack.elevationGainM} m` : '—'}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Vitesse moyenne</span>
            <span>{formatNumber(primaryTrack.avgSpeedKmh)} km/h</span>
            <span>{formatNumber(compareTrack.avgSpeedKmh)} km/h</span>
            <span>{formatNumber(primaryTrack.avgSpeedKmh - compareTrack.avgSpeedKmh, 1)} km/h</span>
          </div>
          {ghost?.ok ? (
            <p className="pt-1 border-t border-slate-800 text-slate-200" role="status">
              Fantôme (point bleu) : {compareTrack.title}, {fullDate(compareTrack.date)}. Écart à cet instant :{' '}
              <strong className="text-emerald-300">{formatGap(gapMs(samples, ghost.samples, elapsedMs) ?? 0)}</strong> (à distance parcourue égale, en proportion).
            </p>
          ) : (
            ghost && 'reason' in ghost && <p className="pt-1 border-t border-slate-800 text-slate-300">{ghost.reason}</p>
          )}
        </div>
      )}
    </div>
  );
};
