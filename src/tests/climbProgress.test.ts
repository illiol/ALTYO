import { describe, expect, it } from 'vitest';
import { climbProgress, climbProgressText } from '../lib/climbProgress';
import type { ActivityRecord, TrackPoint } from '../types/altyo';

// Montée fictive : 1 km de plat, 2 km à 10 %, 1 km de plat. `min` : durée de la montée ; `east` décale la montée de côté (autre chemin).
function outing(id: string, date: string, min: number, hr: number | undefined, o: Partial<{ sport: ActivityRecord['sport']; east: number; time: boolean; pauseMin: number }> = {}): ActivityRecord {
  const points: TrackPoint[] = [];
  let t = Date.parse(`${date}T08:00:00Z`);
  for (let k = 0; k <= 400; k++) {
    const km = k / 100, up = km > 1 && km <= 3;
    t += up ? (min * 60000) / 200 : 3600;
    if (k === 200) t += (o.pauseMin ?? 0) * 60000;
    points.push({ lat: 45 + km / 111.19, lon: 6 + (up ? (o.east ?? 0) * Math.sin(((km - 1) / 2) * Math.PI) : 0), ele: 1000 + Math.max(0, Math.min(2, km - 1)) * 100, hr, ...(o.time === false ? {} : { time: new Date(t).toISOString() }) } as TrackPoint);
  }
  return { id, userId: 'u', title: id, sport: o.sport ?? 'trail', date, durationSec: 3600, distanceKm: 4, elevationGainM: 200, points, splits: [] } as unknown as ActivityRecord;
}
const T = '2026-12-26', now = (min = 20, hr: number | undefined = 144) => outing('dec', '2026-12-20', min, hr);
const text = (...a: ActivityRecord[]) => { const p = climbProgress(a, T); return p && climbProgressText(p); };

describe('même montée, des semaines plus tard', () => {
  it('retrouve la montée et donne l’écart de battements', () => {
    const p = climbProgress([now(), outing('oct', '2026-10-10', 20, 150)], T)!;
    expect(p.before).toMatchObject({ activityId: 'oct', hr: 150 });
    expect(p.after).toMatchObject({ activityId: 'dec', hr: 144 });
    expect(p.gainM).toBeGreaterThan(185);
    expect(p.after.sec / p.gainM).toBeCloseTo(6, 0); // 200 m en 20 min, le plat d'approche ne compte pas
    expect(climbProgressText(p)).toBe('Même allure, 6 battements de moins : la même montée te coûte moins.');
  });
  it('ne flatte pas : plus de battements, plus lent, ou effort inconnu sont dits tels quels', () => {
    expect(text(now(20, 156), outing('o', '2026-10-10', 20, 150))).toContain('6 battements de plus');
    expect(text(now(15, 160), outing('o', '2026-10-10', 20, 150))).toContain('tu as poussé plus fort');
    expect(text(now(26, 150), outing('o', '2026-10-10', 20, 150))).toContain('Une seule sortie ne dit rien');
    expect(text(now(20), outing('o', '2026-10-10', 20, undefined))).toContain('on ne peut pas comparer l’effort');
  });
  it('prend le passage le plus ancien, pas le plus flatteur', () => {
    expect(climbProgress([now(), outing('nov', '2026-11-10', 20, 165), outing('oct', '2026-10-10', 20, 147)], T)!.before.activityId).toBe('oct');
  });
  it('rien à dire si ce n’est pas comparable', () => {
    for (const other of [
      outing('récent', '2026-12-01', 20, 150), outing('vélo', '2026-10-10', 20, 150, { sport: 'mtb' }), outing('ailleurs', '2026-10-10', 20, 150, { east: 0.006 }),
      outing('sans heures', '2026-10-10', 20, 150, { time: false }), outing('pause', '2026-10-10', 20, 150, { pauseMin: 6 }), outing('trop vieux', '2025-10-10', 20, 150)
    ]) expect(climbProgress([now(), other], T), other.id).toBeNull();
    expect(climbProgress([], T)).toBeNull();
  });
});
