import { describe, it, expect } from 'vitest';
import { buildHeat, buildTimeline, favoriteRoutes, hexHeat } from '../lib/historyMap';
import type { ActivityRecord } from '../types/altyo';

// Charge réaliste : 800 sorties de ~2000 points (≈ 40 km chacune) sur quelques parcours habituels
describe('Carte de l’historique : charge', () => {
  it('800 sorties de 2000 points : calcul en quelques secondes, résultat borné', () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const acts: ActivityRecord[] = Array.from({ length: 800 }, (_, i) => {
      const lat0 = 45 + (i % 5) * 0.05, lon0 = 6 + (i % 7) * 0.05;
      const points = Array.from({ length: 2000 }, (_, k) => { const th = (k / 1999) * Math.PI * 2; return { lat: lat0 + 0.05 * Math.sin(th) + (rnd() - 0.5) * 0.0001, lon: lon0 + 0.07 * Math.cos(th) + (rnd() - 0.5) * 0.0001, ele: 1000 }; });
      return { id: 'p' + i, sport: 'trail', date: `202${5 + (i % 2)}-0${1 + (i % 9)}-1${i % 9}`, distanceKm: 40, elevationGainM: 1000, durationSec: 14400, points, splits: [] } as unknown as ActivityRecord;
    });
    const t0 = performance.now();
    const heat = buildHeat(acts);
    const tl = buildTimeline(acts);
    const ms = performance.now() - t0, t1 = performance.now();
    const hex = (buildHeat(acts, true), hexHeat(acts)(14)), t2 = performance.now(), fav = favoriteRoutes(acts, () => 'x'), t3 = performance.now();
    console.log(`hexagones : ${Math.round(t2 - t1)} ms, ${hex.features.length} ; parcours préférés : ${Math.round(t3 - t2)} ms`);
    expect(fav[0].count).toBeGreaterThan(20);
    expect(t3 - t1).toBeLessThan(15000);
    expect(heat.used).toBe(800);
    expect(heat.maxPasses).toBeGreaterThan(20);
    expect(tl.entries).toHaveLength(800);
    console.log(`charge : ${Math.round(ms)} ms, ${heat.features.length} lignes, ${heat.features.reduce((s, f) => s + f.geometry.coordinates.length, 0)} points`);
    expect(ms).toBeLessThan(15000);
  });
});
