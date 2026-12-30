import { expect, it } from 'vitest';
import { climbHistory } from '../lib/climbHistory';
import type { ActivityRecord, TrackPoint } from '../types/altyo';

/** 1 km de plat, 2 km à 10 % en `min` minutes, 1 km de plat ; `lat` déplace la montée ailleurs. */
function outing(id: string, date: string, min: number, o: { sport?: string; lat?: number; time?: boolean } = {}): ActivityRecord {
  const points: TrackPoint[] = []; let t = Date.parse(`${date}T08:00:00Z`);
  for (let k = 0; k <= 400; k++) { const km = k / 100; t += km > 1 && km <= 3 ? (min * 60000) / 200 : 3600; points.push({ lat: (o.lat ?? 45) + km / 111.19, lon: 6, ele: 1000 + Math.max(0, Math.min(2, km - 1)) * 100, hr: 140, ...(o.time === false ? {} : { time: new Date(t).toISOString() }) }); }
  return { id, sport: o.sport ?? 'trail', source: 'fit', date, durationSec: 3600, distanceKm: 4, points } as unknown as ActivityRecord;
}
it('regroupe les passages, du plus récent au plus ancien, avec leur temps', async () => {
  const [c, ...rest] = await climbHistory([outing('b', '2026-10-01', 22), outing('a', '2026-12-01', 20), outing('c', '2026-08-01', 25, { sport: 'hiking' }), outing('ailleurs', '2026-11-01', 20, { lat: 46 })]);
  expect(rest).toEqual([]); expect(c.passes.map((p) => p.activityId)).toEqual(['a', 'b', 'c']);
  expect(c.passes[0].sec).toBeLessThan(c.passes[1].sec); expect(c.gainM).toBeGreaterThan(180); expect(c.slopePct).toBeCloseTo(10, 0);
});
it('à vélo ou sans heures : pas le même historique', async () => {
  expect(await climbHistory([outing('a', '2026-12-01', 20), outing('v', '2026-10-01', 12, { sport: 'mtb' }), outing('s', '2026-09-01', 20, { time: false })])).toEqual([]);
});
