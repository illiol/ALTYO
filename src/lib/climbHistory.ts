// Tes montées : chaque montée refaite garde tous ses passages. Mêmes règles que « La même montée » (climbProgress.ts) : vraies heures, même
// chemin, sans longue pause. Calcul par petits lots, pour ne pas figer l'écran. Testé par src/tests/climbHistory.test.ts.
import type { ActivityRecord } from '../types/altyo';
import { C, meters, nearest, passOf, samplesOf, slopeOnly, type ClimbPass } from './climbProgress';
import type { ReplaySample } from './replay3d';
import { detectClimbs } from './trackInsights';

export interface RepeatedClimb { id: string; gainM: number; km: number; slopePct: number; line: [number, number][]; passes: ClimbPass[] } // passages du plus récent au plus ancien
export const HISTORY_MAX = 400; // sorties lues, les plus récentes
const FOOT = ['running', 'trail', 'hiking'];
/** À pied, à vélo, à ski : trois historiques différents pour la même pente. */
const familyOf = (s: string) => (FOOT.includes(s) ? 'pied' : ['road_cycling', 'gravel', 'mtb'].includes(s) ? 'velo' : s);

interface Found { a: ActivityRecord; part: ReplaySample[]; pass: ClimbPass }
const cache = new WeakMap<object, Found[]>();
/** Montées chronométrables d'une sortie. */
function climbsOf(a: ActivityRecord): Found[] {
  const known = cache.get(a.points);
  if (known) return known;
  const v = samplesOf(a);
  const out = detectClimbs(v, 'montee', C.GAIN_M).flatMap((c) => { const part = slopeOnly(v.slice(c.startIdx, c.endIdx + 1)), pass = passOf(a, part); return pass ? [{ a, part, pass }] : []; });
  cache.set(a.points, out);
  return out;
}

const len = (v: ReplaySample[]) => v[v.length - 1].distKm - v[0].distKm;
function same(x: ReplaySample[], y: ReplaySample[]): boolean {
  if (Math.abs(len(x) / len(y) - 1) > C.LEN_TOL || meters(x[0], y[0]) > C.NEAR_M * 2 || meters(x[x.length - 1], y[y.length - 1]) > C.NEAR_M * 2) return false;
  return [0.25, 0.5, 0.75].every((f) => { const p = y[Math.floor((y.length - 1) * f)]; return meters(nearest(x, p), p) <= C.NEAR_M * 2; });
}

/** Regroupe les montées refaites au moins deux fois, les plus fréquentes d'abord. */
export function groupClimbs(found: Found[]): RepeatedClimb[] {
  const groups: Found[][] = [];
  for (const f of found) {
    const g = groups.find((x) => familyOf(x[0].a.sport) === familyOf(f.a.sport) && same(x[0].part, f.part));
    if (g) g.push(f); else groups.push([f]);
  }
  return groups.filter((g) => g.length > 1).map((g) => {
    const p = g[0].part, gainM = Math.round(p[p.length - 1].ele - p[0].ele), km = len(p), step = Math.max(1, Math.ceil(p.length / 150));
    return { id: `${g[0].a.id}:${p[0].index}`, gainM, km, slopePct: gainM / km / 10, line: p.filter((_, i) => i % step === 0 || i === p.length - 1).map((s) => [s.lon, s.lat] as [number, number]), passes: g.map((f) => f.pass) };
  }).sort((a, b) => b.passes.length - a.passes.length || b.gainM - a.gainM);
}

/** Lit les sorties par lots de 12 et rend la main à l'écran entre deux. `stop()` abandonne. */
export async function climbHistory(activities: ActivityRecord[], onProgress: (done: number, total: number) => void = () => {}, stop: () => boolean = () => false): Promise<RepeatedClimb[]> {
  const list = activities.filter((a) => a.points.length > 1 && a.source !== 'demo').sort((a, b) => b.date.localeCompare(a.date)).slice(0, HISTORY_MAX), found: Found[] = [];
  for (let i = 0; i < list.length && !stop(); i++) {
    found.push(...climbsOf(list[i]));
    if (i % 12 === 11) { onProgress(i + 1, list.length); await new Promise((r) => setTimeout(r)); }
  }
  return groupClimbs(found);
}
