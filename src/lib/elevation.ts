import type { ActivityRecord, TrackPoint } from '../types/altyo';
import { formatNumber } from './format';

/** Séance saisie à la main (les plus anciennes portent la source « demo »). */
export const isManual = (a: ActivityRecord) => a.hash.startsWith('manual_');
/** Faux si la trace n'a pas d'altitude : elle vaut alors 0 partout. */
export const hasAltitude = (a: Pick<ActivityRecord, 'maxEleM' | 'minEleM'>) => a.maxEleM !== 0 || a.minEleM !== 0;
/** D+ et D− connus, sinon null. shortcut: un « 0 » saisi à la main compte comme inconnu ; à revoir si quelqu'un en a besoin. */
export const knownGain = (a: ActivityRecord): number | null => (a.elevationGainM > 0 || hasAltitude(a) ? a.elevationGainM : null);
/** Les anciennes saisies à la main recopiaient le D+ dans le D− : il n'a jamais été mesuré. */
export const knownLoss = (a: ActivityRecord): number | null => (!isManual(a) && (a.elevationLossM > 0 || hasAltitude(a)) ? a.elevationLossM : null);
export const gainText = (a: ActivityRecord): string => { const g = knownGain(a); return g === null ? 'dénivelé indisponible' : `+${formatNumber(g, 0)} m`; };

/**
 * Trous d'altitude : une altitude absente arrive ici à 0. Un 0 pile à plus de 30 m d'un point voisin est un trou, pas une descente :
 * il reprend l'altitude connue la plus proche avant lui (ou après, au départ). Trace sans aucune altitude : inchangée.
 */
export function fillAltitudeGaps<P extends Pick<TrackPoint, 'ele'>>(points: P[]): P[] {
  if (!points.some((p) => p.ele === 0) || points.every((p) => p.ele === 0)) return points;
  const out = [...points];
  for (let i = 0; i < out.length; i++) {
    if (out[i].ele !== 0) continue;
    let end = i;
    while (end < out.length && out[end].ele === 0) end++;
    const before = i > 0 ? out[i - 1].ele : 0, after = end < out.length ? out[end].ele : 0;
    if (Math.max(Math.abs(before), Math.abs(after)) > 30) for (let k = i; k < end; k++) out[k] = { ...out[k], ele: before || after };
    i = end;
  }
  return out;
}
