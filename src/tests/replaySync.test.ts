import { describe, it, expect } from 'vitest';
import { buildReplaySamples, getMetricColor, getSampleAtElapsedMs, nearestSampleIndex } from '../lib/replay3d';
import type { TrackPoint } from '../types/altyo';

// 10 minutes à 1 point / 10 s, montée régulière de 0,1 m/s (360 m/h)
const T0 = Date.parse('2026-03-01T08:00:00Z');
const pts = (timed: boolean, hr?: number): TrackPoint[] =>
  Array.from({ length: 61 }, (_, i) => ({ lat: 45 + i * 0.0002, lon: 6 + i * 0.0001, ele: 1000 + i, hr, time: timed ? new Date(T0 + i * 10000).toISOString() : undefined }));

describe('Carte → profil : échantillon le plus proche', () => {
  const s = buildReplaySamples(pts(true), 600, 900);
  it('retrouve l’échantillon touché, même légèrement à côté de la trace', () => {
    expect(nearestSampleIndex(s, s[30].lon, s[30].lat)).toBe(30);
    expect(nearestSampleIndex(s, s[30].lon + 0.00002, s[30].lat - 0.00002)).toBe(30);
  });
  it('aucun échantillon : -1', () => {
    expect(nearestSampleIndex([], 6, 45)).toBe(-1);
  });
});

describe('Vitesse ascensionnelle (m/h)', () => {
  it('trace horodatée : ≈ 360 m/h après la première minute, absente avant', () => {
    const s = buildReplaySamples(pts(true), 600, 900);
    expect(s[3].vamMh).toBeUndefined(); // 30 s écoulées : fenêtre de 60 s pas atteinte
    expect(s[30].vamMh).toBe(360);
    expect(getSampleAtElapsedMs(s, s[30].tMs + 5000)?.vamMh).toBe(360);
  });
  it('trace sans horodatage : jamais de VAM (le temps est reconstitué, pas mesuré)', () => {
    expect(buildReplaySamples(pts(false), 600, 900).every((x) => x.vamMh === undefined)).toBe(true);
  });
});

describe('Couleurs : donnée absente = gris, pas une autre métrique', () => {
  it('FC absente → gris ; FC présente → couleur de zone', () => {
    const none = buildReplaySamples(pts(true), 600, 900)[30];
    expect(getMetricColor(none, 'hr')).toBe('#64748b');
    const withHr = buildReplaySamples(pts(true, 175), 600, 900)[30];
    expect(getMetricColor(withHr, 'hr')).toBe('#ef4444');
  });
  it('VAM : absente → gris ; 360 m/h → couleur « modérée »', () => {
    const s = buildReplaySamples(pts(true), 600, 900);
    expect(getMetricColor(s[3], 'vam')).toBe('#64748b');
    expect(getMetricColor(s[30], 'vam')).toBe('#00D2FF');
  });
});
