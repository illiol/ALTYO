// Chiffres d'une sortie calculés sur sa trace, par tronçons de 100 m : le GPS seul est trop bruité point par point. Testé par src/tests/outingStats.test.ts.
import type { ActivityRecord } from '../types/altyo';
import { hasAltitude } from './elevation';
import { haversineKm } from './gpxParser';

const PIECE_KM = 0.1;
export const FLAT_PCT = 3;      // plat : entre −3 % et +3 %
const FLAT_MIN_KM = 0.5;        // en dessous, la moyenne ne dirait rien
const STOPPED_KMH = 1;          // plus lent : à l'arrêt

export interface OutingStats {
  flatKmh: number | null; // null : pas d'heures, pas d'altitude ou moins de 500 m de plat
  flatKm: number;
  fastestKmh: number | null; // meilleur tronçon de 100 m
  movingSec: number | null;
  stoppedSec: number | null;
}

export function outingStats(a: ActivityRecord): OutingStats {
  const none: OutingStats = { flatKmh: null, flatKm: 0, fastestKmh: null, movingSec: null, stoppedSec: null };
  const pts = a.points;
  if (pts.length < 2 || !pts.every((p) => p.time)) return none;
  const alt = hasAltitude(a), t = pts.map((p) => Date.parse(p.time!));
  let flatKm = 0, flatH = 0, best = 0, moving = 0, stopped = 0;
  let from = 0, km = 0, h = 0;
  for (let i = 1; i < pts.length; i++) {
    const pause = pts[i].pausedMs ?? 0, d = pause ? 0 : haversineKm(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon), sec = Math.max(0, (t[i] - t[i - 1] - pause) / 1000);
    if (sec > 0 && d / (sec / 3600) >= STOPPED_KMH) { moving += sec; km += d; h += sec / 3600; } else stopped += sec;
    if (km < PIECE_KM) continue;
    const kmh = km / h;
    if (kmh > best) best = kmh;
    if (alt && Math.abs((pts[i].ele - pts[from].ele) / (km * 10)) <= FLAT_PCT) { flatKm += km; flatH += h; }
    from = i; km = 0; h = 0;
  }
  if (!moving) return none;
  return { flatKmh: flatKm >= FLAT_MIN_KM ? flatKm / flatH : null, flatKm, fastestKmh: best || null, movingSec: Math.round(moving), stoppedSec: Math.round(stopped) };
}

/** Chiffres propres à la montre (résumé du fichier FIT), gardés tels quels : [champ du fichier, libellé, unité, facteur, décimales]. */
export const WATCH_FIELDS: [string, string, string, number, number][] = [
  ['enhanced_max_speed', 'Vitesse maximale', 'km/h', 3.6, 1],
  ['total_moving_time', 'Temps en mouvement', 'min', 1 / 60, 0],
  ['total_elapsed_time', 'Temps total, pauses comprises', 'min', 1 / 60, 0],
  ['min_heart_rate', 'FC la plus basse', 'bpm', 1, 0],
  ['max_cadence', 'Cadence maximale', '', 1, 0],
  ['avg_step_length', 'Longueur de foulée', 'cm', 0.1, 0],
  ['avg_vertical_oscillation', 'Oscillation verticale', 'cm', 0.1, 1],
  ['avg_vertical_ratio', 'Rapport vertical', '%', 1, 1],
  ['avg_stance_time', 'Temps de contact au sol', 'ms', 1, 0],
  ['max_power', 'Puissance maximale', 'W', 1, 0],
  ['normalized_power', 'Puissance normalisée', 'W', 1, 0],
  ['training_stress_score', 'Score de stress (TSS)', '', 1, 0],
  ['enhanced_avg_respiration_rate', 'Respiration moyenne', 'par min', 1, 0],
  ['avg_temperature', 'Température moyenne', '°C', 1, 0],
  ['max_temperature', 'Température maximale', '°C', 1, 0]
];

export function watchFields(session: Record<string, unknown>): Record<string, number> | undefined {
  const s: Record<string, unknown> = { ...session, enhanced_max_speed: session.enhanced_max_speed ?? session.max_speed, enhanced_avg_respiration_rate: session.enhanced_avg_respiration_rate ?? session.avg_respiration_rate };
  const kept = WATCH_FIELDS.flatMap(([k]) => { const v = s[k]; return typeof v === 'number' && Number.isFinite(v) && (v > 0 || /temperature/.test(k)) ? [[k, v] as const] : []; });
  return kept.length ? Object.fromEntries(kept) : undefined;
}
