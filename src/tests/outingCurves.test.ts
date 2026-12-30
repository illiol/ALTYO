import { expect, it } from 'vitest';
import { paceRange, zoneCue } from '../domain/sessionSteps';
import { binsOf, inTarget } from '../lib/outingCurves';
import type { TrackPoint } from '../types/altyoMap';

const p = (km: number, vap: number, hr?: number): TrackPoint => ({ index: 0, lat: 45, lng: 6, altitudeM: 100, distanceKm: km, elapsedSec: 0, heartRateBpm: hr, paceSecPerKm: vap, vapSecPerKm: vap, gradePct: 0 });
const run = Array.from({ length: 1001 }, (_, i) => p(i / 100, i < 500 ? 360 : 300, 140)); // 5 km à 6:00, 5 km à 5:00
it('une valeur par tranche, sans les sauts du GPS', () => {
  const b = binsOf(run.map((x, i) => (i % 9 ? x : { ...x, vapSecPerKm: 40 })));
  expect(b).toHaveLength(120); expect(b[10].pace).toBe(360); expect(b[110].pace).toBe(300); expect(b[0].hr).toBe(140);
  expect(binsOf([])).toEqual([]); expect(binsOf(run.map((x) => ({ ...x, vapSecPerKm: 0, heartRateBpm: undefined })))[3]).toMatchObject({ pace: 0, hr: null });
});
it('kilomètres dans la cible : plus lent convient à une séance facile, plus vite à une séance dure', () => {
  const b = binsOf(run);
  expect(inTarget(b, [345, 380], 'Z2')).toBe('Cette allure ou plus doucement sur 5,0 km sur 10,0.');
  expect(inTarget(b, [290, 310], 'Z4')).toBe('Cette allure ou plus vite sur 5,0 km.');
  expect(inTarget(b.map((x) => ({ ...x, pace: 0 })), [290, 310], 'Z4')).toBeNull();
});
it('la bande dessinée et le texte de la séance viennent du même calcul', () => {
  const refs = { easyPaceSecKm: 360, vmaKmh: 15, thresholdPaceSecKm: 280 };
  expect(paceRange('trail', 'Z2', refs)!.map(Math.round)).toEqual([346, 382]); expect(zoneCue('running', 'Z2', refs)).toBe('5:46 à 6:22 /km');
  expect(paceRange('mtb', 'Z2', refs)).toBeNull(); expect(paceRange('running', 'Z2', {})).toBeNull();
});
