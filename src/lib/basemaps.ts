// Fonds de carte : en France le plan et la photo de l'IGN, ailleurs un plan OpenStreetMap (OpenFreeMap) et un satellite.
// Le choix « Plan » ou « Photo » reste celui de l'utilisateur ; seul le fournisseur change selon l'endroit.
// shortcut: la frontière est un contour grossier (quelques km d'écart près des limites) ; l'utilisateur peut toujours
// choisir un autre fond. Testé par src/tests/basemaps.test.ts.

export type BaseLayerId = 'ign' | 'ortho' | 'satellite' | 'etatmajor' | 'ortho1950';
/** Plans vectoriels : dessinés par le téléphone, donc nets à tous les zooms. Monde : OpenFreeMap ; `ignhd` : Plan IGN. */
type VectorBase = 'ignhd' | 'monde' | 'clair' | 'classique';
export type MapBase = BaseLayerId | VectorBase;
/** « Plan » et « Photo » changent de fournisseur selon le lieu ; les autres choix sont fixes. */
export type BaseChoice = 'plan' | 'planhd' | 'photo' | 'clair' | 'classique' | 'etatmajor' | 'photo1950';

// Géoplateforme IGN : WMTS public sans clé (France + DOM), tuiles en Web Mercator (PM)
const IGN_WMTS = (layer: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${format}`;

export const TILE_LAYERS: Record<BaseLayerId, { label: string; url: string; attribution: string; maxzoom?: number }> = {
  ign: { label: 'Plan IGN', url: IGN_WMTS('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), attribution: '© IGN – Géoplateforme' },
  ortho: { label: 'Photo IGN', url: IGN_WMTS('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), attribution: '© IGN – Géoplateforme' },
  etatmajor: { label: 'Carte d’état-major (1820-1866)', url: IGN_WMTS('GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40', 'image/jpeg'), attribution: '© IGN – Géoplateforme', maxzoom: 15 },
  ortho1950: { label: 'Photos aériennes (1950-1965)', url: IGN_WMTS('ORTHOIMAGERY.ORTHOPHOTOS.1950-1965', 'image/png'), attribution: '© IGN – Géoplateforme', maxzoom: 17 },
  satellite: {
    label: 'Satellite (monde)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri'
  }
};

// Plan du monde : tuiles vectorielles OpenFreeMap (données OpenStreetMap), sans clé. Le serveur public d'OpenStreetMap n'est
// pas utilisé : sa politique d'usage exclut les applis distribuées.
export const WORLD_PLAN = { label: 'Plan OpenStreetMap (monde)', style: 'https://tiles.openfreemap.org/styles/liberty' };

/** Plans vectoriels : le Plan IGN officiel (style « standard »), et ceux d'OpenFreeMap (plus sobre pour lire une trace, ou plus détaillé). */
export const VECTOR_STYLES: Record<VectorBase, { label: string; style: string }> = {
  ignhd: { label: 'Plan IGN HD', style: 'https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json' },
  monde: WORLD_PLAN,
  clair: { label: 'Plan clair (monde)', style: 'https://tiles.openfreemap.org/styles/positron' },
  classique: { label: 'Plan classique (monde)', style: 'https://tiles.openfreemap.org/styles/bright' }
};

export const BASE_LABEL: Record<MapBase, string> = {
  ign: TILE_LAYERS.ign.label, ortho: TILE_LAYERS.ortho.label, satellite: TILE_LAYERS.satellite.label, etatmajor: TILE_LAYERS.etatmajor.label, ortho1950: TILE_LAYERS.ortho1950.label,
  ignhd: VECTOR_STYLES.ignhd.label, monde: WORLD_PLAN.label, clair: VECTOR_STYLES.clair.label, classique: VECTOR_STYLES.classique.label
};

/** Fond raster (tuiles images), ou null pour un plan vectoriel. */
export const rasterOf = (b: MapBase) => (b in TILE_LAYERS ? TILE_LAYERS[b as BaseLayerId] : null);
/** Style d'un plan vectoriel. */
export const styleOf = (b: MapBase) => VECTOR_STYLES[b as VectorBase]?.style ?? WORLD_PLAN.style;
/** Réglages de carte propres au Plan IGN HD : son style ne cite pas la source, et ses tuiles s'arrêtent au zoom 18 (carte vide au-delà). */
/** Boutons de la carte lus par TalkBack : MapLibre les annonce en anglais par défaut. */
export const MAP_LOCALE = { 'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + molette pour zoomer', 'CooperativeGesturesHandler.MacHelpText': '⌘ + molette pour zoomer', 'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte', 'AttributionControl.ToggleAttribution': 'Sources de la carte', 'LogoControl.Title': 'Logo MapLibre', 'Map.Title': 'Carte', 'Marker.Title': 'Repère', 'NavigationControl.ResetBearing': 'Remettre le nord en haut', 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer', 'Popup.Close': 'Fermer' };
export const mapOptionsOf = (b: MapBase) => ({ locale: MAP_LOCALE, ...(b === 'ignhd' ? { maxZoom: 18.9, attributionControl: { customAttribution: '© IGN – Géoplateforme' } } : {}) });
/** L'erreur de carte vient-elle du fond (et non d'une couche posée dessus ou du relief) ? */
export const isBaseError = (b: MapBase, sourceId?: string) => (rasterOf(b) ? sourceId === 'baseRaster' : !/^(ov-|terrainDem|hillshadeDem)/.test(sourceId ?? ''));
/** Plans (par opposition aux photos) : l'ombrage du relief s'y ajoute. */
export const isPlan = (b: MapBase) => b === 'ign' || b === 'ignhd' || b === 'monde' || b === 'clair' || b === 'classique' || b === 'etatmajor';

// [longitude, latitude], France métropolitaine (contour simplifié), puis Corse et outre-mer en rectangles
const MAINLAND: [number, number][] = [
  [2.55, 51.1], [3.3, 50.5], [4.2, 50.0], [4.9, 50.15], [5.5, 49.55], [6.4, 49.45], [8.2, 49.0], [7.8, 48.2], [7.55, 47.58],
  [6.9, 47.35], [6.1, 46.45], [6.8, 46.35], [7.05, 45.95], [7.15, 45.5], [6.95, 45.15], [7.05, 44.6], [7.3, 44.2], [7.55, 43.78],
  [6.0, 43.0], [4.5, 43.4], [3.0, 42.4], [1.7, 42.45], [0.65, 42.7], [-0.5, 42.8], [-1.8, 43.3], [-1.6, 44.0], [-1.25, 45.5],
  [-1.2, 46.2], [-2.3, 47.2], [-4.8, 47.9], [-4.8, 48.4], [-3.0, 48.9], [-1.6, 48.7], [-1.9, 49.7], [0.1, 49.4], [1.5, 50.1], [1.6, 50.9]
];
// [latMin, latMax, lonMin, lonMax]
const BOXES: [number, number, number, number][] = [
  [41.3, 43.1, 8.5, 9.6],       // Corse
  [15.8, 16.6, -61.9, -60.9],   // Guadeloupe
  [14.3, 14.95, -61.3, -60.7],  // Martinique
  [2.0, 6.0, -54.7, -51.5],     // Guyane
  [-21.5, -20.8, 55.1, 55.9],   // La Réunion
  [-13.1, -12.5, 44.9, 45.4]    // Mayotte
];

function inPolygon(lon: number, lat: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inFrance(lat: number, lon: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  return inPolygon(lon, lat, MAINLAND) || BOXES.some(([a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d);
}

export const BASE_CHOICES: { id: BaseChoice; label: string; franceOnly: boolean }[] = [
  { id: 'plan', label: 'Plan', franceOnly: false },
  { id: 'planhd', label: 'Plan IGN HD', franceOnly: true },
  { id: 'photo', label: 'Photo', franceOnly: false },
  { id: 'clair', label: 'Plan clair', franceOnly: false },
  { id: 'classique', label: 'Plan classique', franceOnly: false },
  { id: 'etatmajor', label: 'État-major 1820-66', franceOnly: true },
  { id: 'photo1950', label: 'Photos 1950-65', franceOnly: true }
];
/** Choix proposés à cet endroit : le Plan IGN HD et les fonds historiques de l'IGN n'existent qu'en France. */
export const choicesAt = (lat: number, lon: number) => BASE_CHOICES.filter((c) => !c.franceOnly || inFrance(lat, lon));

/** Choix → fournisseur. Hors de France, un fond de l'IGN retombe sur le plan ou le satellite du monde. */
export function resolveBase(choice: BaseChoice, lat: number, lon: number): MapBase {
  const fr = inFrance(lat, lon);
  if (choice === 'clair' || choice === 'classique') return choice;
  if (choice === 'planhd') return fr ? 'ignhd' : 'monde';
  if (choice === 'etatmajor') return fr ? 'etatmajor' : 'monde';
  if (choice === 'photo1950') return fr ? 'ortho1950' : 'satellite';
  return choice === 'plan' ? (fr ? 'ign' : 'monde') : fr ? 'ortho' : 'satellite';
}

const BASE_KEY = 'altyo.map.base.v1';
/** Fond choisi : le même sur toutes les cartes, conservé d'une visite à l'autre. */
export function loadBaseChoice(): BaseChoice {
  try { const v = localStorage.getItem(BASE_KEY); return BASE_CHOICES.some((c) => c.id === v) ? (v as BaseChoice) : 'plan'; } catch { return 'plan'; }
}
export const saveBaseChoice = (c: BaseChoice) => { try { localStorage.setItem(BASE_KEY, c); } catch { /* non conservé */ } };
