import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Play, Pause, Box, Map as MapIcon, Layers, Upload, RotateCcw, Locate, Route as RouteIcon } from 'lucide-react';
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
import { BASE_LABEL, TILE_LAYERS, choicesAt, inFrance, isPlan, rasterOf, resolveBase, styleOf, type BaseChoice } from '../lib/basemaps';
import { GUIDE_ACCEPT, GUIDE_MAX, addGuide, buildGuide, type GuideRoute } from '../lib/guide';
import { detectClimbs, kmMarks, summitIndex } from '../lib/trackInsights';
import { TrackInsightsPanel } from './TrackInsightsPanel';
import { GuideNavPanel } from './GuideNavPanel';
import { RoutePlannerPanel } from './RoutePlannerPanel';
import type { LonLat } from '../lib/routePlanner';
import { typicalSpeedKmh } from '../lib/guideNav';
import { OVERLAYS, loadOverlays, overlayAvailable, saveOverlays, type OverlayId, type OverlayPrefs } from '../lib/mapOverlays';

export { TILE_LAYERS } from '../lib/basemaps';
export type { BaseLayerId } from '../lib/basemaps';

interface Props {
  activities: ActivityRecord[];
  selectedActivityId?: string;
  /** Points d'intérêt saisis par l'utilisateur et ceux des GPX de courses cibles. */
  pois?: PointOfInterest[];
  racePois?: PointOfInterest[];
  onAddPoi?: (p: PointOfInterest) => void;
  onRemovePoi?: (id: string) => void;
  /** Parcours de guidage importés (GPX), conservés sur l'appareil. */
  guides?: GuideRoute[];
  onChangeGuides?: (g: GuideRoute[]) => void;
  /** FTP de l'athlète (W) : sert à colorer la trace par zones de puissance. */
  ftpWatts?: number;
}

const EXAGGERATION = 1.35;
const PITCH = 62;
const BEARING = 20;
const GUIDE_COLOR = '#f472b6';
const DEFAULT_CENTER = { lat: 44.565, lon: 6.495 };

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
    legend: [{ color: '#0072FF', text: 'plus rapide que votre moyenne (+10 %)' }, { color: '#00D2FF', text: 'proche de votre moyenne' }, { color: '#FF9500', text: 'plus lent (−10 %)' }, { color: '#64748b', text: 'à l’arrêt' }]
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

/** Couleurs proposées selon le sport (trail d'abord, puis vélo, puis ski de rando) ; la puissance seulement si la trace en contient et que la FTP est connue. */
export function metricsFor(sport: string, hasPower: boolean, hasFtp: boolean): ColorMetric3D[] {
  if (['trail', 'running', 'hiking'].includes(sport)) return ['slope', 'slopeBands', 'pace', 'hr', 'vam'];
  if (['road_cycling', 'mtb', 'gravel'].includes(sport)) return hasPower && hasFtp ? ['slope', 'speed', 'power', 'hr', 'vam'] : ['slope', 'speed', 'hr', 'vam'];
  if (['ski_touring', 'ski_nordic'].includes(sport)) return ['slopeBands', 'slope', 'hr', 'vam', 'speed'];
  return ['slope', 'hr', 'speed', 'vam'];
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const fmtDuration = (sec: number) => `${Math.floor(sec / 3600)} h ${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`;

/** Ski : les repères de terrain se lisent en degrés (25°, 30°, 35° ≈ 47 %, 58 %, 70 %), pas en pourcentage de sentier. */
const SKI_BANDS: [number, number, number] = [47, 58, 70];
const SKI_LEGEND = [{ color: '#00D2FF', text: 'moins de 25°' }, { color: '#FF9500', text: '25 à 30°' }, { color: '#FF6B00', text: '30 à 35°' }, { color: '#ef4444', text: '35° et plus (montée ou descente)' }];

function buildColoredGeoJson(samples: ReplaySample[], metric: ColorMetric3D, ref?: number, bands?: [number, number, number]) {
  const features = samples.slice(1).map((curr, idx) => {
    const prev = samples[idx];
    return {
      type: 'Feature' as const,
      properties: { color: getMetricColor(curr, metric, bands, ref) },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [prev.lon, prev.lat, prev.ele],
          [curr.lon, curr.lat, curr.ele]
        ]
      }
    };
  });
  return { type: 'FeatureCollection' as const, features };
}

const bounds = (coords: [number, number][]): [[number, number], [number, number]] => {
  const lons = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};

export const Map2D3DView: React.FC<Props> = ({ activities, selectedActivityId, pois = [], racePois = [], onAddPoi, onRemovePoi, guides = [], onChangeGuides, ftpWatts }) => {
  const gpsActivities = useMemo(() => activities.filter((a) => a.points.length >= 2), [activities]);
  const [primaryId, setPrimaryId] = useState<string>(selectedActivityId || gpsActivities[0]?.id || '');
  const [compareId, setCompareId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [baseChoice, setBaseChoice] = useState<BaseChoice>('plan');
  const [baseOpen, setBaseOpen] = useState(false);
  const [tileError, setTileError] = useState('');

  const [cameraMode, setCameraMode] = useState<Camera3DMode>('overview');
  const [colorMetric, setColorMetric] = useState<ColorMetric3D>('slope');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(10);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);

  const [showPois, setShowPois] = useState(true);
  const [poiType, setPoiType] = useState<PoiType>('sommet');
  const [poiName, setPoiName] = useState('');
  const [poiNote, setPoiNote] = useState('');

  const [guideId, setGuideId] = useState('');
  const [guideMsg, setGuideMsg] = useState('');
  const guideInputRef = useRef<HTMLInputElement | null>(null);
  const guideFitRef = useRef('');
  const guide = useMemo(() => guides.find((g) => g.id === guideId) ?? null, [guides, guideId]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef<boolean>(false);
  const markerInstanceRef = useRef<maplibregl.Marker | null>(null);
  const ghostMarkerRef = useRef<maplibregl.Marker | null>(null);
  const bearingRef = useRef(BEARING);
  // Le cap change d'un point à l'autre : on le lisse (15 % vers la cible, par le plus court chemin) pour que la caméra ne saccade pas
  const smoothBearing = (target?: number) => {
    if (target === undefined || Number.isNaN(target)) return bearingRef.current;
    const diff = ((target - bearingRef.current + 540) % 360) - 180;
    bearingRef.current = (bearingRef.current + diff * 0.15 + 360) % 360;
    return bearingRef.current;
  };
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

  const totalDurationMs = samples.length ? samples[samples.length - 1].tMs : 0;
  const hasPower = useMemo(() => samples.some((x) => x.power), [samples]);
  const availableMetrics = useMemo(() => metricsFor(primaryTrack?.sport ?? '', hasPower, !!ftpWatts), [primaryTrack?.sport, hasPower, ftpWatts]);
  useEffect(() => { if (!availableMetrics.includes(colorMetric)) setColorMetric(availableMetrics[0]); }, [availableMetrics, colorMetric]);
  // Référence des couleurs : allure → vitesse moyenne de la sortie ; puissance → FTP
  const isSki = ['ski_touring', 'ski_nordic'].includes(primaryTrack?.sport ?? '');
  const bands = isSki ? SKI_BANDS : undefined;
  const metricRef = colorMetric === 'power' ? ftpWatts : primaryTrack?.avgSpeedKmh;
  const climbs = useMemo(() => detectClimbs(samples, 'montee', ['road_cycling', 'mtb', 'gravel'].includes(primaryTrack?.sport ?? '') ? 30 : 40), [samples, primaryTrack?.sport]);
  const [showMarks, setShowMarks] = useState(true);
  const [following, setFollowing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [planPts, setPlanPts] = useState<LonLat[]>([]);
  const planningRef = useRef(false);
  planningRef.current = planning;
  const posMarkerRef = useRef<maplibregl.Marker | null>(null);
  const posMapRef = useRef<maplibregl.Map | null>(null);
  const [overlays, setOverlays] = useState<OverlayPrefs>(loadOverlays);
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;

  // Fond de carte : « Plan » ou « Photo » au choix de l'utilisateur, fournisseur selon le lieu de la sortie (ou du guidage)
  const where = samples[0] ?? (guide ? { lon: guide.line[0][0], lat: guide.line[0][1] } : DEFAULT_CENTER);
  const whereLon = 'lon' in where ? where.lon : 0;
  const resolvedBase = resolveBase(baseChoice, where.lat, whereLon);
  const france = inFrance(where.lat, whereLon);

  // Fantôme : la 2e sortie rejouée en même temps, seulement si c'est le même parcours avec de vraies heures GPS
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
    setElapsedMs(0);
    setPlaying(false);
  }, [primaryTrack?.id]);

  // Smooth requestAnimationFrame playback loop
  useEffect(() => {
    if (!playing || totalDurationMs <= 0) return;
    let rafId = 0;
    let lastFrameTime = performance.now();
    const step = (now: number) => {
      const dt = Math.min(250, now - lastFrameTime);
      lastFrameTime = now;
      setElapsedMs((prev) => {
        const next = prev + dt * speedMultiplier;
        if (next >= totalDurationMs) {
          setPlaying(false);
          return totalDurationMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speedMultiplier, totalDurationMs]);

  // Carte MapLibre : recréée seulement quand le fond ou les traces affichées changent
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      mapLoadedRef.current = false;
    }

    const start = samples[0] || where;
    const raster = rasterOf(resolvedBase);
    setTileError('');

    const dem = {
      type: 'raster-dem' as const,
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium' as const,
      tileSize: 256,
      maxzoom: 14
    };
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: raster
        ? {
            version: 8,
            sources: { baseRaster: { type: 'raster', tiles: [raster.url], tileSize: 256, attribution: raster.attribution, ...(raster.maxzoom ? { maxzoom: raster.maxzoom } : {}) }, terrainDem: dem },
            layers: [{ id: 'base-layer', type: 'raster', source: 'baseRaster' }],
            terrain: viewMode === '3d' ? { source: 'terrainDem', exaggeration: EXAGGERATION } : undefined
          }
        : styleOf(resolvedBase),
      center: [start.lon, start.lat],
      zoom: 13.2,
      pitch: viewMode === '3d' ? PITCH : 0,
      bearing: viewMode === '3d' ? BEARING : 0,
      maxPitch: 75 // le défaut (60) ramenait le PITCH de 62 à 60
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    // Sans ce message, un serveur de tuiles indisponible laisse simplement un fond noir
    map.on('error', (e: any) => {
      const src = e?.sourceId;
      if (src === 'terrainDem') setTileError('Relief 3D indisponible (réseau) : la carte reste affichée à plat.');
      else if (src === 'baseRaster' || (!raster && (!src || src === 'openmaptiles'))) {
        setTileError(`Fond « ${BASE_LABEL[resolvedBase]} » indisponible (réseau ou serveur). Essayez l’autre fond.`);
      }
    });

    const onUserInteract = () => {
      if (cameraModeRef.current === 'follow') setCameraMode('free');
    };
    map.on('dragstart', onUserInteract);
    map.on('wheel', onUserInteract);

    const el = document.createElement('div');
    el.className = 'relative w-7 h-7 flex items-center justify-center';
    el.innerHTML = '<span class="absolute inset-0 rounded-full bg-amber-400/50 motion-safe:animate-ping"></span><span class="relative w-5 h-5 rounded-full bg-amber-400 border-2 border-white shadow-[0_0_18px_rgba(251,191,36,0.95)]"></span>'; // texte fixe, aucune donnée utilisateur
    markerInstanceRef.current = samples.length ? new maplibregl.Marker({ element: el }).setLngLat([start.lon, start.lat]).addTo(map) : null;
    if (samples.length >= 2) {
      const pin = (txt: string, title: string, cls: string) => {
        const e = document.createElement('div');
        e.className = `w-6 h-6 rounded-full border-2 border-white text-[11px] font-bold flex items-center justify-center shadow ${cls}`;
        e.textContent = txt; e.title = title;
        return e;
      };
      const end = samples[samples.length - 1];
      new maplibregl.Marker({ element: pin('D', 'Départ', 'bg-emerald-400 text-slate-950') }).setLngLat([start.lon, start.lat]).addTo(map);
      new maplibregl.Marker({ element: pin('A', 'Arrivée', 'bg-rose-500 text-white') }).setLngLat([end.lon, end.lat]).addTo(map);
    }
    if (ghostRef.current?.ok) {
      const gEl = document.createElement('div');
      gEl.className = 'w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow-[0_0_16px_rgba(56,189,248,0.95)]';
      ghostMarkerRef.current = new maplibregl.Marker({ element: gEl }).setLngLat([ghostRef.current.samples[0].lon, ghostRef.current.samples[0].lat]).addTo(map);
    }

    // Carte → profil : toucher la trace place le curseur du profil (marqueur et profil restent synchronisés)
    map.on('click', (e) => {
      if (planningRef.current) { setPlanPts((p) => [...p, [e.lngLat.lng, e.lngLat.lat]]); return; } // mode planification : le toucher pose un point
      const i = nearestSampleIndex(samples, e.lngLat.lng, e.lngLat.lat);
      if (i < 0) return;
      const p = map.project([samples[i].lon, samples[i].lat]);
      if (Math.hypot(p.x - e.point.x, p.y - e.point.y) > 40) return; // loin de la trace : on ignore
      setPlaying(false);
      setElapsedMs(samples[i].tMs);
    });

    map.on('load', () => {
      if (!map.getSource('terrainDem')) {
        map.addSource('terrainDem', dem);
        if (viewMode === '3d') map.setTerrain({ source: 'terrainDem', exaggeration: EXAGGERATION });
      }
      mapLoadedRef.current = true;
      // Couches IGN (France) : ajoutées masquées ou visibles selon les réglages, sous la trace (insérées avant ses couches)
      for (const o of OVERLAYS) {
        if (!o.url || !overlayAvailable(o, resolvedBase, france)) continue;
        try {
          map.addSource(`ov-${o.id}`, { type: 'raster', tiles: [o.url], tileSize: 256, attribution: o.attribution, maxzoom: 17 });
          map.addLayer({ id: `ov-${o.id}`, type: 'raster', source: `ov-${o.id}`, layout: { visibility: overlaysRef.current.on[o.id] ? 'visible' : 'none' }, paint: { 'raster-opacity': overlaysRef.current.opacity } });
        } catch { /* la couche est un plus : la carte reste utilisable sans elle */ }
      }
      if (isPlan(resolvedBase)) {
        // ombrage du relief : sans lui, le plan reste plat à l'œil même en 3D (inutile sur une photo, qui a ses ombres)
        try {
          map.addSource('hillshadeDem', dem);
          map.addLayer({ id: 'relief-shade', type: 'hillshade', source: 'hillshadeDem', layout: { visibility: overlaysRef.current.on.ombrage ? 'visible' : 'none' }, paint: { 'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#0B1120', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#64748b' } });
        } catch { /* l'ombrage est un plus : la trace reste affichée sans lui */ }
      }
      if (samples.length >= 2) {
        map.addSource('full-route', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: samples.map((s) => [s.lon, s.lat, s.ele]) } }
        });
        // liseré blanc : la trace reste lisible sur un plan clair comme sur une photo
        map.addLayer({ id: 'full-route-ghost', type: 'line', source: 'full-route', paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.75 } });
        map.addSource('colored-route', { type: 'geojson', data: buildColoredGeoJson(samples, colorMetric, metricRef, bands) });
        map.addLayer({ id: 'colored-route-layer', type: 'line', source: 'colored-route', paint: { 'line-color': ['get', 'color'], 'line-width': 5.5, 'line-opacity': 0.5 } }); // le reste à parcourir est atténué
        map.addSource('progress-route', { type: 'geojson', data: buildColoredGeoJson(samples.slice(0, 1), colorMetric, metricRef, bands) });
        map.addLayer({ id: 'progress-route-layer', type: 'line', source: 'progress-route', paint: { 'line-color': ['get', 'color'], 'line-width': 6.5 } }); // la partie déjà parcourue, pleine couleur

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

  // Le fantôme avance à son propre rythme enregistré, sur le même temps écoulé
  useEffect(() => {
    if (!ghost?.ok) return;
    const g = getSampleAtElapsedMs(ghost.samples, elapsedMs);
    if (g) ghostMarkerRef.current?.setLngLat([g.lon, g.lat]);
  }, [elapsedMs, ghost]);

  // Couches : visibilité et transparence changent sans recréer la carte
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

  // Bascule 2D / 3D sans recharger les tuiles
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (viewMode === '3d') {
      map.setTerrain({ source: 'terrainDem', exaggeration: EXAGGERATION });
      map.easeTo({ pitch: PITCH, bearing: BEARING, duration: 250 });
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 250 });
    }
  }, [viewMode]);

  // Couleur du tracé : mise à jour sans recréer la carte
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapLoadedRef.current || samples.length < 2) return;
    const src = map.getSource('colored-route') as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(buildColoredGeoJson(samples, colorMetric, metricRef, bands));
  }, [colorMetric, samples, metricRef, isSki]);

  // Partie déjà parcourue : redessinée au plus tous les 150 ms (le tracé complet compte jusqu'à 900 segments)
  const progressIdxRef = useRef(0);
  progressIdxRef.current = activeSample?.index ?? 0;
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
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [samples, colorMetric, metricRef, isSki, resolvedBase, primaryTrack, compareTrack]);

  // Marqueur et caméra pendant le replay. Déplacer la caméra avant la fin du chargement (avec relief 3D) bloquait
  // définitivement la boucle de rendu MapLibre : aucune tuile n'était demandée → fond de carte noir
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !activeSample || !mapLoadedRef.current) return;
    markerInstanceRef.current?.setLngLat([activeSample.lon, activeSample.lat]);

    if (cameraMode === 'follow') {
      map.easeTo({
        center: [activeSample.lon, activeSample.lat],
        bearing: viewMode === '3d' ? smoothBearing(activeSample.bearingDeg) : 0,
        pitch: viewMode === '3d' ? PITCH : 0,
        zoom: Math.max(map.getZoom(), 14.2),
        duration: 100,
        easing: (t) => t
      });
    } else if (cameraMode === 'overview' && samples.length >= 2) {
      map.fitBounds(bounds(samples.map((s) => [s.lon, s.lat])), {
        padding: 36,
        pitch: viewMode === '3d' ? PITCH : 0,
        bearing: viewMode === '3d' ? BEARING : 0,
        duration: 250
      });
    }
  }, [activeSample, cameraMode, viewMode, samples]);

  // Parcours de guidage : pointillés roses sur la carte ; cadrage seulement quand on le choisit (pas à chaque redessin)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const apply = () => {
      for (const id of ['guide-route-line', 'guide-route-casing']) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource('guide-route')) map.removeSource('guide-route');
      if (!guide || guide.line.length < 2) return;
      map.addSource('guide-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: guide.line } } });
      map.addLayer({ id: 'guide-route-casing', type: 'line', source: 'guide-route', paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'guide-route-line', type: 'line', source: 'guide-route', paint: { 'line-color': GUIDE_COLOR, 'line-width': 4, 'line-dasharray': [2, 1.5] } });
      if (guideFitRef.current !== guide.id) {
        guideFitRef.current = guide.id;
        setCameraMode('free');
        map.fitBounds(bounds(guide.line), { padding: 40, duration: 500 });
      }
    };
    if (mapLoadedRef.current) apply();
    else map.once('load', apply);
  }, [guide, resolvedBase, primaryTrack, compareTrack]);

  // Planificateur : ligne et points numérotés (marqueurs HTML), redessinés si la carte est recréée
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const ms: maplibregl.Marker[] = [];
    const apply = () => {
      for (const id of ['plan-route-line', 'plan-route-casing']) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource('plan-route')) map.removeSource('plan-route');
      if (planPts.length < 2) return;
      map.addSource('plan-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: planPts } } });
      map.addLayer({ id: 'plan-route-casing', type: 'line', source: 'plan-route', paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'plan-route-line', type: 'line', source: 'plan-route', paint: { 'line-color': '#22c55e', 'line-width': 4 } });
    };
    if (mapLoadedRef.current) apply(); else map.once('load', apply);
    planPts.forEach(([lon, lat], i) => {
      const el = document.createElement('div');
      el.className = `w-5 h-5 rounded-full border-2 border-white text-[10px] font-bold flex items-center justify-center pointer-events-none ${i === 0 ? 'bg-emerald-500 text-white' : 'bg-slate-950 text-slate-100'}`;
      el.textContent = i === 0 ? 'D' : String(i);
      ms.push(new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map));
    });
    return () => ms.forEach((m) => m.remove());
  }, [planPts, resolvedBase, primaryTrack, compareTrack]);

  // Repères automatiques : km, point culminant, départ des montées (marqueurs HTML : pas de police à charger)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !showMarks || samples.length < 2) return;
    const mk = (el: HTMLElement, i: number) => new maplibregl.Marker({ element: el }).setLngLat([samples[i].lon, samples[i].lat]).addTo(map);
    const ms: maplibregl.Marker[] = [];
    for (const { km, idx } of kmMarks(samples)) {
      const el = document.createElement('div');
      el.className = 'px-1 rounded bg-slate-950/85 border border-slate-600 text-[10px] leading-4 text-slate-100 font-semibold pointer-events-none';
      el.textContent = String(km);
      ms.push(mk(el, idx));
    }
    climbs.forEach((c, n) => {
      const el = document.createElement('div');
      el.className = 'w-5 h-5 rounded-full bg-amber-400 text-slate-950 border-2 border-white text-[10px] font-bold flex items-center justify-center';
      el.textContent = String(n + 1);
      el.title = `Montée ${n + 1} : +${c.deltaM} m sur ${c.distKm} km`;
      ms.push(mk(el, c.startIdx));
    });
    const top = summitIndex(samples);
    const el = document.createElement('div');
    el.className = 'px-1.5 py-0.5 rounded-full bg-rose-500 text-white border-2 border-white text-[10px] font-bold';
    el.textContent = `▲ ${Math.round(samples[top].ele)} m`;
    el.title = 'Point culminant';
    ms.push(mk(el, top));
    return () => ms.forEach((m) => m.remove());
  }, [samples, climbs, showMarks, resolvedBase, primaryTrack, compareTrack]);

  // Points d'intérêt : marqueurs avec fiche (texte brut : les noms viennent aussi de fichiers GPX)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !showPois) return;
    const markers = [...racePois, ...pois].map((p) => {
      const el = document.createElement('div');
      el.className = `w-5 h-5 rounded-full border-2 border-white text-[10px] font-bold flex items-center justify-center ${p.type === 'danger' ? 'bg-rose-500 text-white' : 'bg-sky-400 text-slate-950'}`;
      el.textContent = POI_LABEL[p.type][0];
      el.title = p.name;
      const box = document.createElement('div');
      [`${p.name}`, `${POI_LABEL[p.type]}`, `Source : ${p.source}`, `Date : ${p.date ?? 'non renseignée'}`, p.note ?? ''].filter(Boolean).forEach((line, i) => {
        const row = document.createElement(i === 0 ? 'strong' : 'div');
        row.textContent = line;
        row.style.color = '#0B1120';
        box.appendChild(row);
      });
      return new maplibregl.Marker({ element: el })
        .setLngLat([p.lon, p.lat])
        .setPopup(new maplibregl.Popup({ offset: 14 }).setDOMContent(box))
        .addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [pois, racePois, showPois, resolvedBase, primaryTrack, compareTrack]);

  // Point bleu de ma position pendant le guidage (recréé si la carte a été recréée entre-temps)
  const handlePosition = (lat: number, lon: number, center: boolean) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (posMarkerRef.current && posMapRef.current !== map) { posMarkerRef.current.remove(); posMarkerRef.current = null; }
    if (!posMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'w-4 h-4 rounded-full bg-blue-500 border-2 border-white shadow-[0_0_0_6px_rgba(59,130,246,0.3)]';
      el.setAttribute('aria-label', 'Ma position');
      posMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map);
      posMapRef.current = map;
    } else posMarkerRef.current.setLngLat([lon, lat]);
    if (center) { setCameraMode('free'); map.easeTo({ center: [lon, lat], duration: 400 }); }
  };
  const stopFollowing = () => { setFollowing(false); posMarkerRef.current?.remove(); posMarkerRef.current = null; };
  useEffect(() => { if (!guide) stopFollowing(); }, [guide]);
  useEffect(() => () => { posMarkerRef.current?.remove(); }, []);

  const handleAddPoi = () => {
    if (!activeSample || !onAddPoi || !poiName.trim()) return;
    onAddPoi({
      id: `poi_${Date.now()}`, name: poiName.trim(), type: poiType, lat: activeSample.lat, lon: activeSample.lon,
      note: poiNote.trim() || undefined, source: 'Saisie ALTYO', date: new Date().toISOString().slice(0, 10)
    });
    setPoiName('');
    setPoiNote('');
  };

  const handleGuideFile = async (file: File | undefined) => {
    if (!file || !onChangeGuides) return;
    setGuideMsg('');
    try {
      const g = buildGuide(await file.text());
      const r = addGuide(guides, g);
      if (r.error) return setGuideMsg(r.error);
      onChangeGuides(r.list);
      setGuideId(g.id);
      setGuideMsg(`« ${g.name} » ajouté : ${g.distanceKm} km${g.gainM != null ? `, dénivelé positif ${Math.round(g.gainM)} m` : ', altitudes absentes du fichier'}.`);
    } catch (e: any) {
      setGuideMsg(e?.message ?? 'Fichier illisible.');
    }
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

    // Profil coloré avec la même métrique et les mêmes couleurs que la trace sur la carte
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
    // Même axe que le dessin (index d'échantillon) : le curseur tombe exactement là où on a touché
    setElapsedMs(samples[Math.round(ratio * (samples.length - 1))].tMs);
  };

  const togglePlay = () => {
    if (elapsedMs >= totalDurationMs) setElapsedMs(0);
    if (!playing) setCameraMode('follow');
    setPlaying((p) => !p);
  };
  const overlayBtn = 'px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 backdrop-blur';
  const chip = (on: boolean) =>
    `px-3 py-2 rounded-lg text-xs border ${on ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300' : 'border-slate-700 bg-slate-950 text-slate-400'}`;
  const metric = METRICS.find((m) => m.id === colorMetric) ?? METRICS[0];

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-400 pl-12 min-h-[40px]">
        Votre sortie sur la carte, en relief 3D ou à plat. Touchez la trace pour lire l’altitude et la pente à cet endroit, ou rejouez la sortie plus bas.
      </p>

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
              <option key={a.id} value={a.id}>{a.title} — {a.distanceKm} km</option>
            ))}
          </select>
        )}

        <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-2">
          <button type="button" onClick={() => setViewMode(viewMode === '3d' ? '2d' : '3d')} className={overlayBtn} aria-label={viewMode === '3d' ? 'Passer en carte à plat' : 'Passer en relief 3D'}>
            {viewMode === '3d' ? <><Box className="w-3.5 h-3.5" /> 3D</> : <><MapIcon className="w-3.5 h-3.5" /> 2D</>}
          </button>
          <button type="button" onClick={() => setBaseOpen((o) => !o)} className={overlayBtn} aria-expanded={baseOpen}>
            <Layers className="w-3.5 h-3.5" /> Couches
          </button>
          {baseOpen && (
            <div className="rounded-xl bg-slate-950/95 border border-slate-700 p-2.5 space-y-2.5 w-64 max-h-[46vh] overflow-y-auto text-xs">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Fond de carte">
                {choicesAt(where.lat, whereLon).map((c) => (
                  <button type="button" key={c.id} onClick={() => { setBaseChoice(c.id); setBaseOpen(false); }} aria-pressed={baseChoice === c.id} className={chip(baseChoice === c.id)}>{c.label}</button>
                ))}
              </div>
              <p className="text-slate-400">{BASE_LABEL[resolvedBase]}. « Plan » et « Photo » changent de fournisseur selon le lieu de la sortie.</p>
              <div className="border-t border-slate-800 pt-2 space-y-2" role="group" aria-label="Couches superposées">
                {OVERLAYS.filter((o) => overlayAvailable(o, resolvedBase, france)).map((o) => (
                  <div key={o.id}>
                    <label title={o.hint} className="flex items-center gap-2 min-h-[32px] text-slate-100 font-medium">
                      <input type="checkbox" checked={overlays.on[o.id]} onChange={(e) => setOverlays((p) => ({ ...p, on: { ...p.on, [o.id as OverlayId]: e.target.checked } }))} className="w-4 h-4 accent-[#00D2FF]" />
                      {o.label}
                    </label>
                    {overlays.on[o.id] && o.id === 'pentes' && <p className="text-slate-400 pl-6">{o.hint}</p>}
                  </div>
                ))}
                {OVERLAYS.some((o) => o.url && overlayAvailable(o, resolvedBase, france)) ? (
                  <label className="block text-slate-300">Transparence des couches
                    <input type="range" min={0.2} max={1} step={0.1} value={overlays.opacity} onChange={(e) => setOverlays((p) => ({ ...p, opacity: Number(e.target.value) }))} className="w-full accent-[#00D2FF]" />
                  </label>
                ) : <p className="text-slate-500">Pentes et courbes de niveau : France seulement (couches IGN).</p>}
              </div>
            </div>
          )}
          {onChangeGuides && (
            <button type="button" onClick={() => setPlanning((v) => !v)} aria-pressed={planning} className={`${overlayBtn} ${planning ? 'ring-2 ring-emerald-400' : ''}`} aria-label="Planifier un parcours sur la carte">
              <RouteIcon className="w-3.5 h-3.5" /> Planifier
            </button>
          )}
          {onChangeGuides && (
            <button type="button" onClick={() => guideInputRef.current?.click()} className={overlayBtn} aria-label="Importer un parcours (GPX, KML, TCX ou GeoJSON)">
              <Upload className="w-3.5 h-3.5" /> Guidage
            </button>
          )}
        </div>
        <input ref={guideInputRef} type="file" accept={GUIDE_ACCEPT} className="hidden" onChange={(e) => { handleGuideFile(e.target.files?.[0]); e.target.value = ''; }} />

        {gpsActivities.length === 0 && !guide && (
          <p className="absolute left-3 right-24 bottom-3 z-10 rounded-lg bg-slate-950/90 border border-slate-700 text-xs text-slate-300 p-2">
            Aucune trace GPS pour l’instant. Importez une sortie (fichier GPX, TCX ou FIT) ou ajoutez un parcours de guidage.
          </p>
        )}
        {totalDurationMs > 0 && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Mettre le replay en pause' : 'Lancer le replay'}
            className="absolute top-14 left-2 z-10 h-12 min-w-[48px] px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-lg shadow-black/50 flex items-center justify-center gap-2 active:scale-95 transition"
          >
            {playing ? <Pause className="w-5 h-5" /> : <><Play className="w-5 h-5" />{elapsedMs === 0 && <span>Rejouer la sortie</span>}</>}
          </button>
        )}
        {tileError && (
          <div role="alert" className="absolute bottom-2 left-2 right-14 z-10 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">
            {tileError}
          </div>
        )}
      </div>

      {planning && onChangeGuides && (
        <RoutePlannerPanel
          points={planPts}
          activities={activities}
          defaultSport={primaryTrack?.sport ?? 'trail'}
          onUndo={() => setPlanPts((p) => p.slice(0, -1))}
          onClear={() => setPlanPts([])}
          onLoop={() => setPlanPts((p) => (p.length >= 3 ? [...p, p[0]] : p))}
          onClose={() => setPlanning(false)}
          onSave={(gpx) => {
            try {
              const g = buildGuide(gpx);
              const r = addGuide(guides, g);
              if (r.error) return r.error;
              onChangeGuides(r.list);
              setGuideId(g.id);
              setGuideMsg(`« ${g.name} » enregistré : ${g.distanceKm} km${g.gainM != null ? `, dénivelé positif ${Math.round(g.gainM)} m` : ''}. Touchez « Me guider » pour le suivre.`);
              setPlanning(false);
              setPlanPts([]);
            } catch (e: any) { return e?.message ?? 'Tracé illisible.'; }
          }}
        />
      )}
      {guideMsg && <p className="text-xs text-slate-300" role="status">{guideMsg}</p>}
      {guide && !following && (
        <button type="button" onClick={() => setFollowing(true)} className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-altyo-cyan to-altyo-blue text-slate-950 text-sm font-semibold flex items-center justify-center gap-2">
          <Locate className="w-4 h-4" aria-hidden="true" /> Me guider sur « {guide.name} »
        </button>
      )}
      {guide && following && <GuideNavPanel guide={guide} speedKmh={typicalSpeedKmh(activities, primaryTrack?.sport ?? 'trail')} onPosition={handlePosition} onStop={stopFollowing} />}

      {primaryTrack && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold">{primaryTrack.title}</h3>
            <p className="text-xs text-slate-400">
              {primaryTrack.distanceKm} km · dénivelé positif {Math.round(primaryTrack.elevationGainM)} m · {fmtDuration(primaryTrack.durationSec)}
            </p>
          </div>

          {activeSample && (
            <dl className="grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-1 text-xs">
              <div><dt className="text-slate-400">Altitude</dt><dd className="font-semibold">{Math.round(activeSample.ele)} m</dd></div>
              <div><dt className="text-slate-400">Pente</dt><dd className="font-semibold">{activeSample.slopePct > 0 ? `+${activeSample.slopePct}` : activeSample.slopePct} %</dd></div>
              <div><dt className="text-slate-400">Distance parcourue</dt><dd className="font-semibold">{activeSample.distKm} km</dd></div>
              <div><dt className="text-slate-400">Vitesse</dt><dd className="font-semibold">{activeSample.speedKmh} km/h</dd></div>
              <div><dt className="text-slate-400">Fréquence cardiaque</dt><dd className="font-semibold">{activeSample.hr ? `${activeSample.hr} battements/min` : 'indisponible'}</dd></div>
            </dl>
          )}

          {totalDurationMs > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
                  >
                    {playing ? <><Pause className="w-3.5 h-3.5" /> Pause</> : <><Play className="w-3.5 h-3.5" /> Rejouer</>}
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); setElapsedMs(0); }} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300" aria-label="Revenir au départ">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => { setPlaying(false); setCameraMode('overview'); }} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300" aria-label="Voir toute la sortie">
                    <Locate className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1 text-xs" role="group" aria-label="Vitesse du replay">
                  {[10, 50, 200].map((mult) => (
                    <button type="button" key={mult} onClick={() => setSpeedMultiplier(mult)} className={chip(speedMultiplier === mult)}>×{mult}</button>
                  ))}
                </div>
                <div className="text-xs font-mono text-slate-300">{formatElapsed(elapsedMs)} / {formatElapsed(totalDurationMs)}</div>
              </div>

              <input type="range" aria-label="Position dans la sortie" min={0} max={totalDurationMs} step={250} value={elapsedMs} onChange={(e) => setElapsedMs(Number(e.target.value))} className="w-full accent-emerald-500" />

              {elevationChart && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Profil d’altitude (touchez le graphique pour déplacer le curseur)</span>
                    <span>de {elevationChart.minE} à {elevationChart.maxE} m</span>
                  </div>
                  {elevationChart.metricMissing && <p className="text-[11px] text-slate-500">Fréquence cardiaque indisponible pour cette trace.</p>}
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
        <TrackInsightsPanel samples={samples} activity={primaryTrack} onSeek={(i) => { setPlaying(false); setElapsedMs(samples[i].tMs); }} />
      )}
      <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
        <summary className="cursor-pointer text-sm font-semibold">Options de la carte</summary>

        <div className="space-y-2">
          <p className="text-slate-300 font-medium">Couleur de la trace</p>
          <div className="flex flex-wrap gap-2">
            {availableMetrics.map((id) => METRICS.find((m) => m.id === id)!).map((m) => (
              <button type="button" key={m.id} onClick={() => setColorMetric(m.id)} className={chip(colorMetric === m.id)}>{m.label}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-slate-300 font-medium"><input type="checkbox" checked={showMarks} onChange={(e) => setShowMarks(e.target.checked)} /> Repères sur la carte (km, montées, point culminant)</label>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-slate-400">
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
                <option key={a.id} value={a.id}>{a.title} ({a.distanceKm} km, +{a.elevationGainM} m)</option>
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
              <p className="text-slate-400">Le point est posé à la position du curseur de la sortie.</p>
              <div className="flex flex-wrap items-center gap-2">
                <select value={poiType} onChange={(e) => setPoiType(e.target.value as PoiType)} aria-label="Type de point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2">
                  {(Object.keys(POI_LABEL) as PoiType[]).map((t) => <option key={t} value={t}>{POI_LABEL[t]}</option>)}
                </select>
                <input value={poiName} onChange={(e) => setPoiName(e.target.value)} placeholder="Nom" aria-label="Nom du point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2" />
                <input value={poiNote} onChange={(e) => setPoiNote(e.target.value)} placeholder="Note (facultatif)" aria-label="Note du point" className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2" />
                <button type="button" disabled={!activeSample || !poiName.trim()} onClick={handleAddPoi} className="px-3 py-2 rounded-lg bg-sky-500/20 text-sky-300 disabled:opacity-40">Ajouter ce point</button>
              </div>
              {pois.length > 0 && (
                <ul className="space-y-0.5 text-slate-400">
                  {pois.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span>{POI_LABEL[p.type]} · {p.name} · {p.date}</span>
                      {onRemovePoi && <button type="button" onClick={() => onRemovePoi(p.id)} className="text-slate-500 hover:text-rose-400">Supprimer</button>}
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
          <div className="grid grid-cols-4 gap-2 text-slate-400 border-b border-slate-800 pb-1">
            <span />
            <span className="text-emerald-400">Sortie affichée</span>
            <span className="text-sky-400">Comparée</span>
            <span>Écart</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Distance</span>
            <span>{primaryTrack.distanceKm} km</span>
            <span>{compareTrack.distanceKm} km</span>
            <span>{(primaryTrack.distanceKm - compareTrack.distanceKm).toFixed(2)} km</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Dénivelé positif</span>
            <span>+{primaryTrack.elevationGainM} m</span>
            <span>+{compareTrack.elevationGainM} m</span>
            <span>{primaryTrack.elevationGainM - compareTrack.elevationGainM} m</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <span>Vitesse moyenne</span>
            <span>{primaryTrack.avgSpeedKmh} km/h</span>
            <span>{compareTrack.avgSpeedKmh} km/h</span>
            <span>{(primaryTrack.avgSpeedKmh - compareTrack.avgSpeedKmh).toFixed(1)} km/h</span>
          </div>
          {ghost?.ok ? (
            <p className="pt-1 border-t border-slate-800 text-slate-200" role="status">
              Fantôme (point bleu) : {compareTrack.title}, {compareTrack.date.slice(0, 10)}. Écart à cet instant :{' '}
              <strong className="text-emerald-300">{formatGap(gapMs(samples, ghost.samples, elapsedMs) ?? 0)}</strong> (à distance parcourue égale, en proportion).
            </p>
          ) : (
            ghost && 'reason' in ghost && <p className="pt-1 border-t border-slate-800 text-slate-400">{ghost.reason}</p>
          )}
        </div>
      )}
    </div>
  );
};
