// Replay « fantôme » : rejouer une ancienne sortie sur le même parcours et mesurer l'écart de temps.
// Garde-fous (aucune donnée inventée) : les deux sorties doivent avoir de vraies heures GPS sur chaque point et suivre le même
// chemin (départ, arrivée, longueur, écart au tracé). L'écart compare les temps à la MÊME PROPORTION de distance parcourue,
// ce qui reste juste sur une boucle ou un aller-retour. Testé par src/tests/ghost.test.ts.
import type { ActivityRecord, TrackPoint } from '../types/altyo';
import { haversineKm } from './gpxParser';
import { buildReplaySamples, getSampleAtElapsedMs, nearestSampleIndex, type ReplaySample } from './replay3d';

export const GHOST = { END_TOL_M: 300, LENGTH_TOL: 0.15, MAX_DEV_M: 120, MAX_OFF_SHARE: 0.1 };

/** Chaque point porte une heure valide, croissante, sur au moins une minute. */
export function hasRealTime(points: TrackPoint[]): boolean {
  if (points.length < 2) return false;
  let prev = -Infinity;
  for (const p of points) {
    const t = p.time ? Date.parse(p.time) : NaN;
    if (!Number.isFinite(t) || t < prev) return false;
    prev = t;
  }
  return Date.parse(points[points.length - 1].time as string) - Date.parse(points[0].time as string) >= 60000;
}

const meters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => haversineKm(a.lat, a.lon, b.lat, b.lon) * 1000;

/** null si les deux tracés suivent le même parcours, sinon la raison. */
export function matchRoutes(a: ReplaySample[], b: ReplaySample[]): string | null {
  if (a.length < 2 || b.length < 2) return 'Trace trop courte.';
  const start = meters(a[0], b[0]);
  if (start > GHOST.END_TOL_M) return `Les départs sont à ${Math.round(start)} m l’un de l’autre : ce n’est pas le même parcours.`;
  const end = meters(a[a.length - 1], b[b.length - 1]);
  if (end > GHOST.END_TOL_M) return `Les arrivées sont à ${Math.round(end)} m l’une de l’autre : ce n’est pas le même parcours.`;
  const da = a[a.length - 1].distKm, db = b[b.length - 1].distKm;
  if (!da || !db || Math.abs(db / da - 1) > GHOST.LENGTH_TOL) return `Longueurs trop différentes (${da} km et ${db} km).`;
  const N = 40;
  let off = 0;
  for (let k = 0; k < N; k++) {
    const p = b[Math.round((k * (b.length - 1)) / (N - 1))];
    const i = nearestSampleIndex(a, p.lon, p.lat);
    if (i < 0 || meters(a[i], p) > GHOST.MAX_DEV_M) off++;
  }
  return off / N > GHOST.MAX_OFF_SHARE ? 'Les deux tracés ne suivent pas le même chemin.' : null;
}

export type GhostCheck = { ok: true; samples: ReplaySample[] } | { ok: false; reason: string };

export function evaluateGhost(primary: ActivityRecord, primarySamples: ReplaySample[], other: ActivityRecord): GhostCheck {
  if (primary.id === other.id) return { ok: false, reason: 'Choisissez une autre sortie pour la comparaison.' };
  if (!hasRealTime(primary.points) || !hasRealTime(other.points)) return { ok: false, reason: 'Fantôme indisponible : l’une des sorties n’a pas d’heures GPS sur chaque point.' };
  const samples = buildReplaySamples(other.points, other.durationSec, 900);
  const why = matchRoutes(primarySamples, samples);
  return why ? { ok: false, reason: why } : { ok: true, samples };
}

/** Temps (ms) auquel le fantôme avait parcouru la proportion `f` de sa distance. */
export function timeAtFraction(ghost: ReplaySample[], f: number): number {
  const total = ghost[ghost.length - 1].distKm;
  const target = Math.min(1, Math.max(0, f)) * total;
  let lo = 0, hi = ghost.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (ghost[mid].distKm <= target) lo = mid; else hi = mid;
  }
  const a = ghost[lo], b = ghost[hi];
  return b.distKm === a.distKm ? a.tMs : a.tMs + ((target - a.distKm) / (b.distKm - a.distKm)) * (b.tMs - a.tMs);
}

/** Écart (ms) à l'instant `elapsedMs` : positif = en retard sur le fantôme, négatif = en avance. */
export function gapMs(primary: ReplaySample[], ghost: ReplaySample[], elapsedMs: number): number | null {
  const cur = getSampleAtElapsedMs(primary, elapsedMs);
  const total = primary[primary.length - 1]?.distKm;
  if (!cur || !total) return null;
  return elapsedMs - timeAtFraction(ghost, cur.distKm / total);
}

export function formatGap(ms: number): string {
  const s = Math.round(Math.abs(ms) / 1000);
  if (s === 0) return 'à égalité';
  const t = s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
  return ms > 0 ? `${t} de retard` : `${t} d’avance`;
}
