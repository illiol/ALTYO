import { fillAltitudeGaps } from './elevation';
import { ActivityRecord, SportId, TrackPoint } from '../types/altyo';
import { buildActivityFromPoints, haversineKm } from './gpxParser';

// Lot 1.5 : logique d'enregistrement pure (sans GPS ni écran), testée sans téléphone.
export const MAX_ACCURACY_M = 30; // fixes moins précis ignorés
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
  lastFixAt?: number;
  rejected: number;
}

export function startRecording(userId: string, sport: SportId, title: string, now: number): RecordingDraft {
  return { userId, sport, title, status: 'recording', startedAt: now, points: [], pausedMs: 0, rejected: 0 };
}

export function addFix(d: RecordingDraft, fix: Fix): RecordingDraft {
  if (d.status !== 'recording') return d;
  const last = d.points[d.points.length - 1];
  if (fix.accuracy > MAX_ACCURACY_M || (last?.time && fix.time <= Date.parse(last.time))) {
    return { ...d, rejected: d.rejected + 1, lastFixAt: fix.time };
  }
  const ele = fix.alt ?? last?.ele ?? 0;
  const point: TrackPoint = { lat: fix.lat, lon: fix.lon, ele, time: new Date(fix.time).toISOString() };
  return { ...d, points: [...d.points, point], lastFixAt: fix.time };
}

export function pauseRecording(d: RecordingDraft, now: number): RecordingDraft {
  return d.status === 'recording' ? { ...d, status: 'paused', pausedAt: now } : d;
}

export function resumeRecording(d: RecordingDraft, now: number): RecordingDraft {
  if (d.status !== 'paused') return d;
  // lastFixAt remis à « maintenant » : pas d'alerte de perte de signal juste après la reprise
  return { ...d, status: 'recording', pausedMs: d.pausedMs + (now - (d.pausedAt ?? now)), pausedAt: undefined, lastFixAt: now };
}

export function isSignalLost(d: RecordingDraft, now: number): boolean {
  return d.status === 'recording' && now - (d.lastFixAt ?? d.startedAt) > SIGNAL_LOST_MS;
}

export function liveStats(d: RecordingDraft, now: number) {
  let distanceKm = 0;
  for (let i = 1; i < d.points.length; i++) {
    const a = d.points[i - 1];
    const b = d.points[i];
    distanceKm += haversineKm(a.lat, a.lon, b.lat, b.lon);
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

/** Altitude GPS de téléphone bruitée (± 5-10 m) : moyenne glissante avant le calcul du D+. */
function smoothElevation(points: TrackPoint[], half = 5): TrackPoint[] {
  return points.map((p, i) => {
    const from = Math.max(0, i - half);
    const to = Math.min(points.length, i + half + 1);
    let sum = 0;
    for (let k = from; k < to; k++) sum += points[k].ele;
    return { ...p, ele: sum / (to - from) };
  });
}

export function finishRecording(d: RecordingDraft): ActivityRecord {
  if (d.points.length < 2) throw new Error('Pas assez de points GPS enregistrés pour créer une activité.');
  return buildActivityFromPoints(smoothElevation(fillAltitudeGaps(d.points)), d.title, d.userId, d.sport, 'gps', 3);
}
