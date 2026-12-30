import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import maplibregl from 'maplibre-gl';
import { ArrowUp, Compass, Copy, Crosshair, Lock, LocateFixed, Download, Layers, MessageSquare, Navigation, OctagonAlert, Route as RouteIcon, Share2, Trash2, X, MapPinned, CloudOff, ArrowUpDown, Undo2 } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import { BASE_LABEL, inFrance, isBaseError, loadBaseChoice, mapOptionsOf, rasterOf, resolveBase, saveBaseChoice, styleOf, type BaseChoice, type BaseLayerId } from '../lib/basemaps';
import { GUIDE_ACCEPT, GUIDE_MAX, addGuide, backToStart, buildGuide, guideFromActivity, reverseGuide, type GuideRoute } from '../lib/guide';
import { OVERLAYS, loadOverlays, overlayAvailable, saveOverlays, type OverlayPrefs } from '../lib/mapOverlays';
import { bearingDeg, distM, towards, etaOf, nextPoi, remainingElevation, typicalSpeedKmh } from '../lib/guideNav';
import { PLAN_SPORTS, estimateDurationSec, fetchElevations, resample, typicalPlanSpeed, type LonLat } from '../lib/routePlanner';
import { useGuideNavigation, type NavFix } from '../lib/useGuideNavigation';
import { keepScreenOn } from '../lib/keepAwake';
import { canShareNative, positionMessage, smsHref } from '../lib/sharePosition';
import { MAX_TILES, bboxOf, downloadTiles, forgetZone, loadZones, planRect, planTiles, reconcileZones, rememberZone, storageFreeBytes, zoneContent, zoneCoverage, type Zone, type ZoneCheck } from '../lib/offlineTiles';
import { ensureTileProtocol, tileSrc } from '../lib/mapProtocol';
import { ShareCardButton } from './share/ShareCardButton';
import { shareFromGuide } from '../lib/shareCard';
import { POI_LABEL, type PoiType, type PointOfInterest } from '../lib/mapLayers';
import { recordingBridge } from '../lib/recordingBridge';
import type { SportId } from '../types/altyo';
import { useBack, useModal } from '../lib/backStack';
import { RoutePlannerPanel } from './RoutePlannerPanel';
import { useRoutePlan } from '../hooks/useRoutePlan';
import { nodePinClass } from '../lib/pathSnap';
import { ElevationProfile } from './ElevationProfile';
import { SlopeAhead } from './SlopeAhead';
import { useBlock } from '../lib/theme';
import { SunModeButton } from './SunModeButton';
import { MapLayersSheet, SlopeLegend } from './MapLayersSheet';
import { UsefulPoints } from './UsefulPoints';
import { MapStatusBar } from './MapStatusBar';
import { TouchLockOverlay } from './TouchLockOverlay';
import { OfflineMapsPanel, ZoneBadge } from './OfflineMapsPanel';
import { baseSavedAt, coverageAt, statusChips, useOnline, type GpsState } from '../lib/mapStatus';
import { SLOT_LABEL, cycleSlot, loadSlots, saveSlots, slotValue, type Slots } from '../lib/navSlots';
import { climbText, gradeAtKm, nextClimb, slopeAhead, windowProfile, windowStartKm } from '../lib/nextClimb';
import { activityTitle, fullDate, kmText } from '../lib/journal';
import { initialView, locateOnce } from '../lib/lastPosition';
import { formatClock, formatDuration, formatNumber, formatTime } from '../lib/format';
import { chip } from '../lib/chip';
import { poiMarker } from '../lib/poiMarker';
import { poisFromGpx } from '../lib/poiImport';
import { toIso } from '../domain/planCalendar';
import { pluriel } from '../lib/pluriel';
import { errorText } from '../lib/errorText';
import { MAX_ACCURACY_M, SIGNAL_TEXT } from '../lib/gpsRecorder';
const GUIDE_COLOR = '#f472b6';
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const lineFeature = (c: [number, number][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });
const boundsOf = (c: [number, number][]): [[number, number], [number, number]] => {
  const lons = c.map((p) => p[0]), lats = c.map((p) => p[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};
const mapBtn = 'min-h-[48px] min-w-[48px] rounded-full bg-[var(--bg-map-btn)] border border-white/20 text-white px-3 text-xs font-semibold flex items-center justify-center gap-1.5';
const NAV_OVERLAYS = OVERLAYS.filter((o) => o.url); // l'ombrage demande le relief 3D : il reste dans le Replay
const IGN_BASES: BaseLayerId[] = ['ign', 'ortho', 'etatmajor', 'ortho1950'];
const AWAKE_KEY = 'altyo.nav.awake';

const src = tileSrc;

interface Props {
  activities: ActivityRecord[];
  guides: GuideRoute[];
  pois?: PointOfInterest[];
  onChangeGuides: (g: GuideRoute[]) => void;
  /** « Marquer ici » en marche : ajoute un point d'intérêt à la position courante. */
  onAddPoi?: (p: PointOfInterest) => void;
  /** Points d'un GPX importé : les ajoute et renvoie le bilan à afficher. */
  onImportPois?: (found: PointOfInterest[]) => string;
  /** Points de l'utilisateur seuls (sans ceux des courses), et leur remplacement : eau, refuges et abris du parcours. */
  ownPois?: PointOfInterest[];
  onPois?: (next: PointOfInterest[]) => void;
  /** Choix de la vue, posé sous la carte. */
  views?: React.ReactNode;
  /** Parcours à ouvrir directement (depuis la recherche globale) */
  initialGuideId?: string;
}

/** Profil du parcours : celui du fichier, sinon relevé sur le fond de carte (réseau requis) ; null tant qu'il n'est pas connu. */
function useProfile(guide: GuideRoute | null) {
  const [fetched, setFetched] = useState<{ guide: GuideRoute; profile: { km: number; ele: number }[] | null } | null>(null);
  useEffect(() => {
    if (!guide || guide.profile?.length) return;
    let off = false;
    const pts = resample(guide.line, Math.max(60, Math.round((guide.distanceKm * 1000) / 120)));
    fetchElevations(pts).then((e) => {
      if (off) return;
      if (e.some((v) => v === null)) return setFetched({ guide, profile: null });
      let km = 0;
      const profile = pts.map((p, i) => { if (i) km += Math.hypot((p[0] - pts[i - 1][0]) * 78700, (p[1] - pts[i - 1][1]) * 111195) / 1000; return { km: Math.round(km * 100) / 100, ele: e[i] as number }; });
      setFetched({ guide, profile });
    });
    return () => { off = true; };
  }, [guide]);
  if (!guide) return null;
  return guide.profile?.length ? guide.profile : fetched?.guide === guide ? fetched.profile : null; // le parcours, pas son identifiant : inversé, il garde le même
}

/** Navigation : choisir un parcours (importé, tracé ici ou refait d'une sortie), voir sa fiche, puis se faire guider en plein écran. */
const REC_KEY = 'altyo.nav.record';
const MARK_TYPES: PoiType[] = ['danger', 'eau', 'refuge', 'col', 'sommet', 'ravitaillement', 'autre'];

export function NavigationView({ activities, guides, pois = [], onChangeGuides, onAddPoi, onImportPois, ownPois = [], onPois, initialGuideId, views }: Props) {
  const [asked, setAsked] = useState(() => recordingBridge.takeGuide()); // « Démarrer avec le guidage » depuis l'accueil, le temps de la navigation
  const [guideId, setGuideId] = useState(initialGuideId ?? guides.find((g) => g.id === asked?.guide.id)?.id ?? guides[0]?.id ?? '');
  const [back, setBack] = useState<{ guide: GuideRoute; canResume: boolean } | null>(null); // retour au départ, le temps de la navigation
  const guide = back?.guide ?? asked?.guide ?? guides.find((g) => g.id === guideId) ?? null;
  const [baseChoice, setBaseChoice] = useState<BaseChoice>(loadBaseChoice);
  const [overlays, setOverlays] = useState<OverlayPrefs>(loadOverlays);
  const [layersOpen, setLayersOpen] = useState(false);
  const [following, setFollowing] = useState(false);
  const [follow, setFollow] = useState(true);       // la carte suit ma position
  const [headUp, setHeadUp] = useState(false);       // cap en haut (sinon nord en haut)
  const [mapBearing, setMapBearing] = useState(0);
  const [awake, setAwake] = useState(() => { try { return localStorage.getItem(AWAKE_KEY) !== '0'; } catch { return true; } });
  const [planning, setPlanning] = useState(false);
  const plan = useRoutePlan();
  const [msg, setMsg] = useState('');
  const [tileError, setTileError] = useState('');
  const [ready, setReady] = useState(false);
  const [shareText, setShareText] = useState('');
  const [sportId, setSportId] = useState('trail');
  const [zones, setZones] = useState<Zone[]>(loadZones);
  const [checks, setChecks] = useState<Record<string, ZoneCheck>>({});
  const [slots, setSlots] = useState<Slots>(loadSlots);
  const [locked, setLocked] = useState(false);
  const rec = useSyncExternalStore(recordingBridge.subscribe, recordingBridge.getState);
  const [recordOn, setRecordOn] = useState(() => { try { return localStorage.getItem(REC_KEY) !== '0'; } catch { return true; } }); // « Naviguer + enregistrer » : coché par défaut
  useEffect(() => { try { localStorage.setItem(REC_KEY, recordOn ? '1' : '0'); } catch { /* non conservé */ } }, [recordOn]);
  const [confirmStop, setConfirmStop] = useState(false);
  const [markOpen, setMarkOpen] = useState(false);
  const [center, setCenter] = useState<{ lon: number; lat: number } | null>(null);
  const [view, setView] = useState<{ bbox: [number, number, number, number]; zoom: number } | null>(null);
  const online = useOnline();
  const speed2 = useRef<{ along: number; t: number; v: number | null }>({ along: 0, t: 0, v: null }); // vitesse le long du parcours, lissée
  const refreshZones = () => reconcileZones().then((r) => { setZones(r.zones); setChecks(r.checks); });
  useEffect(() => { refreshZones(); }, []); // le cache fait foi : une zone vidée par le système est signalée dès l'ouverture
  useEffect(() => { saveBaseChoice(baseChoice); }, [baseChoice]);
  const [dl, setDl] = useState<{ done: number; total: number } | null>(null);
  const [dlMsg, setDlMsg] = useState('');
  const dlAbort = useRef<AbortController | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const viewRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const planningRef = useRef(false);
  planningRef.current = planning;
  const posRef = useRef<maplibregl.Marker | null>(null);
  const lastFix = useRef<NavFix | null>(null);
  const walked = useRef<{ lat: number; lon: number; ele: number | null }[]>([]); // chemin fait depuis le début du guidage
  const followRef = useRef(follow);
  followRef.current = follow;
  const headUpRef = useRef(headUp);
  headUpRef.current = headUp;
  const fitRef = useRef('');
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
  const announced = useRef(new Set<string>());

  const gpsActivities = useMemo(() => activities.filter((a) => a.points.length >= 2), [activities]);
  const view0 = initialView({ guideStart: guide ? guide.line[0] : null, activityStart: gpsActivities[0] ? { lat: gpsActivities[0].points[0].lat, lon: gpsActivities[0].points[0].lon } : null });
  const where = { lat: view0.lat, lon: view0.lon };
  const base = resolveBase(baseChoice, where.lat, where.lon);
  const france = inFrance(where.lat, where.lon);
  const speed = typicalSpeedKmh(activities, gpsActivities[0]?.sport ?? 'trail');
  const profile = useProfile(guide);
  useEffect(() => { const s = gpsActivities[0]?.sport; if (s && PLAN_SPORTS.some((p) => p.id === s)) setSportId(s); }, [gpsActivities]);

  // ---------- Navigation en direct ----------
  const onFix = (f: NavFix) => {
    lastFix.current = f;
    if (f.time && recordingBridge.getState().external) recordingBridge.send({ type: 'fix', fix: { lat: f.lat, lon: f.lon, alt: f.alt ?? null, accuracy: f.accuracy ?? 999, time: f.time } });
    if (f.time && (f.accuracy ?? Infinity) <= MAX_ACCURACY_M) walked.current.push({ lat: f.lat, lon: f.lon, ele: f.alt ?? null });
    const map = mapRef.current;
    if (!map) return;
    if (!posRef.current) {
      const el = document.createElement('div');
      el.className = 'w-5 h-5 rounded-full bg-blue-500 border-2 border-white shadow-[0_0_0_7px_rgba(59,130,246,0.3)]';
      el.setAttribute('aria-label', 'Ma position');
      posRef.current = new maplibregl.Marker({ element: el }).setLngLat([f.lon, f.lat]).addTo(map);
    } else posRef.current.setLngLat([f.lon, f.lat]);
    if (followRef.current) map.easeTo({ center: [f.lon, f.lat], ...(headUpRef.current && f.heading !== null ? { bearing: f.heading } : {}), duration: 500 });
  };
  const { fix, error: navError, idx } = useGuideNavigation(following ? guide : null, { title: 'ALTYO te guide', message: 'Arrête la navigation dans l’appli pour couper le GPS.' }, onFix);

  const [locating, setLocating] = useState(false);
  const [locAcc, setLocAcc] = useState<number | null | undefined>(undefined); // précision de la dernière localisation « Moi » (effacée après 20 s)
  const locateMe = async () => {
    const map = mapRef.current;
    if (!map || locating) return;
    setLocating(true); setMsg('');
    try {
      const p = await locateOnce();
      onFix({ lat: p.lat, lon: p.lon, accuracy: p.accuracy, heading: null } as NavFix);
      setLocAcc(p.accuracy); window.setTimeout(() => setLocAcc(undefined), 20000);
      map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
    } catch (e: any) { setMsg(errorText(e)); }
    finally { setLocating(false); }
  };

  const stopFollowing = () => {
    recordingBridge.send({ type: 'nav-ended' });
    setConfirmStop(false); setMarkOpen(false);
    setBack(null); setAsked(null); setFollowing(false); setLocked(false); setShareText(''); setFollow(true); setHeadUp(false); lastFix.current = null;
    posRef.current?.remove(); posRef.current = null;
    mapRef.current?.easeTo({ bearing: 0, duration: 300 });
  };
  useEffect(() => { if (!guide && following) stopFollowing(); }, [guide, following]);
  // Arrêter le guidage alors qu'on enregistre : l'utilisateur choisit (terminer la sortie ou continuer à l'enregistrer)
  const askStop = () => { if (rec.active) setConfirmStop(true); else stopFollowing(); };
  // Bouton Retour : jamais d'arrêt sans confirmation, l'appui peut être involontaire
  const box = useModal(following);
  useBack(following, () => { if (rec.active) setConfirmStop(true); else if (window.confirm('Arrêter la navigation ?')) stopFollowing(); });
  useBack(confirmStop, () => setConfirmStop(false));
  useBack(markOpen, () => setMarkOpen(false));
  useBack(following && !!shareText, () => setShareText(''));
  const startNav = (sport?: SportId) => {
    if ((recordOn || sport) && !rec.active && guide) recordingBridge.send({ type: 'start', title: guide.name, sport: sport ?? (sportId as SportId) });
    walked.current = [];
    setFollowing(true); setFollow(true); setLayersOpen(false); setPlanning(false);
  };
  /** Chemin fait : celui de l'enregistrement s'il y en a un (il a pu commencer avant le guidage). */
  const wayDone = () => (rec.active && recordingBridge.getTrack().length >= 2 ? recordingBridge.getTrack() : walked.current);
  const goBack = (canResume: boolean) => {
    try { setBack({ guide: backToStart(wayDone()), canResume }); setFollowing(true); setFollow(true); setLayersOpen(false); }
    catch { setMsg('Pas encore assez de chemin parcouru pour revenir au départ.'); window.setTimeout(() => setMsg(''), 4000); }
  };
  useEffect(() => { if (asked) startNav(asked.sport); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (recordingBridge.takeBack()) goBack(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const markHere = (type: PoiType) => {
    const f = lastFix.current;
    if (!f || !onAddPoi) return;
    const t = new Date();
    onAddPoi({ id: `poi_${t.getTime()}`, name: `${POI_LABEL[type]} ${formatTime(t)}`, type, lat: f.lat, lon: f.lon, source: 'Saisie ALTYO (en marche)', date: toIso(t) });
    navigator.vibrate?.(80); setMarkOpen(false); setMsg(`${POI_LABEL[type]} marqué ici.`);
    window.setTimeout(() => setMsg(''), 4000);
  };

  // Écran allumé pendant la navigation (réglage mémorisé : le décocher économise la batterie)
  useEffect(() => {
    if (!following || !awake) return;
    keepScreenOn(true);
    return () => { keepScreenOn(false); };
  }, [following, awake]);
  useEffect(() => { try { localStorage.setItem(AWAKE_KEY, awake ? '1' : '0'); } catch { /* non conservé */ } }, [awake]);

  // Cap en haut / nord en haut
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!headUp) map.easeTo({ bearing: 0, duration: 300 });
    else if (lastFix.current?.heading != null) map.easeTo({ bearing: lastFix.current.heading, duration: 300 });
  }, [headUp, ready]);

  // Plein écran : la carte garde le même élément, seule sa taille change
  useEffect(() => { const id = requestAnimationFrame(() => mapRef.current?.resize()); return () => cancelAnimationFrame(id); }, [following, ready]);

  const nearPoi = useMemo(() => (fix && idx ? nextPoi(pois, idx, fix.lat, fix.lon, fix.alongM) : null), [fix, idx, pois]);
  useEffect(() => {
    if (!nearPoi || announced.current.has(nearPoi.poi.id)) return;
    announced.current.add(nearPoi.poi.id);
    navigator.vibrate?.(150);
  }, [nearPoi]);
  useEffect(() => { if (!following) announced.current.clear(); }, [following, guideId]);

  // ---------- Carte ----------
  useEffect(() => {
    if (!containerRef.current) return;
    const raster = rasterOf(base);
    ensureTileProtocol();
    setReady(false);
    setTileError('');
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: raster
        ? { version: 8, sources: { baseRaster: { type: 'raster', tiles: [src(raster.url)], tileSize: 256, attribution: raster.attribution, ...(raster.maxzoom ? { maxzoom: raster.maxzoom } : {}) } }, layers: [{ id: 'base-layer', type: 'raster', source: 'baseRaster' }] }
        : styleOf(base),
      ...mapOptionsOf(base),
      center: viewRef.current?.center ?? [where.lon, where.lat],
      zoom: viewRef.current?.zoom ?? view0.zoom
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false, showCompass: false }), 'bottom-right');
    map.on('error', (e: any) => { if (!isBaseError(base, e?.sourceId)) return; if (baseSavedAt(BASE_LABEL[base], map.getCenter())) setTileError(''); else setTileError(`Fond « ${BASE_LABEL[base]} » indisponible (réseau ou serveur). Essaie un autre fond${rasterOf(base) ? ' ou enregistre la zone pour le hors ligne' : ''}.`); });
    map.on('click', (e) => { if (planningRef.current) plan.add([e.lngLat.lng, e.lngLat.lat]); });
    map.on('dragstart', (e: any) => { if (e?.originalEvent) setFollow(false); }); // je déplace la carte : elle cesse de me suivre
    map.on('rotate', () => setMapBearing(map.getBearing()));
    map.on('moveend', () => { const c = map.getCenter(), b = map.getBounds(); setCenter({ lon: c.lng, lat: c.lat }); setView({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: map.getZoom() }); });
    map.on('load', () => {
      for (const o of NAV_OVERLAYS) {
        if (!overlayAvailable(o, base, france)) continue;
        map.addSource(`ov-${o.id}`, { type: 'raster', tiles: [src(o.url!)], tileSize: 256, attribution: o.attribution, maxzoom: 17 });
        map.addLayer({ id: `ov-${o.id}`, type: 'raster', source: `ov-${o.id}`, layout: { visibility: overlaysRef.current.on[o.id] ? 'visible' : 'none' }, paint: { 'raster-opacity': overlaysRef.current.opacity } });
      }
      for (const [id, color, dash] of [['guide', GUIDE_COLOR, [2, 1.5]], ['plan', '#22c55e', undefined]] as const) {
        map.addSource(`${id}-route`, { type: 'geojson', data: EMPTY });
        map.addLayer({ id: `${id}-casing`, type: 'line', source: `${id}-route`, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.85 } });
        map.addLayer({ id: `${id}-line`, type: 'line', source: `${id}-route`, paint: { 'line-color': color, 'line-width': 4, ...(dash ? { 'line-dasharray': dash as unknown as number[] } : {}) } });
      }
      setReady(true);
    });
    return () => {
      viewRef.current = { center: map.getCenter().toArray() as [number, number], zoom: map.getZoom() };
      posRef.current?.remove();
      posRef.current = null;
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource('guide-route') as maplibregl.GeoJSONSource).setData(guide && guide.line.length >= 2 ? lineFeature(guide.line) : EMPTY);
    (map.getSource('plan-route') as maplibregl.GeoJSONSource).setData(plan.line.length >= 2 ? lineFeature(plan.line) : EMPTY);
    // en marche, la carte reste sur ma position quand le parcours change
    if (guide && !(following && fitRef.current) && fitRef.current !== guide.id) { fitRef.current = guide.id; map.fitBounds(boundsOf(guide.line), { padding: 40, duration: 500 }); }
  }, [guide, plan.line, ready]);

  useEffect(() => {
    saveOverlays(overlays);
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const o of NAV_OVERLAYS) {
      if (!map.getLayer(`ov-${o.id}`)) continue;
      map.setLayoutProperty(`ov-${o.id}`, 'visibility', overlays.on[o.id] ? 'visible' : 'none');
      map.setPaintProperty(`ov-${o.id}`, 'raster-opacity', overlays.opacity);
    }
  }, [overlays, ready]);

  // Départ / arrivée, points du tracé en cours et points d'intérêt (marqueurs HTML)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const ms: maplibregl.Marker[] = [];
    const pin = (cls: string, text: string, lon: number, lat: number, title?: string) => {
      const el = document.createElement('div');
      el.className = `w-5 h-5 rounded-full border-2 border-white text-xs font-bold flex items-center justify-center pointer-events-none ${cls}`;
      el.textContent = text;
      if (title) el.title = title;
      ms.push(new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map));
    };
    if (guide && !planning) {
      pin('bg-emerald-500 text-white', 'D', guide.line[0][0], guide.line[0][1]);
      const e = guide.line[guide.line.length - 1];
      pin('bg-rose-500 text-white', 'A', e[0], e[1]);
    }
    if (!planning) {
      for (const p of pois) ms.push(poiMarker(p).addTo(map));
    }
    plan.nodes.forEach((n, i) => pin(nodePinClass(n), i === 0 ? 'D' : String(i), n.pt[0], n.pt[1]));
    return () => ms.forEach((m) => m.remove());
  }, [guide, plan.nodes, planning, pois, ready]);

  // ---------- Parcours : import, refaire une sortie, supprimer ----------
  const add = (g: GuideRoute) => {
    const r = addGuide(guides, g);
    if (r.error) { setMsg(r.error); return false; }
    onChangeGuides(r.list);
    setGuideId(g.id);
    setMsg(`« ${g.name} » ajouté : ${formatNumber(g.distanceKm)} km${g.gainM != null ? `, dénivelé positif ${formatNumber(g.gainM, 0)} m` : ', altitudes absentes du fichier'}.`);
    return true;
  };
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    let points = '';
    try {
      const text = await file.text();
      const found = poisFromGpx(text, file.name);
      if (found.length && onImportPois) points = onImportPois(found);
      if (points && !/<(trkpt|rtept)\b/.test(text)) { // des points, sans tracé à suivre : on les montre
        mapRef.current?.fitBounds(boundsOf(found.map((p) => [p.lon, p.lat])), { padding: 60, maxZoom: 14, duration: 500 });
        return setMsg(points);
      }
      add(buildGuide(text));
    } catch (e: any) { setMsg(errorText(e)); }
    if (points) setMsg((m) => `${m} ${points}`);
  };
  const remove = (id: string) => {
    const maps = loadZones().filter((z) => z.guideId === id).length;
    if (!window.confirm(`Supprimer le parcours « ${guides.find((g) => g.id === id)?.name} »${maps ? ` et ${pluriel(`${maps} carte(s) hors ligne`)}` : ''} ?`)) return;
    if (guideId === id) { setGuideId(''); stopFollowing(); }
    loadZones().filter((z) => z.guideId === id).forEach((z) => forgetZone(z.id).then(() => setZones(loadZones())));
    onChangeGuides(guides.filter((g) => g.id !== id));
  };

  // ---------- Hors ligne ----------
  const zoneLayers = useMemo(() => {
    const raster = rasterOf(base);
    if (!raster || !IGN_BASES.includes(base as BaseLayerId)) return null;
    const ov = NAV_OVERLAYS.filter((o) => overlays.on[o.id] && overlayAvailable(o, base, france));
    return { key: [base, ...ov.map((o) => o.id)].join('+'), templates: [raster.url, ...ov.map((o) => o.url!)], zmax: Math.min(16, raster.maxzoom ?? 16), label: [BASE_LABEL[base], ...ov.map((o) => o.label)].join(' + ') };
  }, [base, overlays, france]);
  const myZones = zones.filter((z) => z.guideId === guideId);
  const partialHere = zoneLayers && guide ? myZones.find((z) => z.id === `${guide.id}:${zoneLayers.key}` && zoneCoverage(z) < 1) : undefined;
  const routePlan = useMemo(() => (zoneLayers && guide ? planTiles(guide.line as LonLat[], 11, zoneLayers.zmax, Math.floor(MAX_TILES / zoneLayers.templates.length)) : null), [zoneLayers, guide]);
  const content = useMemo(() => (routePlan && zoneLayers ? zoneContent(routePlan.tiles, zoneLayers.templates) : null), [routePlan, zoneLayers]);
  const estMo = content?.estMo ?? 0;
  // Cartes enregistrées avant l'élargissement du couloir ou sans relief : elles redeviennent « Partielle », avec « Compléter »
  useEffect(() => {
    const planned = content?.urls.length ?? 0;
    const old = guide && zones.find((z) => z.id === `${guide.id}:${zoneLayers?.key}` && (z.planned ?? z.tiles) < planned);
    if (old) { rememberZone({ ...old, planned }); setZones(loadZones()); }
  }, [content, zoneLayers, guide, zones]);
  const FREE_ZMIN = 11, FREE_ZUSEFUL = 14; // zone libre : en dessous du zoom 14 la carte n'aide pas à marcher
  const freePlan = useMemo(() => (zoneLayers && view ? planRect(view.bbox, FREE_ZMIN, zoneLayers.zmax, Math.floor(MAX_TILES / zoneLayers.templates.length)) : null), [zoneLayers, view]);
  const freeOk = !!freePlan && !freePlan.tooBig && freePlan.zmax >= FREE_ZUSEFUL;
  const freeMo = useMemo(() => (freePlan && zoneLayers ? zoneContent(freePlan.tiles, zoneLayers.templates).estMo : 0), [freePlan, zoneLayers]);
  /** Télécharge un plan de tuiles pour une zone (parcours ou rectangle libre) : pause qui garde l'acquis, espace vérifié avant. */
  const runDownload = async (z: { id: string; guideId: string; guideName: string; bbox: [number, number, number, number]; plan: { tiles: { z: number; x: number; y: number }[]; zmax: number }; estMo: number }) => {
    if (!zoneLayers || dl) return;
    setDlMsg('');
    const free = await storageFreeBytes();
    if (free !== null && free < z.estMo * 1.1 * 1048576) { setDlMsg(`Espace insuffisant : il faut environ ${Math.max(1, z.estMo)} Mo et il en reste ${Math.round(free / 1048576)}. Libère de la place (ou supprime une carte plus bas).`); return; }
    const { urls } = zoneContent(z.plan.tiles, zoneLayers.templates);
    const { id } = z;
    const ctl = new AbortController();
    dlAbort.current = ctl;
    setDl({ done: 0, total: urls.length });
    const keep = (r: { ok: number; bytes: number }) => rememberZone({ id, guideId: z.guideId, guideName: z.guideName, layer: zoneLayers.label, tiles: r.ok, bytes: r.bytes, zmax: z.plan.zmax, date: toIso(), planned: urls.length, bbox: z.bbox });
    try {
      const r = await downloadTiles(id, urls, (done, total) => setDl({ done, total }), ctl.signal);
      if (r.cancelled && r.ok === 0) { await forgetZone(id); setDlMsg('Téléchargement annulé : rien n’a été enregistré.'); }
      else if (r.cancelled) {
        keep(r);
        setDlMsg(`En pause : ${r.ok} tuiles sur ${urls.length} gardées. Touche « Compléter » pour reprendre où tu t’es arrêté.`);
      }
      else if (r.ok === 0) { await forgetZone(id); setDlMsg('Aucune tuile reçue : vérifie le réseau et réessaie.'); }
      else {
        keep(r);
        setDlMsg(`${r.ok} tuiles enregistrées${r.failed ? `, ${r.failed} manquantes : touche « Compléter » pour ne télécharger que celles-ci` : ''}${z.plan.zmax < zoneLayers.zmax ? `. Zone limitée au zoom ${z.plan.zmax} pour rester sous ${MAX_TILES} tuiles.` : '.'}`);
      }
    } catch { setDlMsg('Enregistrement impossible (stockage plein ou refusé).'); }
    finally { setDl(null); dlAbort.current = null; refreshZones(); }
  };
  const saveZone = () => {
    if (!guide || !zoneLayers || !routePlan) return;
    return runDownload({ id: `${guide.id}:${zoneLayers.key}`, guideId: guide.id, guideName: guide.name, bbox: bboxOf(guide.line as LonLat[]), plan: routePlan, estMo });
  };
  const saveFreeZone = () => {
    if (!freePlan || !view || !freeOk || !zoneLayers) return;
    const c = center ?? { lon: (view.bbox[0] + view.bbox[2]) / 2, lat: (view.bbox[1] + view.bbox[3]) / 2 };
    return runDownload({ id: `free:${Date.now()}:${zoneLayers.key}`, guideId: 'free', guideName: `Zone libre · ${formatNumber(c.lat, 2, 2)} N, ${formatNumber(c.lon, 2, 2)} E`, bbox: view.bbox, plan: freePlan, estMo: freeMo });
  };

  // ---------- Fiche du parcours ----------
  const sport = PLAN_SPORTS.find((s) => s.id === sportId)!;
  const rem0 = remainingElevation(profile, 0);
  const lossM = guide?.lossM ?? rem0?.lossM ?? null;
  const gainM = guide?.gainM ?? rem0?.gainM ?? null;
  const dur = guide ? estimateDurationSec({ distanceKm: guide.distanceKm, gainM, lossM }, sport, typicalPlanSpeed(activities, sport)) : null;
  const shareSource = guide ? shareFromGuide(guide, profile, activities, dur) : null;

  // ---------- Affichage en navigation ----------
  const eta = fix ? etaOf(fix.remainingM, speed) : undefined;
  const rem = fix && profile ? remainingElevation(profile, fix.alongM / 1000) : null;
  const toRoute = fix && fix.off ? bearingDeg(fix.lat, fix.lon, fix.nearLat, fix.nearLon) : 0;
  const start = wayDone()[0], farFromStart = !!fix && !!start && distM(fix.lat, fix.lon, start.lat, start.lon) > 50;
  const openShare = () => fix && setShareText(positionMessage({ lat: fix.lat, lon: fix.lon, accuracyM: fix.accuracy, routeName: guide?.name, remainingKm: fix.remainingM / 1000 }));

  useEffect(() => {
    // vitesse le long du parcours : moyenne glissante entre deux positions espacées d'au moins 1,5 s
    if (!fix) { speed2.current = { along: 0, t: 0, v: null }; return; }
    const now = Date.now(), s = speed2.current;
    if (!s.t) { s.along = fix.alongM; s.t = now; return; }
    if (now - s.t < 1500) return;
    const inst = ((fix.alongM - s.along) / ((now - s.t) / 1000)) * 3.6;
    if (inst >= 0 && inst < 60) s.v = s.v === null ? inst : s.v * 0.7 + inst * 0.3;
    s.along = fix.alongM; s.t = now;
  }, [fix]);
  const alongKm = fix ? fix.alongM / 1000 : 0;
  const climb = useMemo(() => (following && profile ? nextClimb(profile, alongKm) : null), [following, profile, Math.round(alongKm * 20)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ahead = useMemo(() => (following && profile && fix ? { p: windowProfile(profile, alongKm - 0.3, 5), cursor: alongKm - windowStartKm(profile, alongKm - 0.3, 5) } : null), [following, !!fix, profile, Math.round(alongKm * 20)]); // eslint-disable-line react-hooks/exhaustive-deps
  const showSlope = useBlock('guidage') === 'pente' && !!profile?.some((p) => p.ele !== 0);
  const slopes = useMemo(() => (following && fix && showSlope ? slopeAhead(profile, alongKm) : []), [following, !!fix, showSlope, profile, Math.round(alongKm * 20)]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = fix ? { lon: fix.lon, lat: fix.lat } : center ?? where;
  const gpsState: GpsState = following ? (navError ? 'error' : fix ? { accuracyM: fix.accuracy } : 'searching') : locAcc !== undefined ? { accuracyM: locAcc } : 'off';
  const chips = statusChips({ online, gps: gpsState, coverage: coverageAt(zones, here.lon, here.lat) });
  const activeOverlays = NAV_OVERLAYS.filter((o) => overlays.on[o.id] && overlayAvailable(o, base, france)).length;
  const slotCtx = fix ? { fix, profile, remGainM: rem ? rem.gainM : null, eta, speedKmh: speed2.current.v, now: new Date() } : null;
  const changeSlot = (i: 0 | 1 | 2) => setSlots((s) => { const nx = cycleSlot(s, i); saveSlots(nx); return nx; });

  return (
    <div className="space-y-3">
      <div ref={box} className={following ? 'fixed inset-0 z-[100] bg-slate-950' : 'relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900'}>
        <div ref={containerRef} className={following ? 'absolute inset-0' : 'w-full h-[62vh] min-h-[340px]'} role="application" aria-label="Carte de navigation" />
        {overlays.on.pentes && NAV_OVERLAYS.some((o) => o.id === 'pentes' && overlayAvailable(o, base, france)) && (
          <div className={`absolute left-2 z-10 rounded-xl bg-slate-950/85 px-2.5 py-1.5 pointer-events-none ${following ? 'bottom-36' : 'bottom-2'}`}><SlopeLegend compact /></div>
        )}

        {/* Pile du haut : données, alertes, puis commandes. Tout s'empile : aucune position à la main, rien ne saute quand une alerte apparaît. */}
        <div className="absolute top-0 inset-x-0 z-10 flex flex-col gap-2 pointer-events-none">
          {following && guide && (
            <div className="pointer-events-auto bg-slate-950/90 backdrop-blur border-b border-slate-700 pt-[max(env(safe-area-inset-top),8px)] px-3 pb-2 space-y-2" aria-label="Navigation en cours">
              {navError && <p role="alert" className="text-amber-300 text-xs">{navError}</p>}
              {!fix && !navError && <p role="status" className="text-slate-300 text-sm py-3">Recherche de ta position… Sors à l’air libre si le signal tarde.</p>}
              {fix && slotCtx && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {slots.map((id, i) => {
                      const v = slotValue(id, slotCtx);
                      return (
                        <button type="button" key={i} onClick={() => changeSlot(i as 0 | 1 | 2)} aria-label={`${SLOT_LABEL[id]} : ${v.value} ${v.unit}. Toucher pour changer la mesure affichée`} className="min-h-[60px] rounded-xl active:bg-slate-800">
                          <div className="text-xs text-slate-300">{SLOT_LABEL[id]}</div>
                          <div className="font-display text-3xl font-bold leading-none">{v.value}{v.unit && <span className="text-sm text-slate-300"> {v.unit}</span>}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-label="Avancement sur le parcours" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fix.progress * 100)}><div className="h-full bg-pink-400" style={{ width: `${Math.round(fix.progress * 100)}%` }} /></div>
                  <p className="text-sm text-slate-300 text-center">{Math.round(fix.progress * 100)} %{!eta ? ' · arrivée : pas assez de sorties pour estimer' : ''}{!rem ? ' · D+ : profil indisponible' : ''}</p>
                </>
              )}
              {back && <p className="text-sm font-semibold text-center text-sky-300">Retour au départ par le chemin parcouru</p>}
              <MapStatusBar chips={chips} className="justify-center" />
            </div>
          )}
          {following && msg && <div role="status" className="pointer-events-auto mx-2 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold px-3 py-2">{msg}</div>}
          {following && tileError && <div role="alert" className="pointer-events-auto mx-2 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">{tileError}</div>}
          {following && fix?.off && (
            <div role="alert" className="pointer-events-auto mx-2 rounded-2xl bg-rose-600 text-white border-2 border-white p-3 flex items-center gap-3 shadow-xl">
                <ArrowUp className="w-10 h-10 shrink-0" style={{ transform: `rotate(${toRoute - mapBearing}deg)` }} aria-hidden="true" />
                <div className="text-base font-bold leading-tight"><OctagonAlert className="inline w-5 h-5 mr-1 -mt-0.5" aria-hidden="true" />Hors tracé : {fix.offRouteM} m<div className="text-sm font-semibold">Rejoins le parcours {towards(toRoute)}</div></div>
            </div>
          )}
          {following && nearPoi && !fix?.off && (
            <div role="status" className="pointer-events-auto mx-2 rounded-2xl bg-amber-400 text-slate-950 border-2 border-white p-3 text-base font-bold shadow-xl">
              <MapPinned className="inline w-5 h-5 mr-1 -mt-0.5" aria-hidden="true" />{POI_LABEL[nearPoi.poi.type as keyof typeof POI_LABEL]} « {nearPoi.poi.name} » dans {nearPoi.distM} m
            </div>
          )}
          <div className={`self-end mr-2 pointer-events-auto flex flex-col items-end gap-2 ${following ? '' : 'mt-2'}`}>
            <button type="button" onClick={() => setLayersOpen((v) => !v)} aria-expanded={layersOpen} aria-label={`Couches · ${BASE_LABEL[base]}${activeOverlays ? ` + ${activeOverlays}` : ''}`} className={mapBtn}><Layers className="w-5 h-5" aria-hidden="true" /></button>
            <MapLayersSheet open={layersOpen} onClose={() => setLayersOpen(false)} lat={where.lat} lon={where.lon} france={france} baseChoice={baseChoice} resolvedBase={base} onSelectBase={setBaseChoice} overlays={overlays} onChangeOverlays={setOverlays} overlayDefs={NAV_OVERLAYS} />
            <button type="button" onClick={() => setHeadUp((v) => !v)} aria-pressed={headUp} aria-label={headUp ? 'Carte orientée dans le sens de la marche : revenir au nord en haut' : 'Orienter la carte dans le sens de la marche'} className={`${mapBtn} ${headUp ? 'ring-2 ring-emerald-400' : ''}`}>
              <Compass className="w-5 h-5" style={{ transform: `rotate(${-mapBearing}deg)` }} aria-hidden="true" />
            </button>
            {!following && <button type="button" onClick={locateMe} disabled={locating} aria-label="Me localiser sur la carte" className={mapBtn}>{locating ? '…' : <LocateFixed className="w-5 h-5" aria-hidden="true" />}</button>}
            <SunModeButton />
            {following && !follow && (
              <button type="button" onClick={() => { setFollow(true); const f = lastFix.current; if (f) mapRef.current?.easeTo({ center: [f.lon, f.lat], duration: 400 }); }} className={mapBtn}>
                <Crosshair className="w-5 h-5" aria-hidden="true" /> Me recentrer
              </button>
            )}
            {following && fix && onAddPoi && <button type="button" onClick={() => setMarkOpen((v) => !v)} aria-expanded={markOpen} className={mapBtn}><MapPinned className="w-5 h-5" aria-hidden="true" /> Marquer ici</button>}
            {following && fix && <button type="button" onClick={openShare} className={mapBtn} aria-label="Partager ma position"><Share2 className="w-5 h-5" aria-hidden="true" /> Partager</button>}
          </div>
        </div>

        {planning && <p className="absolute top-2 left-14 right-28 z-10 rounded-lg bg-slate-950/90 border border-emerald-400/50 text-sm text-emerald-200 p-2">{plan.pending ? 'Recherche du chemin…' : plan.nodes[plan.nodes.length - 1]?.why ? 'Ligne droite : pas de chemin trouvé. Détail sous la carte.' : 'Touche la carte pour poser un point.'}</p>}
        {!following && <MapStatusBar chips={chips} className="absolute bottom-2 left-2 right-16 z-10 pointer-events-none" />}
        {!following && tileError && <div role="alert" className="absolute left-2 right-16 bottom-12 z-10 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">{tileError}</div>}

        {following && guide && (
          <>
            <div className="absolute bottom-0 inset-x-0 z-10 bg-slate-950/90 backdrop-blur border-t border-slate-700 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),10px)] space-y-2">
              {profile && fix && <p className="text-sm font-semibold text-slate-100" aria-live="polite">{climb ? climbText(climb, alongKm) : 'Pas de côte significative jusqu’à l’arrivée'}</p>}
              {slopes.length ? <SlopeAhead steps={slopes} here={gradeAtKm(profile, alongKm)} /> : ahead ? <ElevationProfile profile={ahead.p} cursorKm={ahead.cursor} height={64} slopeColors label="Profil des 5 prochains kilomètres" /> : profile && <ElevationProfile profile={profile} height={56} slopeColors />}
              <label className="flex items-center gap-2 text-xs text-slate-300 min-h-[48px]"><input type="checkbox" checked={awake} onChange={(e) => setAwake(e.target.checked)} className="w-4 h-4 accent-sky-500" /> Garder l’écran allumé (décoche pour économiser la batterie)</label>
              {rec.active && (
                <div className="flex items-center gap-2 text-sm" role="status">
                  <span className={`w-2.5 h-2.5 rounded-full ${rec.status === 'recording' ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'}`} aria-hidden="true" />
                  <span className="flex-1 text-slate-100 font-semibold">{rec.status === 'recording' ? 'Enregistrement' : 'Enregistrement en pause'} · {formatClock(rec.movingSec)} · {formatNumber(rec.distanceKm, 1, 1)} km</span>
                  <button type="button" onClick={() => recordingBridge.send({ type: rec.status === 'recording' ? 'pause' : 'resume' })} className="min-h-[44px] px-4 rounded-xl border border-slate-500 text-slate-100 font-semibold">{rec.status === 'recording' ? 'Pause' : 'Reprendre'}</button>
                </div>
              )}
              {rec.signal !== 'ok' && <p role="status" className="text-sm text-amber-300">{SIGNAL_TEXT[rec.signal]}</p>}
              {rec.error && <p role="alert" className="text-rose-300 text-xs">{rec.error}</p>}
              {confirmStop ? (
                <div className="space-y-2" role="group" aria-label="Arrêter la navigation">
                  <button type="button" onClick={() => { recordingBridge.send({ type: 'finish' }); stopFollowing(); }} className="w-full min-h-[52px] rounded-xl bg-sky-500 text-slate-950 text-base font-bold">Terminer et enregistrer la sortie</button>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={stopFollowing} className="min-h-[48px] rounded-xl border border-slate-500 text-slate-100 font-semibold">Garder l’enregistrement</button>
                    <button type="button" onClick={() => setConfirmStop(false)} className="min-h-[48px] rounded-xl border border-slate-500 text-slate-100 font-semibold">Continuer à naviguer</button>
                  </div>
                </div>
              ) : (
              <div className="flex gap-2">
                <button type="button" onClick={() => setLocked(true)} aria-label="Verrouiller l’écran" className="min-h-[52px] min-w-[52px] rounded-xl border border-slate-600 text-slate-100 flex items-center justify-center"><Lock className="w-5 h-5" aria-hidden="true" /></button>
                {(back ? back.canResume : farFromStart) && (
                  <button type="button" onClick={() => (back ? setBack(null) : goBack(true))} className="flex-1 min-h-[52px] px-2 rounded-xl border border-sky-500 text-sky-300 text-sm leading-tight font-semibold flex items-center justify-center gap-1.5">
                    {back ? <Navigation className="w-5 h-5 shrink-0" aria-hidden="true" /> : <Undo2 className="w-5 h-5 shrink-0" aria-hidden="true" />} {back ? 'Reprendre le parcours' : 'Revenir au départ'}
                  </button>
                )}
                <button type="button" onClick={askStop} className="flex-1 min-h-[52px] rounded-xl bg-rose-600 text-white text-base font-bold flex items-center justify-center gap-2"><X className="w-5 h-5 shrink-0" aria-hidden="true" /> Arrêter la navigation</button>
              </div>
              )}
            </div>

            {markOpen && (
              <div role="dialog" aria-label="Marquer ce point" className="absolute inset-x-2 bottom-52 z-30 rounded-2xl bg-slate-900 border border-slate-600 p-3 space-y-2 shadow-2xl">
                <p className="text-sm font-semibold text-slate-100">Marquer ma position</p>
                <div className="grid grid-cols-2 gap-2">
                  {MARK_TYPES.map((t) => <button key={t} type="button" onClick={() => markHere(t)} className={`${chip(false)} min-h-[48px] ${t === 'danger' ? 'border-rose-400 text-rose-200' : ''}`}>{POI_LABEL[t]}</button>)}
                </div>
                <button type="button" onClick={() => setMarkOpen(false)} className="w-full min-h-[44px] rounded-xl border border-slate-600 text-slate-200 font-semibold">Fermer</button>
              </div>
            )}
            {shareText && (
              <div role="dialog" aria-label="Partager ma position" className="absolute inset-x-2 bottom-52 z-30 rounded-2xl bg-slate-900 border border-slate-600 p-4 space-y-3 text-xs shadow-2xl">
                <pre className="whitespace-pre-wrap break-words text-slate-200 font-sans">{shareText}</pre>
                <p className="text-slate-300">Ce message part seulement si tu choisis un envoi ci-dessous.</p>
                <div className="grid grid-cols-3 gap-2">
                  <a href={smsHref(shareText)} className={`${chip(false)} flex items-center justify-center gap-1`}><MessageSquare className="w-4 h-4" aria-hidden="true" /> SMS</a>
                  {canShareNative() ? <button type="button" onClick={() => navigator.share({ text: shareText }).catch(() => undefined)} className={`${chip(false)} flex items-center justify-center gap-1`}><Share2 className="w-4 h-4" aria-hidden="true" /> Partager</button> : <span />}
                  <button type="button" onClick={() => navigator.clipboard?.writeText(shareText).then(() => setMsg('Message copié.')).catch(() => setMsg('Copie impossible.'))} className={`${chip(false)} flex items-center justify-center gap-1`}><Copy className="w-4 h-4" aria-hidden="true" /> Copier</button>
                </div>
                <button type="button" onClick={() => setShareText('')} className="w-full min-h-[44px] rounded-xl border border-slate-600 text-slate-200 font-semibold">Fermer</button>
              </div>
            )}

            {locked && (
              <TouchLockOverlay onUnlock={() => setLocked(false)}>
                {fix && slotCtx ? (
                  <div className="grid grid-cols-3 gap-4 text-center px-4">
                    {slots.map((id, i) => { const v = slotValue(id, slotCtx); return <div key={i}><div className="text-xs text-slate-300">{SLOT_LABEL[id]}</div><div className="font-display text-4xl font-bold leading-none">{v.value}{v.unit && <span className="text-sm text-slate-300"> {v.unit}</span>}</div></div>; })}
                  </div>
                ) : <p className="text-slate-300">Recherche de ta position…</p>}
                {fix?.off && <p role="alert" className="mx-4 rounded-xl bg-rose-600 px-4 py-3 text-lg font-bold text-center">Hors tracé : {fix.offRouteM} m — {towards(toRoute)}</p>}
              </TouchLockOverlay>
            )}
          </>
        )}
      </div>

      {!following && views}

      {!following && guide && (
        <section aria-label="Fiche du parcours" className="rounded-2xl bg-slate-900 border border-pink-400/40 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold nom">{guide.name}</h3>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-xs text-slate-300">Distance</div><div className="font-display text-base font-bold">{formatNumber(guide.distanceKm, 1, 1)} km</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-xs text-slate-300">D+</div><div className="font-display text-base font-bold">{gainM != null ? `${formatNumber(gainM, 0)} m` : '—'}</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-xs text-slate-300">D−</div><div className="font-display text-base font-bold">{lossM != null ? `${formatNumber(lossM, 0)} m` : '—'}</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-xs text-slate-300">Durée</div><div className="font-display text-base font-bold">{dur ? formatDuration(dur) : '—'}</div></div>
          </div>
          {profile ? <ElevationProfile profile={profile} /> : <p className="text-slate-300">Profil d’altitude indisponible{guide.profile === null ? ' (fichier sans altitudes)' : ' pour l’instant (réseau ?)'}.</p>}
          <button type="button" onClick={() => onChangeGuides(guides.map((g) => (g.id === guide.id ? reverseGuide(g) : g)))} className={`${chip(false)} w-full flex items-center justify-center gap-1.5`}><ArrowUpDown className="w-4 h-4" aria-hidden="true" /> Inverser le sens du parcours</button>
          <label className="block text-slate-300">Sport pour l’estimation de durée
            <select value={sportId} onChange={(e) => setSportId(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100">{PLAN_SPORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          </label>
          {!dur && <p className="text-slate-400">Durée indisponible : {gainM == null && sport.effort ? 'le parcours n’a pas de dénivelé' : `aucune sortie « ${sport.label} » dans ton historique pour estimer ton allure`}.</p>}
          <ShareCardButton source={shareSource} pois={pois} />
          {dur && <p className="text-slate-400">Estimation d’après tes 5 dernières sorties de {sport.label.toLowerCase()}.</p>}

          {onPois && <UsefulPoints key={guide.id} line={guide.line} pois={ownPois} onPois={onPois} />}

          <div className="border-t border-slate-800 pt-3 space-y-2" aria-label="Hors ligne">
            <h4 className="font-semibold text-slate-200 flex items-center gap-1.5"><CloudOff className="w-4 h-4 text-sky-400" aria-hidden="true" /> Hors ligne</h4>
            {myZones.map((z) => (
              <div key={z.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2">
                <p className="flex-1 text-slate-300"><ZoneBadge z={z} check={checks[z.id]} /> · {z.layer} · {z.tiles} tuiles · {Math.max(1, Math.round(z.bytes / 1048576))} Mo · jusqu’au zoom {z.zmax} · {fullDate(z.date)}</p>
                <button type="button" aria-label={`Supprimer la zone ${z.layer}`} onClick={() => { if (window.confirm(`Supprimer la carte hors ligne « ${z.layer} » de ce parcours ? Il faudra du réseau pour la reprendre.`)) forgetZone(z.id).then(() => setZones(loadZones())); }} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-300"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            {zoneLayers && france ? (
              dl ? (
                <div className="space-y-2">
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-label="Téléchargement des tuiles" aria-valuemin={0} aria-valuemax={dl.total} aria-valuenow={dl.done}><div className="h-full bg-sky-400" style={{ width: `${Math.round((dl.done / Math.max(1, dl.total)) * 100)}%` }} /></div>
                  <button type="button" onClick={() => dlAbort.current?.abort()} className={`${chip(false)} w-full`}>Mettre en pause ({dl.done}/{dl.total}) · ce qui est reçu est gardé</button>
                </div>
              ) : (
                <button type="button" onClick={saveZone} className={`${chip(false)} w-full flex items-center justify-center gap-1.5`}><Download className="w-4 h-4" aria-hidden="true" /> {partialHere ? `Compléter « ${zoneLayers.label} » (${Math.round((1 - zoneCoverage(partialHere)) * 100)} % manquants)` : `Enregistrer « ${zoneLayers.label} » pour ce parcours (≈ ${Math.max(1, estMo)} Mo)`}</button>
              )
            ) : <p className="text-slate-400">{france ? 'Ce fond ne peut pas être enregistré : choisis Plan, Photo, État-major ou Photos 1950-65 (IGN) dans « Couches ».' : 'Cartes hors ligne : fonds IGN, donc France seulement.'}</p>}
            {dlMsg && <p role="status" className="text-slate-300">{dlMsg}</p>}
            <p className="text-slate-400">Un couloir autour du tracé : au moins 400 m de chaque côté au zoom le plus fort, davantage en dézoomant. Téléchargé une fois sur le réseau, puis relu sans réseau, avec le relief de la vue 3D. Tuiles IGN – Géoplateforme, relief Mapzen / AWS Terrain Tiles, rien n’est partagé.</p>
          </div>

          <label className="flex items-center gap-2 min-h-[44px] text-slate-200 text-sm"><input type="checkbox" checked={recordOn && !rec.active} disabled={rec.active} onChange={(e) => setRecordOn(e.target.checked)} className="w-5 h-5 accent-sky-500" /> {rec.active ? 'Un enregistrement est déjà en cours : il continue.' : 'Enregistrer ma sortie pendant la navigation'}</label>
          <button type="button" onClick={() => startNav()} className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 shadow-xl shadow-black/40 w-full min-h-[56px] rounded-xl bg-sky-500 text-slate-950 text-base font-bold flex items-center justify-center gap-2">
            <Navigation className="w-5 h-5" aria-hidden="true" /> Démarrer la navigation
          </button>
        </section>
      )}

      {!following && planning && (
        <RoutePlannerPanel
          plan={plan}
          activities={activities}
          defaultSport={gpsActivities[0]?.sport ?? 'trail'}
          onClose={() => { setPlanning(false); plan.clear(); }}
          onSave={(gpx) => {
            try {
              if (!add(buildGuide(gpx))) return guides.length >= GUIDE_MAX ? `${GUIDE_MAX} parcours au maximum : supprimes-en un d’abord.` : undefined;
              setPlanning(false);
              plan.clear();
            } catch (e: any) { return errorText(e); }
          }}
        />
      )}

      {!following && (
        <section aria-label="Mes parcours" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-1.5"><Compass className="w-4 h-4 text-pink-400" aria-hidden="true" /> Mes parcours ({guides.length}/{GUIDE_MAX})</h3>
          {guides.length === 0 && <p className="text-slate-300">Aucun parcours. Importe un fichier (GPX, KML, TCX ou GeoJSON), traces-en un avec « Planifier », ou refais une de tes sorties.</p>}
          <ul className="space-y-1.5">
            {guides.map((g) => (
              <li key={g.id} className="flex items-stretch gap-2">
                <button type="button" aria-pressed={guideId === g.id} onClick={() => setGuideId(g.id)} className={`flex-1 min-h-[44px] text-left rounded-xl border px-3 py-2 ${guideId === g.id ? 'border-pink-400 bg-pink-400/10 text-slate-100' : 'border-slate-700 text-slate-300'}`}>
                  <span className="block font-semibold nom">{g.name}</span>
                  <span className="block text-slate-300">{kmText(g.distanceKm) ?? '0 km'}{g.gainM != null ? ` · +${formatNumber(g.gainM, 0)} m` : ' · dénivelé indisponible'} · ajouté le {fullDate(g.addedAt)}</span>
                </button>
                <button type="button" onClick={() => remove(g.id)} aria-label={`Supprimer le parcours ${g.name}`} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-300"><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className={`${chip(false)} flex items-center justify-center gap-1.5`}><Download className="w-4 h-4" aria-hidden="true" /> Importer un fichier</button>
            <button type="button" aria-pressed={planning} onClick={() => setPlanning((v) => !v)} className={`${chip(planning)} flex items-center justify-center gap-1.5`}><RouteIcon className="w-4 h-4" aria-hidden="true" /> Planifier</button>
          </div>
          <input ref={fileRef} type="file" accept={GUIDE_ACCEPT} className="hidden" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
          {gpsActivities.length > 0 && (
            <label className="block text-slate-300">Refaire une de mes sorties
              <select value="" onChange={(e) => { const a = gpsActivities.find((x) => x.id === e.target.value); if (a) { try { add(guideFromActivity(a)); } catch (err: any) { setMsg(err.message); } } }} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100">
                <option value="">Choisir…</option>
                {gpsActivities.slice(0, 40).map((a) => <option key={a.id} value={a.id}>{fullDate(a.date)} · {activityTitle(a)} · {kmText(a.distanceKm) ?? 'sans distance'}</option>)}
              </select>
            </label>
          )}
          {msg && <p role="status" className="text-slate-300">{msg}</p>}
        </section>
      )}

      {!following && (
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs space-y-2" aria-label="Enregistrer la zone visible">
          <h3 className="text-sm font-semibold flex items-center gap-1.5"><Download className="w-4 h-4 text-sky-400" aria-hidden="true" /> Enregistrer la zone visible</h3>
          {!zoneLayers || !france ? <p className="text-slate-300">{france ? 'Ce fond ne peut pas être enregistré : choisis Plan, Photo, État-major ou Photos 1950-65 (IGN) dans « Couches ».' : 'Cartes hors ligne : fonds IGN, donc France seulement.'}</p>
            : dl ? <button type="button" onClick={() => dlAbort.current?.abort()} className={`${chip(false)} w-full`}>Mettre en pause ({dl.done}/{dl.total}) · ce qui est reçu est gardé</button>
            : freeOk ? <button type="button" onClick={saveFreeZone} className={`${chip(false)} w-full flex items-center justify-center gap-1.5`}><Download className="w-4 h-4" aria-hidden="true" /> Enregistrer « {zoneLayers.label} » ici · environ {Math.max(1, freeMo)} Mo</button>
            : <p className="text-slate-300">{freePlan?.tooBig || (freePlan && freePlan.zmax < FREE_ZUSEFUL) ? 'Zone trop grande pour un détail utile à pied : zoome sur la zone voulue.' : 'Déplace la carte sur la zone à enregistrer.'}</p>}
          {dlMsg && !dl && <p role="status" className="text-slate-300">{dlMsg}</p>}
          <p className="text-slate-300">Sans parcours : ce que montre l’écran, du zoom 11 au zoom 16 au plus (3 000 tuiles maximum). Fonds IGN seulement pour l’instant : les fonds monde (plan vectoriel, photo) ne sont pas pris en charge hors ligne.</p>
        </section>
      )}
      {!following && <OfflineMapsPanel zones={zones} checks={checks} onChange={refreshZones} />}
    </div>
  );
}
