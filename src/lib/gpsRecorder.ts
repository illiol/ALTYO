import { fillAltitudeGaps } from './elevation';
import { ActivityRecord, SportId, TrackPoint } from '../types/altyo';
import { buildActivityFromPoints, haversineKm } from './gpxParser';

// Lot 1.5 : logique d'enregistrement pure (sans GPS ni écran), testée sans téléphone.
export const MAX_ACCURACY_M = 30;     // position précise : toujours gardée
export const COARSE_ACCURACY_M = 100; // jusque-là, position approximative : gardée et marquée quand rien de mieux n'arrive
const COARSE_AFTER_MS = 10_000;
export const SIGNAL_LOST_MS = 30_000;
export const SAVE_EVERY_MS = 30_000;

export interface Fix {
  lat: number;
  lon: number;
  alt: number | null;
  accuracy: number;
  time: number; // ms epoch
}

export interface RecordingDraft {
  userId: string;
  sport: SportId;
  title: string;
  status: 'recording' | 'paused';
  startedAt: number;
  points: TrackPoint[];
  pausedMs: number;
  pausedAt?: number;
  pendingPauseMs?: number; // pause finie, à écrire sur le prochain point
  lastFixAt?: number;
  lastGoodAt?: number; // dernière position précise
  rejected: number;
}

export function startRecording(userId: string, sport: SportId, title: string, now: number): RecordingDraft {
  return { userId, sport, title, status: 'recording', startedAt: now, points: [], pausedMs: 0, rejected: 0 };
}

export function addFix(d: RecordingDraft, fix: Fix): RecordingDraft {
  if (d.status !== 'recording') return d;
  const last = d.points[d.points.length - 1];
  const lastAt = last?.time ? Date.parse(last.time) : null, coarse = fix.accuracy > MAX_ACCURACY_M;
  // Approximative : après 10 s sans mieux, et seulement si on a bougé de plus que l'erreur, sinon un arrêt inventerait des mètres
  const useful = !coarse || (fix.accuracy <= COARSE_ACCURACY_M && fix.time - (lastAt ?? d.startedAt) >= COARSE_AFTER_MS && (!last || haversineKm(last.lat, last.lon, fix.lat, fix.lon) * 1000 > fix.accuracy));
  if (!useful || (lastAt !== null && fix.time <= lastAt)) return { ...d, rejected: d.rejected + 1, lastFixAt: fix.time };
  const ele = (coarse ? last?.ele : undefined) ?? fix.alt ?? last?.ele ?? 0;
  const point: TrackPoint = { lat: fix.lat, lon: fix.lon, ele, time: new Date(fix.time).toISOString(), ...(coarse ? { acc: Math.round(fix.accuracy) } : {}), ...(last && d.pendingPauseMs ? { pausedMs: Math.min(d.pendingPauseMs, fix.time - (lastAt ?? fix.time)) } : {}) };
  return { ...d, points: [...d.points, point], pendingPauseMs: undefined, lastFixAt: fix.time, lastGoodAt: coarse ? d.lastGoodAt : fix.time };
}

export function pauseRecording(d: RecordingDraft, now: number): RecordingDraft {
  return d.status === 'recording' ? { ...d, status: 'paused', pausedAt: now } : d;
}

export function resumeRecording(d: RecordingDraft, now: number): RecordingDraft {
  if (d.status !== 'paused') return d;
  const paused = now - (d.pausedAt ?? now);
  // lastFixAt remis à « maintenant » : pas d'alerte de perte de signal juste après la reprise
  return { ...d, status: 'recording', pausedMs: d.pausedMs + paused, pendingPauseMs: (d.pendingPauseMs ?? 0) + paused, pausedAt: undefined, lastFixAt: now, lastGoodAt: now };
}

/** perdu : aucune position depuis 30 s ; faible : des positions arrivent, mais aucune précise depuis 30 s. */
export type SignalState = 'ok' | 'faible' | 'perdu';
export function signalState(d: RecordingDraft, now: number): SignalState {
  if (d.status !== 'recording') return 'ok';
  if (now - (d.lastFixAt ?? d.startedAt) > SIGNAL_LOST_MS) return 'perdu';
  return now - (d.lastGoodAt ?? d.startedAt) > SIGNAL_LOST_MS ? 'faible' : 'ok';
}
export const SIGNAL_TEXT: Record<Exclude<SignalState, 'ok'>, string> = {
  perdu: 'Aucune position depuis plus de 30 s : signal GPS perdu, ou tu es à l’arrêt (une nouvelle position n’arrive qu’après 5 m parcourus). Le chrono continue.',
  faible: 'Signal GPS trop faible depuis plus de 30 s : le tracé et la distance sont approximatifs, ou s’arrêtent. Dégage le téléphone (poche, sac, sous-bois serré).'
};

export function liveStats(d: RecordingDraft, now: number) {
  let distanceKm = 0;
  for (let i = 1; i < d.points.length; i++) {
    const a = d.points[i - 1];
    const b = d.points[i];
    if (!b.pausedMs) distanceKm += haversineKm(a.lat, a.lon, b.lat, b.lon);
  }
  const pausedNow = d.status === 'paused' && d.pausedAt ? now - d.pausedAt : 0;
  const elapsedSec = Math.max(0, Math.round((now - d.startedAt) / 1000));
  const movingSec = Math.max(0, Math.round((now - d.startedAt - d.pausedMs - pausedNow) / 1000));
  return {
    elapsedSec,
    movingSec,
    distanceKm,
    paceMinPerKm: distanceKm > 0.05 ? movingSec / 60 / distanceKm : null,
    points: d.points.length
  };
}

/** Altitude GPS de téléphone bruitée (± 5-10 m) : moyenne glissante avant le calcul du D+, sans mélanger l'avant et l'après d'une pause. */
export function smoothElevation(points: TrackPoint[], half = 5): TrackPoint[] {
  return points.map((p, i) => {
    let from = i, to = i + 1;
    while (from > 0 && i - from < half && !points[from].pausedMs) from--;
    while (to < points.length && to - i <= half && !points[to].pausedMs) to++;
    let sum = 0;
    for (let k = from; k < to; k++) sum += points[k].ele;
    return { ...p, ele: sum / (to - from) };
  });
}

export function finishRecording(d: RecordingDraft): ActivityRecord {
  if (d.points.length < 2) throw new Error('Pas assez de points GPS enregistrés pour créer une activité.');
  return buildActivityFromPoints(smoothElevation(fillAltitudeGaps(d.points)), d.title, d.userId, d.sport, 'gps', 3);
}
