import { describe, it, expect } from 'vitest';
import { outingStats, watchFields } from '../lib/outingStats';
import { buildActivityFromPoints } from '../lib/gpxParser';
import { parseFitFile } from '../lib/fitParser';
import { makeFit } from '../../tests-e2e/fixtures/make-fit.mjs';
import type { TrackPoint } from '../types/altyo';

const M = 1 / 111195; // un mètre en degrés de latitude
/** Tronçons [mètres, km/h, pente %] à 1 point par seconde ; vitesse 0 : arrêt de `mètres` secondes. */
const track = (...legs: [number, number, number][]) => {
  const pts: TrackPoint[] = [{ lat: 45, lon: 6, ele: 1000, time: '2026-12-10T08:00:00Z' }];
  let t = Date.parse(pts[0].time!);
  for (const [m, kmh, pct] of legs) {
    const n = kmh ? Math.round(m / (kmh / 3.6)) : m, step = kmh / 3.6;
    for (let i = 0; i < n; i++) { const p = pts[pts.length - 1]; t += 1000; pts.push({ lat: p.lat + step * M, lon: 6, ele: p.ele + (step * pct) / 100, time: new Date(t).toISOString() }); }
  }
  return buildActivityFromPoints(pts, 't', 'u', 'trail', 'gpx');
};

describe('Chiffres d’une sortie', () => {
  it('vitesse à plat : seulement les portions à moins de 3 % de pente, arrêts exclus', () => {
    const st = outingStats(track([1000, 12, 0], [1000, 6, 15], [120, 0, 0], [1000, 12, 1]));
    expect(st.flatKmh!).toBeCloseTo(12, 0);
    expect(st.flatKm).toBeGreaterThan(1.8);
    expect(st.stoppedSec).toBeGreaterThanOrEqual(118);
    expect(st.movingSec! + st.stoppedSec!).toBeCloseTo(300 + 600 + 120 + 300, -1);
  });
  it('pas assez de plat, pas d’heures ou pas d’altitude : indisponible, jamais une estimation', () => {
    expect(outingStats(track([300, 12, 0], [2000, 6, 12])).flatKmh).toBeNull();
    const a = track([1000, 12, 0], [1000, 6, 15]);
    expect(outingStats({ ...a, points: a.points.map(({ time: _, ...p }) => p) }).movingSec).toBeNull();
    expect(outingStats({ ...a, points: a.points.map((p) => ({ ...p, ele: 0 })), maxEleM: 0, minEleM: 0, elevationGainM: 0, elevationLossM: 0 }).flatKmh).toBeNull();
  });
  it('montre : garde les champs connus et chiffrés, y compris une température négative', () => {
    expect(watchFields({ max_speed: 5, avg_temperature: -4, avg_stance_time: 0, max_power: null, sport: 'running' })).toEqual({ enhanced_max_speed: 5, avg_temperature: -4 });
    expect(watchFields({ sport: 'running' })).toBeUndefined();
  });
  it('fichier FIT : le résumé de la montre arrive jusqu’à la sortie', async () => {
    const u8 = makeFit();
    const act = await parseFitFile(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer, 'x.fit', 'u', 'trail');
    expect(act.watch?.total_elapsed_time).toBe(1200);
  });
});
