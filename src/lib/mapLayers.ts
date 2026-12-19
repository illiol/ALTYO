// Calques analytiques de la carte : position du soleil (ombrage du relief selon date et heure), tranches de pente,
// points d'intérêt. Pur et testé (src/tests/mapLayers.test.ts). Les pentes et l'ombrage sont INDICATIFS : ils ne
// remplacent pas une évaluation sur le terrain (neige, avalanche, météo).

export type PoiType = 'sommet' | 'col' | 'refuge' | 'eau' | 'ravitaillement' | 'barriere' | 'danger' | 'autre';
export const POI_LABEL: Record<PoiType, string> = {
  sommet: 'Sommet', col: 'Col', refuge: 'Refuge', eau: 'Point d’eau', ravitaillement: 'Ravitaillement', barriere: 'Barrière horaire', danger: 'Zone de danger', autre: 'Autre point'
};

/** Point d'intérêt : toujours avec sa source et sa date de saisie ; rien n'est importé d'une base externe. */
export interface PointOfInterest {
  id: string;
  name: string;
  type: PoiType;
  lat: number;
  lon: number;
  note?: string;
  source: string;      // « Saisie ALTYO » ou « GPX course : <nom> »
  date: string | null; // date de saisie (AAAA-MM-JJ) ; null pour un point issu d'un GPX sans date
}

/** Type de point d'un GPX (balise <type> ou <sym>) → type ALTYO ; null si non reconnu (l'appelant choisit alors « autre »). */
export function poiTypeFromText(text: string | null | undefined): PoiType | null {
  const t = (text ?? '').toLowerCase();
  if (/barri[eè]re|cut.?off|time limit/.test(t)) return 'barriere';
  if (/ravit|aid|food|drink|refreshment/.test(t)) return 'ravitaillement';
  if (/refuge|hut|shelter|cabin/.test(t)) return 'refuge';
  if (/eau|water|spring|fountain|source/.test(t)) return 'eau';
  if (/col\b|pass|saddle/.test(t)) return 'col';
  if (/sommet|summit|peak|top/.test(t)) return 'sommet';
  if (/danger|warning|hazard/.test(t)) return 'danger';
  return null;
}

// --- Position du soleil (algorithme astronomique simplifié, précision ~0,5°) ---------------------------------------

export function sunPosition(date: Date, latDeg: number, lonDeg: number): { azimuthDeg: number; altitudeDeg: number } {
  const rad = Math.PI / 180;
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const mod = (x: number, m: number) => ((x % m) + m) % m;
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = mod(357.528 + 0.9856003 * n, 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const lst = mod(280.46061837 + 360.98564736629 * n + lonDeg, 360) * rad;
  const ha = lst - ra;
  const lat = latDeg * rad;
  const altitude = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const azimuth = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + Math.PI; // depuis le nord, vers l'est
  return { azimuthDeg: Math.round(mod(azimuth / rad, 360) * 10) / 10, altitudeDeg: Math.round((altitude / rad) * 10) / 10 };
}

// --- Tranches de pente ----------------------------------------------------------------------------------------------

export type SlopeBands = [number, number, number];
export const DEFAULT_SLOPE_BANDS: SlopeBands = [10, 20, 30];

/** Seuils valides : trois nombres positifs strictement croissants ; sinon on retombe sur 10 / 20 / 30 %. */
export function sanitizeBands(b: number[]): SlopeBands {
  const ok = b.length === 3 && b.every((v) => Number.isFinite(v) && v > 0) && b[0] < b[1] && b[1] < b[2];
  return ok ? [b[0], b[1], b[2]] : DEFAULT_SLOPE_BANDS;
}

/** Couleur selon |pente| : sous le 1er seuil vert, puis jaune, orange, rouge au-delà du 3e. */
export function slopeBandColor(slopePct: number, bands: SlopeBands = DEFAULT_SLOPE_BANDS): string {
  const a = Math.abs(slopePct);
  return a < bands[0] ? '#00D2FF' : a < bands[1] ? '#FF9500' : a < bands[2] ? '#FF6B00' : '#ef4444';
}

/** Couleur d'un point remarquable (pastille sur la carte et carte de partage). */
export const POI_COLOR: Record<PoiType, string> = {
  sommet: '#2563EB', col: '#2563EB', refuge: '#F59E0B', eau: '#38BDF8', ravitaillement: '#F97316', barriere: '#A855F7', danger: '#EF4444', autre: '#64748B'
};
