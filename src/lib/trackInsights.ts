import type { ReplaySample } from './replay3d';
import { sunPosition } from './mapLayers';

/** Section de montée ou de descente détectée sur la trace (indices d'échantillons de la trace affichée). */
export interface Climb {
  kind: 'montee' | 'descente';
  startIdx: number;
  endIdx: number;
  /** Dénivelé de la section, toujours positif (m). */
  deltaM: number;
  distKm: number;
  avgSlopePct: number;
  maxSlopePct: number;
  /** m/h, seulement avec de vraies heures sur la trace. */
  vamMh?: number;
  /** Catégorie vélo (méthode Strava : longueur × pente) ; absente si la section est trop courte ou trop douce. */
  category?: '4' | '3' | '2' | '1' | 'HC';
}

const smooth = (v: number[], r = 2) => v.map((_, i) => {
  let s = 0, n = 0;
  for (let k = Math.max(0, i - r); k <= Math.min(v.length - 1, i + r); k++) { s += v[k]; n++; }
  return s / n;
});

/** Catégorie d'une montée à vélo : longueur (m) × pente (%) ≥ 8 000 pour la 4e catégorie, 16 000 / 32 000 / 64 000 / 80 000 ensuite (pente moyenne d'au moins 3 %). */
export function climbCategory(lengthM: number, slopePct: number): Climb['category'] | undefined {
  if (slopePct < 3) return undefined;
  const score = lengthM * slopePct;
  return score >= 80000 ? 'HC' : score >= 64000 ? '1' : score >= 32000 ? '2' : score >= 16000 ? '3' : score >= 8000 ? '4' : undefined;
}

/**
 * Montées (ou descentes) d'au moins `minDeltaM` : une section se termine quand on revient de plus de `dropM` depuis son sommet
 * (un replat ou une petite descente ne coupent pas une montée). L'altitude est lissée pour ignorer le bruit du GPS.
 */
export function detectClimbs(samples: ReplaySample[], kind: 'montee' | 'descente' = 'montee', minDeltaM = 40, dropM = 15): Climb[] {
  if (samples.length < 5) return [];
  const sign = kind === 'montee' ? 1 : -1;
  const e = smooth(samples.map((s) => s.ele * sign));
  const out: Climb[] = [];
  const close = (a: number, b: number) => {
    const delta = e[b] - e[a];
    const distKm = samples[b].distKm - samples[a].distKm;
    if (delta < minDeltaM || distKm <= 0) return;
    let maxSlope = 0;
    for (let i = a + 1; i <= b; i++) maxSlope = Math.max(maxSlope, samples[i].slopePct * sign);
    const dt = samples[b].tMs - samples[a].tMs;
    const hasTime = samples.some((s) => s.vamMh !== undefined);
    const avg = (delta / (distKm * 1000)) * 100;
    out.push({
      kind, startIdx: a, endIdx: b, deltaM: Math.round(delta), distKm: Math.round(distKm * 100) / 100,
      avgSlopePct: Math.round(avg * 10) / 10, maxSlopePct: Math.round(maxSlope * 10) / 10,
      vamMh: hasTime && dt >= 60000 ? Math.round((delta / dt) * 3600000) : undefined,
      category: kind === 'montee' ? climbCategory(distKm * 1000, avg) : undefined
    });
  };
  let low = 0, high = 0;
  for (let i = 1; i < e.length; i++) {
    if (e[i] > e[high]) high = i;
    if (e[i] < e[low] && high === low) { low = i; high = i; continue; }
    if (e[high] - e[i] > dropM) { close(low, high); low = i; high = i; }
  }
  close(low, high);
  return out;
}

export interface KmMark { km: number; idx: number }
/** Repères kilométriques : tous les km (sorties jusqu'à 40 km), puis tous les 5 km, puis tous les 10 km. */
export function kmMarks(samples: ReplaySample[]): KmMark[] {
  if (samples.length < 2) return [];
  const total = samples[samples.length - 1].distKm;
  const step = total <= 40 ? 1 : total <= 120 ? 5 : 10;
  const out: KmMark[] = [];
  let i = 0;
  for (let km = step; km < total; km += step) {
    while (i < samples.length - 1 && samples[i].distKm < km) i++;
    out.push({ km, idx: i });
  }
  return out;
}

export const summitIndex = (samples: ReplaySample[]): number => samples.reduce((b, s, i) => (s.ele > samples[b].ele ? i : b), 0);

export interface Pause { idx: number; durationSec: number }
/** Arrêts d'au moins `minSec` secondes (vitesse sous 0,8 km/h). Sans vraies heures sur la trace, aucun arrêt n'est déduit. */
export function detectPauses(samples: ReplaySample[], minSec = 120): Pause[] {
  if (!samples.some((s) => s.vamMh !== undefined)) return [];
  const out: Pause[] = [];
  let start = -1;
  const flush = (end: number) => {
    if (start >= 0) {
      const d = (samples[end].tMs - samples[start].tMs) / 1000;
      if (d >= minSec) out.push({ idx: start, durationSec: Math.round(d) });
    }
    start = -1;
  };
  samples.forEach((s, i) => { if (s.speedKmh < 0.8) { if (start < 0) start = i; } else flush(i - 1 < 0 ? 0 : i); });
  flush(samples.length - 1);
  return out;
}

/** Lever et coucher du soleil (heure civile UTC) pour un jour et un lieu ; null près des pôles (jour ou nuit continus). */
export function sunTimes(dayIso: string, lat: number, lon: number): { sunrise: Date | null; sunset: Date | null } {
  const t0 = Date.parse(`${dayIso.slice(0, 10)}T00:00:00Z`) - Math.round((lon / 15) * 3600000) ; // minuit solaire local approximatif
  let sunrise: Date | null = null, sunset: Date | null = null;
  let prev = sunPosition(new Date(t0), lat, lon).altitudeDeg;
  for (let m = 1; m <= 1440; m++) {
    const at = new Date(t0 + m * 60000);
    const alt = sunPosition(at, lat, lon).altitudeDeg;
    if (prev < -0.83 && alt >= -0.83 && !sunrise) sunrise = at;
    if (prev >= -0.83 && alt < -0.83 && !sunset) sunset = at;
    prev = alt;
  }
  return { sunrise, sunset };
}
