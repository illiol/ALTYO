// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { PLAN_SPORTS, decodeTerrarium, estimateDurationSec, planStats, resample, stepFor, tilePixel, toGpx, typicalPlanSpeed, type LonLat } from '../lib/routePlanner';
import { buildGuide } from '../lib/guide';
import type { ActivityRecord } from '../types/altyo';

const trail = PLAN_SPORTS[0], bike = PLAN_SPORTS[2];
const north = (m: number): LonLat => [6, 45 + m / 111195];

describe('planificateur', () => {
  it('densifie tous les 50 m et garde les extrémités', () => {
    const r = resample([north(0), north(1000)], 50);
    expect(r.length).toBe(21);
    expect(r[0]).toEqual(north(0));
    expect(r[20][1]).toBeCloseTo(north(1000)[1], 6);
  });
  it('décode une tuile Terrarium', () => {
    expect(decodeTerrarium(128, 0, 0)).toBe(0);          // niveau de la mer
    expect(decodeTerrarium(131, 232, 0)).toBe(3 * 256 + 232 - 0); // 1000 m : 131*256+232-32768
  });
  it('tuile et pixel du point (0, 0) : centre de la grille', () => {
    const t = tilePixel(0, 0);
    expect(t.tx).toBe(2048);
    expect(t.ty).toBe(2048);
    expect(t.px).toBe(0);
  });
  it('distance et dénivelé ; altitude absente = indisponible', () => {
    const line = resample([north(0), north(2000)], 50);
    const eles = line.map((_, i) => 1000 + i * 5); // 40 intervalles × 5 m = +200 m
    const s = planStats(line, eles);
    expect(s.distanceKm).toBeGreaterThan(1.99);
    expect(s.distanceKm).toBeLessThan(2.01);
    expect(s.gainM!).toBeGreaterThan(150);
    expect(s.gainM!).toBeLessThan(220);
    expect(planStats(line, line.map(() => null)).gainM).toBeNull();
    expect(planStats([north(0)], [1]).distanceKm).toBe(0);
  });
  it('vitesse habituelle et durée : jamais inventées', () => {
    const a = (sport: string, date: string, d: number, g: number, t: number) => ({ sport, date, distanceKm: d, elevationGainM: g, durationSec: t }) as ActivityRecord;
    // 10 km + 500 m D+ = 15 km-effort en 2 h → 7,5 km-effort/h
    const acts = [a('trail', '2026-12-01', 10, 500, 7200), a('road_cycling', '2026-12-02', 40, 400, 5400)];
    expect(typicalPlanSpeed(acts, trail)).toBeCloseTo(7.5, 5);
    expect(typicalPlanSpeed(acts, bike)).toBeCloseTo(26.67, 1);
    expect(typicalPlanSpeed(acts, PLAN_SPORTS[3])).toBeUndefined();
    expect(estimateDurationSec({ distanceKm: 15, gainM: 0, lossM: 0 }, trail, 7.5)).toBe(7200);
    expect(estimateDurationSec({ distanceKm: 15, gainM: null, lossM: null }, trail, 7.5)).toBeNull(); // trail sans D+ : pas d'estimation
    expect(estimateDurationSec({ distanceKm: 20, gainM: null, lossM: null }, bike, 20)).toBe(3600);
    expect(estimateDurationSec({ distanceKm: 20, gainM: 0, lossM: 0 }, trail, undefined)).toBeNull();
  });
  it('GPX exporté relu par l’import de guidage ; nom échappé', () => {
    const line = resample([north(0), north(500)], 50);
    const g = buildGuide(toGpx('Boucle <A&B>', line, line.map((_, i) => 1000 + i * 3)));
    expect(g.name).toBe('Boucle <A&B>');
    expect(g.distanceKm).toBeGreaterThan(0.49);
    expect(g.line.length).toBe(line.length);
  });
  it('pas de rééchantillonnage : 50 m, plus large sur un très long tracé', () => {
    expect(stepFor([north(0), north(5000)])).toBe(50);
    expect(stepFor([north(0), north(140000)])).toBe(200);
  });
});
