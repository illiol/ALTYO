import { describe, it, expect } from 'vitest';
import { trackProfile } from './trackProfile';
import type { TrackPoint } from '../types/altyo';

const line = (ele: (i: number) => number): TrackPoint[] => Array.from({ length: 11 }, (_, i) => ({ lat: 45 + i * 0.001, lon: 6, ele: ele(i) }));

describe('trackProfile', () => {
  it('moins de 2 points ou trace immobile : aucun profil', () => {
    expect(trackProfile([])).toBeNull();
    expect(trackProfile([{ lat: 1, lon: 1, ele: 0 }, { lat: 1, lon: 1, ele: 0 }])).toBeNull();
  });
  it('aligne tracé, distance et altitude ; la pente suit le dénivelé', () => {
    const p = trackProfile(line((i) => i * 10))!;
    expect(p.xy).toHaveLength(11);
    expect(p.km[10]).toBeGreaterThan(1.0);
    expect(p.km[10]).toBeLessThan(1.2);
    expect(p.hasEle).toBe(true);
    expect(p.slopePct(5)!).toBeGreaterThan(8); // 10 m tous les ~111 m
  });
  it('altitude constante : pas de pente inventée', () => {
    const p = trackProfile(line(() => 0))!;
    expect(p.hasEle).toBe(false);
    expect(p.slopePct(5)).toBeNull();
  });
});
