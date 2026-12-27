// Carte de l'historique : filtres, carte de chaleur (nombre de passages) et chronologie. Calcul pur, local, sans service externe.
// Un « passage » = une sortie différente qui traverse la zone (rester sur place ou repasser pendant la même sortie ne compte pas).
// Testé par src/tests/historyMap.test.ts.
import { fullDate } from './journal';
import type { ActivityRecord, SportId } from '../types/altyo';
import { haversineKm } from './gpxParser';
import { decimateTrackPoints } from './replay3d';

export const CELL_DEG = 0.00027; // ≈ 30 m
export const MAX_ACTIVITIES = 800;
const DAY = 86400000;
export const dayNum = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY);
const dayIso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

export interface HistoryFilter { sport: SportId | 'all'; year: number | 'all' }

export const withGps = (acts: ActivityRecord[]) => acts.filter((a) => a.points.length >= 2);
export const availableYears = (acts: ActivityRecord[]) => [...new Set(withGps(acts).map((a) => Number(a.date.slice(0, 4))))].sort((a, b) => b - a);
export const availableSports = (acts: ActivityRecord[]) => [...new Set(withGps(acts).map((a) => a.sport))];
export const filterActivities = (acts: ActivityRecord[], f: HistoryFilter) =>
  withGps(acts).filter((a) => (f.sport === 'all' || a.sport === f.sport) && (f.year === 'all' || Number(a.date.slice(0, 4)) === f.year));

type LonLat = [number, number];
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

/** Trace rééchantillonnée : un point au plus tous les ~25 m (on comble les trous), plafonnée à 3000 points avant comblement. */
export function resample(a: ActivityRecord): LonLat[] {
  const pts = decimateTrackPoints(a.points, 3000);
  const out: LonLat[] = [[r5(pts[0].lon), r5(pts[0].lat)]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    const gap = haversineKm(p.lat, p.lon, q.lat, q.lon) * 1000;
    const n = Math.min(400, Math.ceil(gap / 25));
    for (let k = 1; k <= n; k++) out.push([r5(p.lon + ((q.lon - p.lon) * k) / n), r5(p.lat + ((q.lat - p.lat) * k) / n)]);
  }
  return out;
}

export const cellOf = (c: LonLat): [number, number] => [Math.floor(c[0] / CELL_DEG), Math.floor(c[1] / CELL_DEG)];
// clé numérique (plus rapide qu’une chaîne sur des millions de points) ; x ∈ ±670 000, y ∈ ±340 000
export const key = (x: number, y: number) => (x + 1e6) * 4e6 + (y + 1e6);
export const cellXY = (k: number): [number, number] => [Math.floor(k / 4e6) - 1e6, (k % 4e6) - 1e6];
export const STEPS = [2, 3, 6]; // premiers passages des niveaux 2, 3 et 4
export const levelOf = (n: number, steps = STEPS) => 1 + steps.filter((s) => n >= s).length;
/** Seuils adaptés à l'endroit le plus parcouru (progression géométrique) : avec 200 sorties, tout serait « 6 et plus » autour de chez soi. */
export const stepsFor = (max: number) => (max < 12 ? STEPS : [1, 2, 3].map((i) => Math.round(max ** (i / 4))));

export interface HeatFeature { type: 'Feature'; properties: { lvl: number }; geometry: { type: 'LineString'; coordinates: LonLat[] } }
export interface HeatResult {
  features: HeatFeature[]; maxPasses: number; steps: number[]; used: number; capped: boolean;
  bounds: [[number, number], [number, number]] | null; // [[ouest, sud], [est, nord]]
}

/** Traces découpées par niveau, d'après la valeur de chaque case. `once` : chaque chemin tracé une seule fois. */
export function drawLines(lines: LonLat[][], counts: Map<number, number>, steps: number[], once: boolean): HeatFeature[] {
  const features: HeatFeature[] = [];
  const drawn = new Set<number>();
  for (const line of lines) {
    let run: LonLat[] = [], lvl = 0, over = 2; // over : points de suite déjà tracés ; les 2 premiers font la jonction, sauf au départ
    const flush = () => { if (run.length >= 2) features.push({ type: 'Feature', properties: { lvl }, geometry: { type: 'LineString', coordinates: run } }); };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const cnt = counts.get(key(...cellOf(c))) ?? 1;
      over = once && drawn.has(key(...cellOf(c))) ? over + 1 : 0;
      if (over > 2) { flush(); run = [line[i - 1]]; lvl = 0; continue; }
      const l = levelOf(cnt, steps);
      if (l !== lvl) { const last = run[run.length - 1]; flush(); run = last ? [last] : []; lvl = l; }
      run.push(c);
    }
    flush();
    if (once) for (const c of line) { const [x, y] = cellOf(c); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) drawn.add(key(x + dx, y + dy)); }
  }
  return features;
}

/** `once` (lueur) : seuils adaptés, et chaque chemin tracé une seule fois, sinon les halos translucides s'empilent et deviennent opaques. */
export function buildHeat(acts: ActivityRecord[], once = false): HeatResult {
  const all = withGps(acts).sort((x, y) => y.date.localeCompare(x.date));
  const used = all.slice(0, MAX_ACTIVITIES);
  const lines = used.map(resample);
  const counts = new Map<number, number>();
  for (const line of lines) {
    const seen = new Set<number>();
    let px = NaN, py = NaN;
    for (const c of line) {
      const [cx, cy] = cellOf(c);
      if (cx === px && cy === py) continue; // même cellule que le point précédent : déjà comptée
      px = cx; py = cy;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) seen.add(key(cx + dx, cy + dy)); // tolère le bruit GPS (±30 m)
    }
    for (const k of seen) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let maxPasses = 0;
  for (const line of lines) for (const c of line) maxPasses = Math.max(maxPasses, counts.get(key(...cellOf(c))) ?? 1);
  const steps = once ? stepsFor(maxPasses) : STEPS;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const line of lines) for (const c of line) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); }
  const features = drawLines(lines, counts, steps, once);
  return { features, maxPasses, steps, used: used.length, capped: all.length > used.length, bounds: used.length ? [[w, s], [e, n]] : null };
}

export interface TimelineEntry { id: string; day: number; km: number; gainM: number; coords: LonLat[] }
export interface Timeline { entries: TimelineEntry[]; firstDay: number; lastDay: number }

export function buildTimeline(acts: ActivityRecord[]): Timeline {
  const entries = withGps(acts)
    .map((a) => ({
      id: a.id, day: dayNum(a.date), km: a.distanceKm || 0, gainM: a.elevationGainM || 0,
      coords: decimateTrackPoints(a.points, 400).map((p): LonLat => [r5(p.lon), r5(p.lat)])
    }))
    .sort((x, y) => x.day - y.day);
  return { entries, firstDay: entries[0]?.day ?? 0, lastDay: entries[entries.length - 1]?.day ?? 0 };
}

export function summaryAt(t: Timeline, cursorDay: number) {
  const seen = t.entries.filter((e) => e.day <= cursorDay);
  return { count: seen.length, km: Math.round(seen.reduce((s, e) => s + e.km, 0) * 10) / 10, gainM: Math.round(seen.reduce((s, e) => s + e.gainM, 0)), label: fullDate(dayIso(cursorDay)) };
}

export const timelineGeoJson = (t: Timeline) => ({
  type: 'FeatureCollection' as const,
  features: t.entries.map((e) => ({ type: 'Feature' as const, properties: { day: e.day, id: e.id }, geometry: { type: 'LineString' as const, coordinates: e.coords } }))
});
export const RECENT_DAYS = 30; // une sortie reste « récente » (mise en avant) 30 jours après sa date

/**
 * Sortie dont la trace passe le plus près d'un point touché sur la carte, à moins de `maxKm` (null sinon).
 * Un point sur 4 suffit pour une trace GPS (un point toutes les quelques secondes) ; le dernier est toujours testé.
 */
export function nearestActivity(acts: ActivityRecord[], lon: number, lat: number, maxKm: number): ActivityRecord | null {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  let best: ActivityRecord | null = null, bestD = maxKm * maxKm;
  const test = (a: ActivityRecord, i: number) => {
    const p = a.points[i], dx = (p.lon - lon) * kx, dy = (p.lat - lat) * ky, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = a; }
  };
  for (const a of acts) {
    for (let i = 0; i < a.points.length; i += 4) test(a, i);
    if (a.points.length) test(a, a.points.length - 1);
  }
  return best;
}

// ---------- Hexagones ----------
/** Largeur visée d'un hexagone à l'écran ; au-delà du zoom 14 il ne rétrécit plus (≈ 80 m au sol), sinon l'écart du GPS se verrait. */
const HEX_PX = 24, HEX_ZOOM = { min: 4, max: 14 };
export const hexZoom = (zoom: number) => Math.min(HEX_ZOOM.max, Math.max(HEX_ZOOM.min, Math.round(zoom)));
const toWorld = ([lon, lat]: LonLat): [number, number] => [(lon + 180) / 360, (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2];
const toLonLat = (x: number, y: number): LonLat => [+(x * 360 - 180).toFixed(6), +((Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI).toFixed(6)];
const hexSize = (zoom: number) => HEX_PX / Math.sqrt(3) / (512 * 2 ** zoom); // rayon, en part du monde Mercator

/** Hexagone (pointe en haut) qui contient un point : coordonnées axiales arrondies. */
function hexOf(x: number, y: number, s: number): [number, number] {
  const q = ((Math.sqrt(3) / 3) * x - y / 3) / s, r = ((2 / 3) * y) / s, t = -q - r;
  let a = Math.round(q), b = Math.round(r);
  const dq = Math.abs(a - q), dr = Math.abs(b - r), dt = Math.abs(Math.round(t) - t);
  if (dq > dr && dq > dt) a = -b - Math.round(t); else if (dr > dt) b = -a - Math.round(t);
  return [a, b];
}
const hexesOf = (line: [number, number][], s: number) => { const seen = new Set<number>(); for (const [x, y] of line) seen.add(key(...hexOf(x, y, s))); return seen; };
export const newest = (acts: ActivityRecord[]) => withGps(acts).sort((x, y) => y.date.localeCompare(x.date)).slice(0, MAX_ACTIVITIES);

export interface HexResult { features: { type: 'Feature'; properties: { lvl: number; n: number }; geometry: { type: 'Polygon'; coordinates: LonLat[][] } }[]; maxPasses: number; steps: number[] }

/** Passages par hexagone, au zoom demandé (voir hexZoom). Chaque zoom n'est calculé qu'une fois. */
export function hexHeat(acts: ActivityRecord[]): (zoom: number) => HexResult {
  const lines = newest(acts).map((a) => resample(a).map(toWorld)), cache = new Map<number, HexResult>();
  return (zoom) => {
    const hit = cache.get(zoom);
    if (hit) return hit;
    const s = hexSize(zoom), counts = new Map<number, number>();
    for (const line of lines) for (const k of hexesOf(line, s)) counts.set(k, (counts.get(k) ?? 0) + 1);
    let maxPasses = 0;
    for (const n of counts.values()) maxPasses = Math.max(maxPasses, n);
    const steps = stepsFor(maxPasses), features = [...counts].map(([k, n]) => {
      const [q, r] = cellXY(k), cx = s * Math.sqrt(3) * (q + r / 2), cy = s * 1.5 * r;
      const ring = Array.from({ length: 7 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return toLonLat(cx + 0.93 * s * Math.cos(a), cy + 0.93 * s * Math.sin(a)); });
      return { type: 'Feature' as const, properties: { lvl: levelOf(n, steps), n }, geometry: { type: 'Polygon' as const, coordinates: [ring] } };
    });
    const out = { features, maxPasses, steps };
    cache.set(zoom, out);
    return out;
  };
}

// ---------- Parcours préférés ----------
export interface FavoriteRoute { title: string; count: number; km: number; last: ActivityRecord }
const SAME_ROUTE = 0.6;

/**
 * Parcours refaits au moins deux fois : deux sorties suivent le même quand leurs hexagones (≈ 160 m) se recouvrent à 60 % ou plus,
 * dans n'importe quel sens. Le nom est le titre le plus fréquent (`title`), la sortie gardée est la plus récente.
 */
export function favoriteRoutes(acts: ActivityRecord[], title: (a: ActivityRecord) => string, top = 3): FavoriteRoute[] {
  const s = hexSize(13), groups: { cells: Set<number>; list: ActivityRecord[] }[] = [];
  for (const a of newest(acts)) {
    const cells = hexesOf(resample(a).map(toWorld), s);
    const same = groups.find((g) => {
      const [small, big] = g.cells.size < cells.size ? [g.cells, cells] : [cells, g.cells];
      if (small.size < SAME_ROUTE * big.size) return false;
      let common = 0;
      for (const c of small) if (big.has(c)) common++;
      return common >= SAME_ROUTE * big.size;
    });
    if (same) same.list.push(a); else groups.push({ cells, list: [a] });
  }
  return groups.filter((g) => g.list.length > 1).sort((x, y) => y.list.length - x.list.length).slice(0, top).map(({ list }) => {
    const names = new Map<string, number>();
    for (const a of list) names.set(title(a), (names.get(title(a)) ?? 0) + 1);
    return { title: [...names].sort((x, y) => y[1] - x[1])[0][0], count: list.length, km: list.reduce((t, a) => t + (a.distanceKm || 0), 0) / list.length, last: list[0] };
  });
}
