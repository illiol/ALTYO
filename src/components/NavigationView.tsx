import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { ArrowUp, Compass, Copy, Crosshair, Download, Layers, MessageSquare, Navigation, OctagonAlert, Route as RouteIcon, Share2, Trash2, X, MapPinned, CloudOff } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import { BASE_LABEL, choicesAt, inFrance, rasterOf, resolveBase, styleOf, type BaseChoice, type BaseLayerId } from '../lib/basemaps';
import { GUIDE_ACCEPT, GUIDE_MAX, addGuide, buildGuide, guideFromActivity, type GuideRoute } from '../lib/guide';
import { OVERLAYS, loadOverlays, overlayAvailable, saveOverlays, type OverlayPrefs } from '../lib/mapOverlays';
import { bearingDeg, cardinal, etaOf, nextPoi, remainingElevation, typicalSpeedKmh } from '../lib/guideNav';
import { PLAN_SPORTS, estimateDurationSec, fetchElevations, fmtDuration, resample, typicalPlanSpeed, type LonLat } from '../lib/routePlanner';
import { useGuideNavigation, type NavFix } from '../lib/useGuideNavigation';
import { keepScreenOn } from '../lib/keepAwake';
import { canShareNative, positionMessage, smsHref } from '../lib/sharePosition';
import { AVG_TILE_KB, MAX_TILES, downloadTiles, forgetZone, loadZones, planTiles, rememberZone, tileUrl, type Zone } from '../lib/offlineTiles';
import { ensureTileProtocol, tileSrc } from '../lib/mapProtocol';
import { ShareCardButton } from './share/ShareCardButton';
import { shareFromGuide } from '../lib/shareCard';
import { POI_LABEL, type PointOfInterest } from '../lib/mapLayers';
import { RoutePlannerPanel } from './RoutePlannerPanel';
import { ElevationProfile } from './ElevationProfile';

const GUIDE_COLOR = '#f472b6';
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const lineFeature = (c: [number, number][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });
const boundsOf = (c: [number, number][]): [[number, number], [number, number]] => {
  const lons = c.map((p) => p[0]), lats = c.map((p) => p[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};
const chip = (on: boolean) => `px-3 min-h-[44px] rounded-xl border text-xs font-semibold ${on ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'border-slate-600 text-slate-200'}`;
const mapBtn = 'min-h-[48px] min-w-[48px] px-3 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 backdrop-blur';
const NAV_OVERLAYS = OVERLAYS.filter((o) => o.url); // l'ombrage demande le relief 3D : il reste dans le Replay
const IGN_BASES: BaseLayerId[] = ['ign', 'ortho', 'etatmajor', 'ortho1950'];
const AWAKE_KEY = 'altyo.nav.awake';
const fr1 = (n: number) => n.toFixed(1).replace('.', ',');
const hhmm = (d?: Date) => (d ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');

const src = tileSrc;

interface Props {
  activities: ActivityRecord[];
  guides: GuideRoute[];
  pois?: PointOfInterest[];
  onChangeGuides: (g: GuideRoute[]) => void;
}

/** Profil du parcours : celui du fichier, sinon relevé sur le fond de carte (réseau requis) ; null tant qu'il n'est pas connu. */
function useProfile(guide: GuideRoute | null) {
  const [fetched, setFetched] = useState<{ id: string; profile: { km: number; ele: number }[] | null } | null>(null);
  useEffect(() => {
    if (!guide || guide.profile?.length) return;
    let off = false;
    const pts = resample(guide.line, Math.max(60, Math.round((guide.distanceKm * 1000) / 120)));
    fetchElevations(pts).then((e) => {
      if (off) return;
      if (e.some((v) => v === null)) return setFetched({ id: guide.id, profile: null });
      let km = 0;
      const profile = pts.map((p, i) => { if (i) km += Math.hypot((p[0] - pts[i - 1][0]) * 78700, (p[1] - pts[i - 1][1]) * 111195) / 1000; return { km: Math.round(km * 100) / 100, ele: e[i] as number }; });
      setFetched({ id: guide.id, profile });
    });
    return () => { off = true; };
  }, [guide]);
  if (!guide) return null;
  return guide.profile?.length ? guide.profile : fetched?.id === guide.id ? fetched.profile : null;
}

/** Navigation : choisir un parcours (importé, tracé ici ou refait d'une sortie), voir sa fiche, puis se faire guider en plein écran. */
export function NavigationView({ activities, guides, pois = [], onChangeGuides }: Props) {
  const [guideId, setGuideId] = useState(guides[0]?.id ?? '');
  const guide = guides.find((g) => g.id === guideId) ?? null;
  const [baseChoice, setBaseChoice] = useState<BaseChoice>('plan');
  const [overlays, setOverlays] = useState<OverlayPrefs>(loadOverlays);
  const [layersOpen, setLayersOpen] = useState(false);
  const [following, setFollowing] = useState(false);
  const [follow, setFollow] = useState(true);       // la carte suit ma position
  const [headUp, setHeadUp] = useState(false);       // cap en haut (sinon nord en haut)
  const [mapBearing, setMapBearing] = useState(0);
  const [awake, setAwake] = useState(() => { try { return localStorage.getItem(AWAKE_KEY) !== '0'; } catch { return true; } });
  const [planning, setPlanning] = useState(false);
  const [planPts, setPlanPts] = useState<LonLat[]>([]);
  const [msg, setMsg] = useState('');
  const [tileError, setTileError] = useState('');
  const [ready, setReady] = useState(false);
  const [shareText, setShareText] = useState('');
  const [sportId, setSportId] = useState('trail');
  const [zones, setZones] = useState<Zone[]>(loadZones);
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
  const followRef = useRef(follow);
  followRef.current = follow;
  const headUpRef = useRef(headUp);
  headUpRef.current = headUp;
  const fitRef = useRef('');
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
  const announced = useRef(new Set<string>());

  const gpsActivities = useMemo(() => activities.filter((a) => a.points.length >= 2), [activities]);
  const where = guide ? { lat: guide.line[0][1], lon: guide.line[0][0] } : gpsActivities[0] ? { lat: gpsActivities[0].points[0].lat, lon: gpsActivities[0].points[0].lon } : { lat: 45, lon: 6.5 };
  const base = resolveBase(baseChoice, where.lat, where.lon);
  const france = inFrance(where.lat, where.lon);
  const speed = typicalSpeedKmh(activities, gpsActivities[0]?.sport ?? 'trail');
  const profile = useProfile(guide);

  useEffect(() => { const s = gpsActivities[0]?.sport; if (s && PLAN_SPORTS.some((p) => p.id === s)) setSportId(s); }, [gpsActivities]);

  // ---------- Navigation en direct ----------
  const onFix = (f: NavFix) => {
    lastFix.current = f;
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
  const { fix, error: navError, idx } = useGuideNavigation(following ? guide : null, { title: 'ALTYO vous guide', message: 'Arrêtez la navigation dans l’appli pour couper le GPS.' }, onFix);

  const stopFollowing = () => {
    setFollowing(false); setShareText(''); setFollow(true); setHeadUp(false); lastFix.current = null;
    posRef.current?.remove(); posRef.current = null;
    mapRef.current?.easeTo({ bearing: 0, duration: 300 });
  };
  useEffect(() => { if (!guide && following) stopFollowing(); }, [guide, following]);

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
      center: viewRef.current?.center ?? [where.lon, where.lat],
      zoom: viewRef.current?.zoom ?? 12
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false, showCompass: false }), 'bottom-right');
    map.on('error', (e: any) => { if (e?.sourceId === 'baseRaster' || (!raster && !e?.sourceId)) setTileError(`Fond « ${BASE_LABEL[base]} » indisponible (réseau ou serveur). Essayez un autre fond${rasterOf(base) ? ' ou enregistrez la zone pour le hors ligne' : ''}.`); });
    map.on('click', (e) => { if (planningRef.current) setPlanPts((p) => [...p, [e.lngLat.lng, e.lngLat.lat]]); });
    map.on('dragstart', (e: any) => { if (e?.originalEvent) setFollow(false); }); // je déplace la carte : elle cesse de me suivre
    map.on('rotate', () => setMapBearing(map.getBearing()));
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
    (map.getSource('plan-route') as maplibregl.GeoJSONSource).setData(planPts.length >= 2 ? lineFeature(planPts) : EMPTY);
    if (guide && fitRef.current !== guide.id) { fitRef.current = guide.id; map.fitBounds(boundsOf(guide.line), { padding: 40, duration: 500 }); }
  }, [guide, planPts, ready]);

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
      el.className = `w-5 h-5 rounded-full border-2 border-white text-[10px] font-bold flex items-center justify-center pointer-events-none ${cls}`;
      el.textContent = text;
      if (title) el.title = title;
      ms.push(new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map));
    };
    if (guide && !planning) {
      pin('bg-emerald-500 text-white', 'D', guide.line[0][0], guide.line[0][1]);
      const e = guide.line[guide.line.length - 1];
      pin('bg-rose-500 text-white', 'A', e[0], e[1]);
      for (const p of pois) pin(p.type === 'danger' ? 'bg-rose-500 text-white' : 'bg-sky-400 text-slate-950', POI_LABEL[p.type][0], p.lon, p.lat, p.name);
    }
    planPts.forEach(([lon, lat], i) => pin(i === 0 ? 'bg-emerald-500 text-white' : 'bg-slate-950 text-slate-100', i === 0 ? 'D' : String(i), lon, lat));
    return () => ms.forEach((m) => m.remove());
  }, [guide, planPts, planning, pois, ready]);

  // ---------- Parcours : import, refaire une sortie, supprimer ----------
  const add = (g: GuideRoute) => {
    const r = addGuide(guides, g);
    if (r.error) { setMsg(r.error); return false; }
    onChangeGuides(r.list);
    setGuideId(g.id);
    setMsg(`« ${g.name} » ajouté : ${g.distanceKm} km${g.gainM != null ? `, dénivelé positif ${Math.round(g.gainM)} m` : ', altitudes absentes du fichier'}.`);
    return true;
  };
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try { add(buildGuide(await file.text())); } catch (e: any) { setMsg(e?.message ?? 'Fichier illisible.'); }
  };
  const remove = (id: string) => {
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
  const saveZone = async () => {
    if (!guide || !zoneLayers || dl) return;
    setDlMsg('');
    const plan = planTiles(guide.line as LonLat[], 11, zoneLayers.zmax, Math.floor(MAX_TILES / zoneLayers.templates.length));
    const urls = plan.tiles.flatMap((t) => zoneLayers.templates.map((tpl) => tileUrl(tpl, t)));
    const id = `${guide.id}:${zoneLayers.key}`;
    const ctl = new AbortController();
    dlAbort.current = ctl;
    setDl({ done: 0, total: urls.length });
    try {
      const r = await downloadTiles(id, urls, (done, total) => setDl({ done, total }), ctl.signal);
      if (r.cancelled) { await forgetZone(id); setDlMsg('Téléchargement annulé.'); }
      else if (r.ok === 0) { await forgetZone(id); setDlMsg('Aucune tuile reçue : vérifiez le réseau et réessayez.'); }
      else {
        rememberZone({ id, guideId: guide.id, guideName: guide.name, layer: zoneLayers.label, tiles: r.ok, bytes: r.bytes, zmax: plan.zmax, date: new Date().toISOString().slice(0, 10) });
        setDlMsg(`${r.ok} tuiles enregistrées${r.failed ? `, ${r.failed} manquantes (réessayez pour les compléter)` : ''}${plan.zmax < zoneLayers.zmax ? `. Zone limitée au zoom ${plan.zmax} pour rester sous ${MAX_TILES} tuiles.` : '.'}`);
      }
    } catch { setDlMsg('Enregistrement impossible (stockage plein ou refusé).'); }
    finally { setDl(null); dlAbort.current = null; setZones(loadZones()); }
  };
  const estMo = zoneLayers && guide ? Math.round((planTiles(guide.line as LonLat[], 11, zoneLayers.zmax, Math.floor(MAX_TILES / zoneLayers.templates.length)).tiles.length * zoneLayers.templates.length * AVG_TILE_KB) / 1024) : 0;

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
  const openShare = () => fix && setShareText(positionMessage({ lat: fix.lat, lon: fix.lon, accuracyM: fix.accuracy, routeName: guide?.name, remainingKm: fix.remainingM / 1000 }));

  const layersPanel = (
    <div className="rounded-xl bg-slate-950/95 border border-slate-700 p-3 space-y-3 w-72 max-w-[85vw] max-h-[55vh] overflow-y-auto text-xs" role="group" aria-label="Fond de carte et couches">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Fond de carte">
        {choicesAt(where.lat, where.lon).map((c) => <button type="button" key={c.id} onClick={() => setBaseChoice(c.id)} aria-pressed={baseChoice === c.id} className={chip(baseChoice === c.id)}>{c.label}</button>)}
      </div>
      <p className="text-slate-400">{BASE_LABEL[base]}. « Plan » et « Photo » changent de fournisseur selon le lieu du parcours.</p>
      <div className="border-t border-slate-800 pt-2 space-y-1.5" role="group" aria-label="Couches superposées">
        {NAV_OVERLAYS.filter((o) => overlayAvailable(o, base, france)).map((o) => (
          <div key={o.id}>
            <label className="flex items-center gap-2 min-h-[40px] text-slate-100 font-medium">
              <input type="checkbox" checked={overlays.on[o.id]} onChange={(e) => setOverlays((p) => ({ ...p, on: { ...p.on, [o.id]: e.target.checked } }))} className="w-4 h-4 accent-[#00D2FF]" /> {o.label}
            </label>
            {overlays.on[o.id] && o.id === 'pentes' && <p className="text-slate-400 pl-6">{o.hint}</p>}
          </div>
        ))}
        {NAV_OVERLAYS.some((o) => overlayAvailable(o, base, france))
          ? <label className="block text-slate-300">Transparence des couches<input type="range" min={0.2} max={1} step={0.1} value={overlays.opacity} onChange={(e) => setOverlays((p) => ({ ...p, opacity: Number(e.target.value) }))} className="w-full accent-[#00D2FF]" /></label>
          : <p className="text-slate-500">Pentes et courbes de niveau : France seulement (couches IGN).</p>}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {!following && <p className="text-sm text-slate-300 pl-12 min-h-[40px]">Choisissez un parcours, voyez sa fiche, puis laissez-vous guider. Importez un fichier ou tracez le vôtre.</p>}

      <div className={following ? 'fixed inset-0 z-[100] bg-slate-950' : 'relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900'}>
        <div ref={containerRef} className={following ? 'absolute inset-0' : 'w-full h-[52vh] min-h-[300px]'} role="application" aria-label="Carte de navigation" />

        {/* Boutons sur la carte */}
        <div className={`absolute right-2 z-10 flex flex-col items-end gap-2 ${following ? (fix?.off || nearPoi ? 'top-[290px]' : 'top-[190px]') : 'top-2'}`}>
          <button type="button" onClick={() => setLayersOpen((v) => !v)} aria-expanded={layersOpen} className={mapBtn}><Layers className="w-4 h-4" aria-hidden="true" /> Couches</button>
          {layersOpen && layersPanel}
          <button type="button" onClick={() => setHeadUp((v) => !v)} aria-pressed={headUp} aria-label={headUp ? 'Carte orientée dans le sens de la marche : revenir au nord en haut' : 'Orienter la carte dans le sens de la marche'} className={`${mapBtn} ${headUp ? 'ring-2 ring-emerald-400' : ''}`}>
            <Compass className="w-5 h-5" style={{ transform: `rotate(${-mapBearing}deg)` }} aria-hidden="true" />
            <span>{headUp ? 'Cap' : 'Nord'}</span>
          </button>
          {following && !follow && (
            <button type="button" onClick={() => { setFollow(true); const f = lastFix.current; if (f) mapRef.current?.easeTo({ center: [f.lon, f.lat], duration: 400 }); }} className={`${mapBtn} bg-sky-500 text-slate-950 border-sky-300`}>
              <Crosshair className="w-5 h-5" aria-hidden="true" /> Me recentrer
            </button>
          )}
          {following && fix && <button type="button" onClick={openShare} className={mapBtn} aria-label="Partager ma position"><Share2 className="w-5 h-5" aria-hidden="true" /> Partager</button>}
        </div>

        {planning && <p className="absolute top-2 left-14 right-28 z-10 rounded-lg bg-slate-950/90 border border-emerald-400/50 text-xs text-emerald-200 p-2">Touchez la carte pour poser un point.</p>}
        {tileError && <div role="alert" className={`absolute left-2 right-16 z-10 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2 ${following ? 'bottom-44' : 'bottom-2'}`}>{tileError}</div>}

        {/* Écran de navigation : gros chiffres en haut, profil et arrêt en bas */}
        {following && guide && (
          <>
            <div className="absolute top-0 inset-x-0 z-10 bg-slate-950/90 backdrop-blur border-b border-slate-700 pt-[max(env(safe-area-inset-top),8px)] px-3 pb-2 space-y-2" aria-label="Navigation en cours">
              {navError && <p role="alert" className="text-amber-300 text-xs">{navError}</p>}
              {!fix && !navError && <p role="status" className="text-slate-300 text-sm py-3">Recherche de votre position… Sortez à l’air libre si le signal tarde.</p>}
              {fix && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div><div className="text-[11px] text-slate-400">Reste</div><div className="font-display text-3xl font-bold leading-none">{fr1(fix.remainingM / 1000)}<span className="text-sm text-slate-400"> km</span></div></div>
                    <div><div className="text-[11px] text-slate-400">D+ restant</div><div className="font-display text-3xl font-bold leading-none">{rem ? rem.gainM : '—'}<span className="text-sm text-slate-400"> m</span></div></div>
                    <div><div className="text-[11px] text-slate-400">Arrivée vers</div><div className="font-display text-3xl font-bold leading-none">{hhmm(eta)}</div></div>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-label="Avancement sur le parcours" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fix.progress * 100)}><div className="h-full bg-pink-400" style={{ width: `${Math.round(fix.progress * 100)}%` }} /></div>
                  <p className="text-[11px] text-slate-400 text-center">{Math.round(fix.progress * 100)} % · GPS {fix.accuracy ? `±${Math.round(fix.accuracy)} m` : 'précision indisponible'}{!eta ? ' · arrivée : pas assez de sorties pour estimer' : ''}{!rem ? ' · D+ : profil indisponible' : ''}</p>
                </>
              )}
            </div>

            {fix?.off && (
              <div role="alert" className="absolute inset-x-2 top-[150px] z-20 rounded-2xl bg-rose-600 text-white border-2 border-white p-3 flex items-center gap-3 shadow-xl">
                <ArrowUp className="w-10 h-10 shrink-0" style={{ transform: `rotate(${toRoute - mapBearing}deg)` }} aria-hidden="true" />
                <div className="text-base font-bold leading-tight"><OctagonAlert className="inline w-5 h-5 mr-1 -mt-0.5" aria-hidden="true" />Hors tracé : {fix.offRouteM} m<div className="text-sm font-semibold">Rejoignez le parcours vers le {cardinal(toRoute)}</div></div>
              </div>
            )}
            {nearPoi && !fix?.off && (
              <div role="status" className="absolute inset-x-2 top-[150px] z-20 rounded-2xl bg-amber-400 text-slate-950 border-2 border-white p-3 text-base font-bold shadow-xl">
                <MapPinned className="inline w-5 h-5 mr-1 -mt-0.5" aria-hidden="true" />{POI_LABEL[nearPoi.poi.type as keyof typeof POI_LABEL]} « {nearPoi.poi.name} » dans {nearPoi.distM} m
              </div>
            )}

            <div className="absolute bottom-0 inset-x-0 z-10 bg-slate-950/90 backdrop-blur border-t border-slate-700 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),10px)] space-y-2">
              {profile && <ElevationProfile profile={profile} cursorKm={fix ? fix.alongM / 1000 : undefined} height={56} />}
              <label className="flex items-center gap-2 text-xs text-slate-300 min-h-[32px]"><input type="checkbox" checked={awake} onChange={(e) => setAwake(e.target.checked)} className="w-4 h-4 accent-[#00D2FF]" /> Garder l’écran allumé (décochez pour économiser la batterie)</label>
              <button type="button" onClick={stopFollowing} className="w-full min-h-[52px] rounded-xl bg-rose-600 text-white text-base font-bold flex items-center justify-center gap-2"><X className="w-5 h-5" aria-hidden="true" /> Arrêter la navigation</button>
            </div>

            {shareText && (
              <div role="dialog" aria-label="Partager ma position" className="absolute inset-x-2 bottom-24 z-30 rounded-2xl bg-slate-900 border border-slate-600 p-4 space-y-3 text-xs shadow-2xl">
                <pre className="whitespace-pre-wrap break-words text-slate-200 font-sans">{shareText}</pre>
                <p className="text-slate-400">Ce message part seulement si vous choisissez un envoi ci-dessous.</p>
                <div className="grid grid-cols-3 gap-2">
                  <a href={smsHref(shareText)} className={`${chip(false)} flex items-center justify-center gap-1`}><MessageSquare className="w-4 h-4" aria-hidden="true" /> SMS</a>
                  {canShareNative() ? <button type="button" onClick={() => navigator.share({ text: shareText }).catch(() => undefined)} className={`${chip(false)} flex items-center justify-center gap-1`}><Share2 className="w-4 h-4" aria-hidden="true" /> Partager</button> : <span />}
                  <button type="button" onClick={() => navigator.clipboard?.writeText(shareText).then(() => setMsg('Message copié.')).catch(() => setMsg('Copie impossible.'))} className={`${chip(false)} flex items-center justify-center gap-1`}><Copy className="w-4 h-4" aria-hidden="true" /> Copier</button>
                </div>
                <button type="button" onClick={() => setShareText('')} className="w-full min-h-[44px] rounded-xl border border-slate-600 text-slate-200 font-semibold">Fermer</button>
              </div>
            )}
          </>
        )}
      </div>

      {!following && guide && (
        <section aria-label="Fiche du parcours" className="rounded-2xl bg-slate-900 border border-pink-400/40 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">{guide.name}</h3>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-[11px] text-slate-400">Distance</div><div className="font-display text-base font-bold">{fr1(guide.distanceKm)} km</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-[11px] text-slate-400">D+</div><div className="font-display text-base font-bold">{gainM != null ? `${Math.round(gainM)} m` : '—'}</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-[11px] text-slate-400">D−</div><div className="font-display text-base font-bold">{lossM != null ? `${Math.round(lossM)} m` : '—'}</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2"><div className="text-[11px] text-slate-400">Durée</div><div className="font-display text-base font-bold">{dur ? fmtDuration(dur) : '—'}</div></div>
          </div>
          {profile ? <ElevationProfile profile={profile} /> : <p className="text-slate-400">Profil d’altitude indisponible{guide.profile === null ? ' (fichier sans altitudes)' : ' pour l’instant (réseau ?)'}.</p>}
          <label className="block text-slate-300">Sport pour l’estimation de durée
            <select value={sportId} onChange={(e) => setSportId(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100">{PLAN_SPORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          </label>
          {!dur && <p className="text-slate-500">Durée indisponible : {gainM == null && sport.effort ? 'le parcours n’a pas de dénivelé' : `aucune sortie « ${sport.label} » dans votre historique pour estimer votre allure`}.</p>}
          <ShareCardButton source={shareSource} pois={pois} />
          {dur && <p className="text-slate-500">Estimation d’après vos 5 dernières sorties de {sport.label.toLowerCase()}.</p>}

          <div className="border-t border-slate-800 pt-3 space-y-2" aria-label="Hors ligne">
            <h4 className="font-semibold text-slate-200 flex items-center gap-1.5"><CloudOff className="w-4 h-4 text-sky-400" aria-hidden="true" /> Hors ligne</h4>
            {myZones.map((z) => (
              <div key={z.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2">
                <p className="flex-1 text-slate-300">{z.layer} · {z.tiles} tuiles · {Math.max(1, Math.round(z.bytes / 1048576))} Mo · jusqu’au zoom {z.zmax} · {z.date}</p>
                <button type="button" aria-label={`Supprimer la zone ${z.layer}`} onClick={() => forgetZone(z.id).then(() => setZones(loadZones()))} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-400"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            {zoneLayers && france ? (
              dl ? (
                <div className="space-y-2">
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-label="Téléchargement des tuiles" aria-valuemin={0} aria-valuemax={dl.total} aria-valuenow={dl.done}><div className="h-full bg-sky-400" style={{ width: `${Math.round((dl.done / Math.max(1, dl.total)) * 100)}%` }} /></div>
                  <button type="button" onClick={() => dlAbort.current?.abort()} className={`${chip(false)} w-full`}>Annuler ({dl.done}/{dl.total})</button>
                </div>
              ) : (
                <button type="button" onClick={saveZone} className={`${chip(false)} w-full flex items-center justify-center gap-1.5`}><Download className="w-4 h-4" aria-hidden="true" /> Enregistrer « {zoneLayers.label} » pour ce parcours (≈ {Math.max(1, estMo)} Mo)</button>
              )
            ) : <p className="text-slate-500">{france ? 'Ce fond ne peut pas être enregistré : choisissez Plan, Photo, État-major ou Photos 1950-65 (IGN) dans « Couches ».' : 'Cartes hors ligne : fonds IGN, donc France seulement.'}</p>}
            {dlMsg && <p role="status" className="text-slate-300">{dlMsg}</p>}
            <p className="text-slate-500">Un couloir d’environ 1 km autour du tracé, téléchargé une fois sur le réseau puis relu sans réseau. Tuiles IGN – Géoplateforme, rien n’est partagé.</p>
          </div>

          <button type="button" onClick={() => { setFollowing(true); setFollow(true); setLayersOpen(false); setPlanning(false); }} className="w-full min-h-[56px] rounded-xl bg-gradient-to-r from-altyo-cyan to-altyo-blue text-slate-950 text-base font-bold flex items-center justify-center gap-2">
            <Navigation className="w-5 h-5" aria-hidden="true" /> Démarrer la navigation
          </button>
        </section>
      )}

      {!following && planning && (
        <RoutePlannerPanel
          points={planPts}
          activities={activities}
          defaultSport={gpsActivities[0]?.sport ?? 'trail'}
          onUndo={() => setPlanPts((p) => p.slice(0, -1))}
          onClear={() => setPlanPts([])}
          onLoop={() => setPlanPts((p) => (p.length >= 3 ? [...p, p[0]] : p))}
          onClose={() => { setPlanning(false); setPlanPts([]); }}
          onSave={(gpx) => {
            try {
              if (!add(buildGuide(gpx))) return guides.length >= GUIDE_MAX ? `${GUIDE_MAX} parcours au maximum : supprimez-en un d’abord.` : undefined;
              setPlanning(false);
              setPlanPts([]);
            } catch (e: any) { return e?.message ?? 'Tracé illisible.'; }
          }}
        />
      )}

      {!following && (
        <section aria-label="Mes parcours" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-1.5"><Compass className="w-4 h-4 text-pink-400" aria-hidden="true" /> Mes parcours ({guides.length}/{GUIDE_MAX})</h3>
          {guides.length === 0 && <p className="text-slate-400">Aucun parcours. Importez un fichier (GPX, KML, TCX ou GeoJSON), tracez-en un avec « Planifier », ou refaites une de vos sorties.</p>}
          <ul className="space-y-1.5">
            {guides.map((g) => (
              <li key={g.id} className="flex items-stretch gap-2">
                <button type="button" aria-pressed={guideId === g.id} onClick={() => setGuideId(g.id)} className={`flex-1 min-h-[44px] text-left rounded-xl border px-3 py-2 ${guideId === g.id ? 'border-pink-400 bg-pink-400/10 text-slate-100' : 'border-slate-700 text-slate-300'}`}>
                  <span className="block font-semibold">{g.name}</span>
                  <span className="block text-slate-400">{g.distanceKm} km{g.gainM != null ? ` · +${Math.round(g.gainM)} m` : ' · dénivelé indisponible'} · ajouté le {g.addedAt}</span>
                </button>
                <button type="button" onClick={() => remove(g.id)} aria-label={`Supprimer le parcours ${g.name}`} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-400"><Trash2 className="w-4 h-4" /></button>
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
                {gpsActivities.slice(0, 40).map((a) => <option key={a.id} value={a.id}>{a.date.slice(0, 10)} · {a.title} · {a.distanceKm} km</option>)}
              </select>
            </label>
          )}
          {msg && <p role="status" className="text-slate-300">{msg}</p>}
        </section>
      )}
    </div>
  );
}
