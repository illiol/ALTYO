import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { AltyoMapMode, MapLayerVariant } from '../../types/altyoMap';
import { MAP_LOCALE, TILE_LAYERS, inFrance } from '../../lib/basemaps';
import { OVERLAYS } from '../../lib/mapOverlays';
import { enableTerrain, ensureTileProtocol, tileSrc } from '../../lib/mapProtocol';
import { mapColor } from '../../lib/theme';
import { reliefSaved } from '../../lib/offlineTiles';
import { DEM_URL, DEM_ZMAX } from '../../lib/routePlanner';
import { POI_COLOR, POI_LABEL, poiLetter, type PoiType } from '../../lib/mapLayers';

type LngLat = [number, number];
export interface AltyoMapHandle {
  /** Déplace le curseur sans repasser par React (appelé à chaque mouvement du doigt). */
  setCursor(lng: number, lat: number): void;
  setRoute(coords: LngLat[]): void;
  fit(coords?: LngLat[], padding?: number | maplibregl.PaddingOptions, duration?: number): void;
  easeTo(o: maplibregl.EaseToOptions): void;
  getMap(): maplibregl.Map | null;
}
interface Props {
  mode: AltyoMapMode;
  variant: MapLayerVariant;
  route: LngLat[];
  center?: LngLat;
  terrain3d: boolean;
  exaggeration?: number;
  routeColor?: string;
  /** Contours IGN gravés (maquette) ; ignorés hors de France. */
  contours?: boolean;
  fitOnRoute?: boolean;
  /** Change quand une autre trace est choisie : la carte la recadre. */
  fitKey?: string;
  onTerrainFallback?: (message: string) => void;
  /** Points remarquables posés sur la carte (pastilles) ; au plus 200 sont dessinés. */
  pois?: { id: string; name: string; type: PoiType; lat: number; lon: number }[];
  /** Couleur de chaque morceau de la trace, du point i au point i + 1 ; absente : une seule couleur. */
  colors?: string[];
  /** Autres tracés, fins, sous la trace (montées refaites). */
  others?: LngLat[][];
  /** `fixe` : image de carte, sans geste ; `page` : deux doigts pour la déplacer, un doigt fait défiler la page. */
  gestures?: 'fixe' | 'page';
  onMapClick?: (lng: number, lat: number) => void;
  /** Pour exporter une image de la carte (coûteux : seulement pour la carte de partage). */
  preserveDrawingBuffer?: boolean;
  pixelRatio?: number;
  /** false : pas de bandeau d'attribution MapLibre (la carte de partage écrit elle-même les mentions sur l'image). */
  attribution?: boolean;
  pitch?: number;
  bearing?: number;
  className?: string;
  ariaLabel: string;
}

const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const line = (c: LngLat[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });
/** Trace en morceaux d'une même couleur. */
function routeData(c: LngLat[], colors?: string[]) {
  if (c.length < 2) return EMPTY;
  if (!colors || colors.length < c.length - 1) return line(c);
  const features: object[] = [];
  for (let i = 0, from = 0; i < c.length - 1; i++) if (i === c.length - 2 || colors[i + 1] !== colors[i]) { features.push({ type: 'Feature', properties: { c: colors[i] }, geometry: { type: 'LineString', coordinates: c.slice(from, i + 2) } }); from = i + 1; }
  return { type: 'FeatureCollection', features } as any;
}
const lineColor = (base: string) => ['coalesce', ['get', 'c'], base] as unknown as string;
const linesData = (l: LngLat[][] = []) => ({ type: 'FeatureCollection' as const, features: l.filter((c) => c.length > 1).map(line) });
const point = (c: LngLat | null) => (c ? { type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: c } } : EMPTY);
const DEM_ATTR = 'Relief : Mapzen / AWS Terrain Tiles';
const dem = () => ({ type: 'raster-dem' as const, tiles: [tileSrc(DEM_URL)], encoding: 'terrarium' as const, tileSize: 256, maxzoom: DEM_ZMAX, attribution: DEM_ATTR });
const CONTOURS = OVERLAYS.find((o) => o.id === 'courbes')!;
const ROUTE_COLOR: Record<MapLayerVariant, string> = { TOPO_DARK: '#00D2FF', SATELLITE: '#FFD400', IGN_SCAN25: '#2563EB', CLAY_3D: '#2563EB' };
/** Fond sombre : la couleur de tracé du template v6. Sur un fond clair, le bleu habituel reste le plus lisible. */
const routeColor = (v: MapLayerVariant) => (v === 'TOPO_DARK' ? mapColor('--trace', ROUTE_COLOR[v]) : ROUTE_COLOR[v]);
export const CLAY_COLOR = '#2563EB';

/** Style de fond d'une variante. Toujours en tuiles raster : elles passent toutes par le cache hors ligne et se foncent sans fournisseur de plus. */
export function styleFor(variant: MapLayerVariant, c: LngLat, contours: boolean): maplibregl.StyleSpecification {
  const fr = inFrance(c[1], c[0]);
  if (variant === 'CLAY_3D') {
    const shade = (id: string, dir: number, ex: number, shadow: string, accent: string) => ({ id, type: 'hillshade' as const, source: id, paint: { 'hillshade-illumination-direction': dir, 'hillshade-illumination-anchor': 'map' as const, 'hillshade-exaggeration': ex, 'hillshade-shadow-color': shadow, 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': accent } });
    const sources: Record<string, any> = { 'clay-nw': dem(), 'clay-ne': dem(), 'clay-s': dem() }; // une source par éclairage : sinon les couches se partagent la même tuile ombrée
    const layers: any[] = [{ id: 'clay-bg', type: 'background', paint: { 'background-color': '#E9E3D5' } }, shade('clay-nw', 315, 0.6, '#6E6551', '#BDB39D'), shade('clay-ne', 45, 0.3, '#8A806B', '#CFC6B1'), shade('clay-s', 180, 0.22, '#9B917B', '#D9D0BC')];
    if (fr && contours) {
      sources['clay-contours'] = { type: 'raster', tiles: [tileSrc(CONTOURS.url!)], tileSize: 256, maxzoom: 17, attribution: CONTOURS.attribution };
      layers.push({ id: 'clay-contours', type: 'raster', source: 'clay-contours', paint: { 'raster-opacity': 0.5, 'raster-saturation': -1, 'raster-brightness-max': 0.55 } });
    }
    return { version: 8, sources, layers };
  }
  const id = variant === 'SATELLITE' ? (fr ? 'ortho' : 'satellite') : fr ? 'ign' : 'satellite'; // IGN_SCAN25 = Plan IGN v2 ; hors de France, le satellite
  const t = TILE_LAYERS[id];
  const dark = variant === 'TOPO_DARK';
  return { version: 8, sources: { 'altyo-base': { type: 'raster', tiles: [tileSrc(t.url)], tileSize: 256, attribution: t.attribution, ...(t.maxzoom ? { maxzoom: t.maxzoom } : {}) } }, layers: [{ id: 'altyo-base', type: 'raster', source: 'altyo-base', paint: dark ? { 'raster-brightness-max': 0.42, 'raster-saturation': -0.55, 'raster-contrast': 0.25 } : {} }] };
}

/** La seule carte d'ALTYO pour le live, l'analyse et l'exploration : le style change, l'instance, la trace et le curseur restent. */
export const AltyoMapCanvas = forwardRef<AltyoMapHandle, Props>(function AltyoMapCanvas(props, ref) {
  const box = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const routeRef = useRef<LngLat[]>(props.route);
  const cursorRef = useRef<LngLat | null>(null);
  const raf = useRef(0);
  const demErrors = useRef(0);
  const fitted = useRef(false);
  const [unavailable, setUnavailable] = useState('');

  const applyTerrain = () => {
    const map = mapRef.current;
    if (!map || !map.getSource('altyo-dem')) return;
    const wanted = () => (latest.current.terrain3d && demErrors.current < 3 ? { source: 'altyo-dem', exaggeration: latest.current.exaggeration ?? 1.4 } : null);
    if (wanted()) enableTerrain(map, wanted);
    else map.setTerrain(null);
  };
  const flat = (message: string) => {
    const map = mapRef.current;
    if (!map) return;
    map.setTerrain(null);
    map.easeTo({ pitch: 0, duration: 300 });
    latest.current.onTerrainFallback?.(message);
  };

  // Réinjecté à chaque (re)chargement de style : un setStyle efface tout ce qui n'est pas dans le style lui-même
  const inject = () => {
    const map = mapRef.current;
    if (!map) return;
    const p = latest.current;
    demErrors.current = 0;
    if (!map.getSource('altyo-dem')) map.addSource('altyo-dem', dem());
    if (!map.getSource('altyo-others')) {
      map.addSource('altyo-others', { type: 'geojson', data: linesData(p.others) });
      map.addLayer({ id: 'altyo-others', type: 'line', source: 'altyo-others', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2563EB', 'line-width': 4, 'line-opacity': 0.8 } });
    }
    if (!map.getSource('altyo-route')) {
      map.addSource('altyo-route', { type: 'geojson', data: routeData(routeRef.current, p.colors) });
      map.addLayer({ id: 'altyo-route-casing', type: 'line', source: 'altyo-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 } });
      map.addLayer({ id: 'altyo-route-line', type: 'line', source: 'altyo-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': lineColor(p.routeColor ?? routeColor(p.variant)), 'line-width': 4.5 } });
    }
    if (!map.getSource('altyo-cursor')) {
      map.addSource('altyo-cursor', { type: 'geojson', data: point(cursorRef.current) });
      map.addLayer({ id: 'altyo-cursor-halo', type: 'circle', source: 'altyo-cursor', paint: { 'circle-radius': 15, 'circle-color': '#F472B6', 'circle-opacity': 0.3 } });
      map.addLayer({ id: 'altyo-cursor-dot', type: 'circle', source: 'altyo-cursor', paint: { 'circle-radius': 7, 'circle-color': '#F472B6', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2.5 } });
    }
    applyTerrain();
  };

  useImperativeHandle(ref, () => ({
    setCursor(lng, lat) {
      cursorRef.current = [lng, lat];
      if (raf.current) return;
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        (mapRef.current?.getSource('altyo-cursor') as maplibregl.GeoJSONSource | undefined)?.setData(point(cursorRef.current));
      });
    },
    setRoute(coords) {
      routeRef.current = coords;
      (mapRef.current?.getSource('altyo-route') as maplibregl.GeoJSONSource | undefined)?.setData(coords.length > 1 ? line(coords) : EMPTY);
    },
    fit(coords = routeRef.current, padding = 40, duration = 600) {
      if (coords.length < 2 || !mapRef.current) return;
      const lons = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
      mapRef.current.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding, duration, maxZoom: 16 });
    },
    easeTo: (o) => mapRef.current?.easeTo(o),
    getMap: () => mapRef.current
  }));

  // Création unique de la carte
  useEffect(() => {
    if (!box.current) return;
    ensureTileProtocol();
    const p = latest.current;
    const c: LngLat = p.center ?? p.route[0] ?? [6.5, 45];
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({ locale: MAP_LOCALE, interactive: p.gestures !== 'fixe', cooperativeGestures: p.gestures === 'page', container: box.current, style: styleFor(p.variant, c, p.contours ?? true), center: c, zoom: 12, pitch: p.pitch ?? (p.terrain3d ? 60 : 0), bearing: p.bearing ?? 0, maxPitch: 80, ...(p.attribution === false ? { attributionControl: false as const } : {}) /* jamais `undefined` : MapLibre retirerait la mention des sources */, canvasContextAttributes: { preserveDrawingBuffer: !!p.preserveDrawingBuffer }, ...(p.pixelRatio ? { pixelRatio: p.pixelRatio } : {}) });
    } catch (e: any) {
      setUnavailable('Carte indisponible : cet appareil n’a pas pu lancer l’affichage 3D (WebGL). Ferme les autres applis, puis rouvre ALTYO.');
      return;
    }
    mapRef.current = map;
    map.on('style.load', inject);
    map.on('click', (e) => latest.current.onMapClick?.(e.lngLat.lng, e.lngLat.lat));
    map.on('error', (e: any) => {
      if (e?.sourceId === 'altyo-dem' || String(e?.sourceId ?? '').startsWith('clay-')) {
        // relief gardé ici : seules des tuiles du pourtour manquent, il reste affiché
        if (++demErrors.current === 3) { const c = map.getCenter(); reliefSaved(c.lng, c.lat).then((ok) => { if (ok) demErrors.current = 0; else flat('Relief 3D indisponible (tuiles d’altitude absentes du cache et réseau coupé) : la carte reste à plat.'); }); }
      }
    });
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; map.remove(); mapRef.current = null; fitted.current = false; };
  }, []);

  // Changement de fond : même carte, nouveau style (diff:false pour garantir l'événement style.load)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    map.setStyle(styleFor(props.variant, [c.lng, c.lat], props.contours ?? true), { diff: false });
  }, [props.variant, props.contours]);

  // Relief 3D, exagération et inclinaison
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (props.terrain3d) demErrors.current = 0;
    applyTerrain();
    map.easeTo({ pitch: props.pitch ?? (props.terrain3d ? 60 : 0), duration: 400 });
  }, [props.terrain3d, props.exaggeration]);

  useEffect(() => {
    if (props.pitch !== undefined || props.bearing !== undefined) mapRef.current?.jumpTo({ ...(props.pitch !== undefined ? { pitch: props.pitch } : {}), ...(props.bearing !== undefined ? { bearing: props.bearing } : {}) });
  }, [props.pitch, props.bearing]);

  // Pastilles des points remarquables (éléments DOM : elles survivent aux changements de style)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = (props.pois ?? []).slice(0, 200).map((p) => {
      const el = document.createElement('div');
      el.title = `${POI_LABEL[p.type]} : ${p.name}`;
      el.textContent = poiLetter(p.type);
      el.style.cssText = `width:22px;height:22px;border-radius:50%;background:${POI_COLOR[p.type]};border:2px solid #fff;color:#fff;font:700 11px system-ui;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.4)`;
      return new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [props.pois]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer('altyo-route-line')) map.setPaintProperty('altyo-route-line', 'line-color', lineColor(props.routeColor ?? routeColor(props.variant)));
  }, [props.routeColor, props.variant]);

  useEffect(() => { fitted.current = false; }, [props.fitKey]);
  // Trace fournie par le parent ; cadrage une seule fois, quand elle apparaît
  useEffect(() => {
    routeRef.current = props.route;
    (mapRef.current?.getSource('altyo-route') as maplibregl.GeoJSONSource | undefined)?.setData(routeData(props.route, props.colors));
    if (props.fitOnRoute !== false && props.route.length > 1 && !fitted.current && mapRef.current) {
      fitted.current = true;
      const lons = props.route.map((p) => p[0]), lats = props.route.map((p) => p[1]);
      mapRef.current.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, duration: 0, maxZoom: 16 });
    }
  }, [props.route, props.colors, props.fitKey]);

  useEffect(() => { (mapRef.current?.getSource('altyo-others') as maplibregl.GeoJSONSource | undefined)?.setData(linesData(props.others)); }, [props.others]);

  return (
    <div className={props.className}>
      <div ref={box} className="absolute inset-0" role="application" aria-label={props.ariaLabel} />
      {unavailable && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium p-2">{unavailable}</p>}
    </div>
  );
});
