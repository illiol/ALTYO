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
function resample(a: ActivityRecord): LonLat[] {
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

const cellOf = (c: LonLat): [number, number] => [Math.floor(c[0] / CELL_DEG), Math.floor(c[1] / CELL_DEG)];
// clé numérique (plus rapide qu’une chaîne sur des millions de points) ; x ∈ ±670 000, y ∈ ±340 000
const key = (x: number, y: number) => (x + 1e6) * 4e6 + (y + 1e6);
export const levelOf = (n: number): 1 | 2 | 3 | 4 => (n <= 1 ? 1 : n === 2 ? 2 : n <= 5 ? 3 : 4);

export interface HeatFeature { type: 'Feature'; properties: { lvl: number }; geometry: { type: 'LineString'; coordinates: LonLat[] } }
export interface HeatResult {
  features: HeatFeature[]; maxPasses: number; used: number; capped: boolean;
  bounds: [[number, number], [number, number]] | null; // [[ouest, sud], [est, nord]]
}

export function buildHeat(acts: ActivityRecord[]): HeatResult {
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
  const features: HeatFeature[] = [];
  let maxPasses = 0, w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const line of lines) {
    let run: LonLat[] = [], lvl = 0;
    const flush = () => { if (run.length >= 2) features.push({ type: 'Feature', properties: { lvl }, geometry: { type: 'LineString', coordinates: run } }); };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const cnt = counts.get(key(...cellOf(c))) ?? 1;
      if (cnt > maxPasses) maxPasses = cnt;
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]);
      const l = levelOf(cnt);
      if (l !== lvl) { const last = run[run.length - 1]; flush(); run = last ? [last] : []; lvl = l; }
      run.push(c);
    }
    flush();
  }
  return { features, maxPasses, used: used.length, capped: all.length > used.length, bounds: used.length ? [[w, s], [e, n]] : null };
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
