// Carte du temps v6 : où, à quelle altitude et à quel moment de la journée le temps a passé. Calcul pur et local (src/tests/timeSpent.test.ts).
// Temps = heures de la trace, arrêts compris, pauses de l'enregistreur exclues (comme la durée d'une sortie).
import type { ActivityRecord, TrackPoint } from '../types/altyo';
import { hasAltitude } from './elevation';
import { haversineKm } from './gpxParser';
import { CELL_DEG, cellOf, cellXY, drawLines, key, newest, resample, type HeatFeature } from './historyMap';

const ALT_BIN = 10; // m
const msOf = (p: TrackPoint & { ms?: number }) => p.ms ?? Date.parse(p.time ?? ''); // `ms` : heure déjà lue (historyCalc.ts)
/** cells : secondes par case de 30 m, séparées en matin / après-midi / soir ; alt : secondes par tranche de 10 m. */
export interface TimeSpent { sec: number; altSec: number; skipped: number; acts: ActivityRecord[]; cells: Map<number, [number, number, number]>; alt: Map<number, number> }

export function timeSpent(all: ActivityRecord[]): TimeSpent {
  const out: TimeSpent = { sec: 0, altSec: 0, skipped: 0, acts: [], cells: new Map(), alt: new Map() };
  for (const a of newest(all)) {
    const pts = a.points, n = pts.length, step = Math.ceil(n / 3000), withAlt = hasAltitude(a);
    let p = pts[0], t = msOf(p), paused = 0, total = 0;
    const offset = Number.isNaN(t) ? 0 : new Date(t).getTimezoneOffset() / 60;
    for (let i = 1; i < n; i++) {
      paused += pts[i].pausedMs ?? 0;
      if (i % step && i < n - 1) continue;
      const q = pts[i], t1 = msOf(q), sec = (t1 - t - paused) / 1000;
      if (!(sec > 0)) continue; // heure absente ou en double : le temps revient au segment suivant
      const m = Math.max(1, Math.min(400, Math.ceil((haversineKm(p.lat, p.lon, q.lat, q.lon) * 1000) / 25)));
      const h = (((t / 3600000 - offset) % 24) + 24) % 24, part = h < 12 ? 0 : h < 18 ? 1 : 2;
      for (let k = 1; k <= m; k++) {
        const c = key(...cellOf([p.lon + ((q.lon - p.lon) * k) / m, p.lat + ((q.lat - p.lat) * k) / m]));
        let v = out.cells.get(c);
        if (!v) out.cells.set(c, (v = [0, 0, 0]));
        v[part] += sec / m;
      }
      if (withAlt) { const b = Math.floor((p.ele + q.ele) / 2 / ALT_BIN); out.alt.set(b, (out.alt.get(b) ?? 0) + sec); out.altSec += sec; }
      total += sec; p = q; t = t1; paused = 0;
    }
    if (total) { out.sec += total; out.acts.push(a); } else out.skipped++;
  }
  return out;
}

export interface AltBand { from: number; to: number; sec: number }
/** Tranches d'altitude à bornes rondes, six au plus, de la plus haute à la plus basse. */
export function altitudeBands(alt: Map<number, number>): AltBand[] {
  if (!alt.size) return [];
  let lo = Infinity, hi = -Infinity;
  for (const b of alt.keys()) { lo = Math.min(lo, b * ALT_BIN); hi = Math.max(hi, b * ALT_BIN); }
  const at = (v: number, s: number) => Math.floor(v / s);
  const step = [10, 20, 50, 100, 200, 250, 500, 1000, 2000].find((s) => at(hi, s) - at(lo, s) < 6) ?? 5000, first = at(lo, step);
  const out = Array.from({ length: at(hi, step) - first + 1 }, (_, i) => ({ from: (first + i) * step, to: (first + i + 1) * step, sec: 0 }));
  for (const [b, sec] of alt) out[at(b * ALT_BIN, step) - first].sec += sec;
  return out.reverse();
}

/** Traces dont le niveau (1 à 4) dit le temps passé à cet endroit, par rapport au reste de tes traces. */
export function timeLines(t: TimeSpent): HeatFeature[] {
  const lines = t.acts.map(resample), around = new Map<number, number>();
  for (const line of lines) for (const c of line) {
    const [x, y] = cellOf(c), k = key(x, y);
    if (around.has(k)) continue;
    let s = 0;
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) { const v = t.cells.get(key(x + dx, y + dy)); if (v) s += v[0] + v[1] + v[2]; }
    around.set(k, s);
  }
  const v = [...around.values()].sort((a, b) => a - b), q = (f: number) => v[Math.floor(v.length * f)];
  return drawLines(lines, around, [q(0.3), q(0.6), q(0.85)], true);
}

const CIRCLE_PX = 58, RADII = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
/** Rayon (km) regroupé par un cercle : 500 m, ou plus quand la carte montre une grande zone, pour que les cercles ne se couvrent pas. */
export const circleRadiusKm = (zoom: number, lat: number) => { const need = (CIRCLE_PX * 78.27 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom; return RADII.find((r) => r >= need) ?? RADII[RADII.length - 1]; };

export interface Places { sec: number; parts: [number, number, number]; circles: { lon: number; lat: number; sec: number }[] }
/** Temps passé dans la zone affichée [ouest, sud, est, nord] : total, moments de la journée, et les `max` lieux où il s'est concentré. */
export function placesIn(t: TimeSpent, [w, s, e, n]: [number, number, number, number], radiusKm: number, max = 12): Places {
  const parts: [number, number, number] = [0, 0, 0], circles: Places['circles'] = [];
  let left: { lon: number; lat: number; sec: number }[] = [];
  for (const [k, v] of t.cells) {
    const [x, y] = cellXY(k), lon = (x + 0.5) * CELL_DEG, lat = (y + 0.5) * CELL_DEG;
    if (lon < w || lon > e || lat < s || lat > n) continue;
    for (let i = 0; i < 3; i++) parts[i] += v[i];
    left.push({ lon, lat, sec: v[0] + v[1] + v[2] });
  }
  for (let tries = 0; left.length && circles.length < max && tries < 5 * max; tries++) {
    const c = left.reduce((a, b) => (b.sec > a.sec ? b : a)), kx = 111.32 * Math.cos((c.lat * Math.PI) / 180), far: typeof left = [];
    let sec = 0;
    for (const p of left) { if (((p.lon - c.lon) * kx) ** 2 + ((p.lat - c.lat) * 110.57) ** 2 <= radiusKm ** 2) sec += p.sec; else far.push(p); }
    if (sec >= 60) circles.push({ lon: c.lon, lat: c.lat, sec });
    left = far; // moins d'une minute autour de ce point : pas de cercle, on regarde plus loin
  }
  return { sec: parts[0] + parts[1] + parts[2], parts, circles };
}
