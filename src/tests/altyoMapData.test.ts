import { describe, expect, it } from 'vitest';
import type { ActivityRecord, TrackPoint } from '../types/altyo';
import { formatDuration, formatPace } from '../types/altyoMap';
import { buildActivitySummary, gradeCostRatio, indexAtKm, liveTelemetry, profileOf, vapOf } from '../lib/altyoMapData';
import { addFix, startRecording } from '../lib/gpsRecorder';

const T0 = Date.parse('2026-12-01T08:00:00Z');
/** 1 point par 5 s ; 12 m par point vers le nord ; +2 m d'altitude par point entre 20 % et 70 % de la trace (≈ 16 % de pente). */
function track(n = 400): TrackPoint[] {
  let ele = 1000;
  return Array.from({ length: n }, (_, i) => {
    if (i > n * 0.2 && i < n * 0.7) ele += 2;
    return { lat: 45 + (i * 12) / 111195, lon: 6, ele, time: new Date(T0 + i * 5000).toISOString(), hr: 120 + Math.floor((i / n) * 60) };
  });
}
const act = (points: TrackPoint[], sport: ActivityRecord['sport'] = 'trail'): ActivityRecord => ({
  id: 'a1', userId: 'u', title: 'Test', sport, date: '2026-12-01T08:00:00Z', durationSec: (points.length - 1) * 5, distanceKm: (points.length * 12) / 1000,
  elevationGainM: 400, elevationLossM: 0, maxEleM: 1400, minEleM: 1000, avgSpeedKmh: 8.6, trainingLoad: 60, source: 'gpx', hash: 'h', points, splits: []
} as ActivityRecord);

describe('VAP (allure ajustée à la pente)', () => {
  it('coût 1 à plat, plus grand en montée ; la VAP d’une montée est plus rapide que l’allure mesurée', () => {
    expect(gradeCostRatio(0)).toBeCloseTo(1, 5);
    expect(gradeCostRatio(10)).toBeGreaterThan(1.5);
    expect(vapOf(360, 10)).toBeLessThan(360);
    expect(vapOf(0, 10)).toBe(0);
  });
  it('formats', () => { expect(formatPace(0)).toBe('--:--'); expect(formatPace(367)).toBe('6:07'); expect(formatDuration(3725)).toBe('01:02:05'); });
});

describe('buildActivitySummary', () => {
  const s = buildActivitySummary(act(track()), 186);
  it('une montée détectée, avec VAM et bornes', () => {
    expect(s.ascents.length).toBeGreaterThanOrEqual(1);
    expect(s.ascents[0].elevationGainM).toBeGreaterThan(300);
    expect(s.ascents[0].avgVamMh).toBeGreaterThan(0);
    expect(s.ascents[0].endKm).toBeGreaterThan(s.ascents[0].startKm);
    expect(s.avgVamMh).toBeGreaterThan(0);
  });
  it('zones de FC d’après les points, VAP plus rapide que l’allure moyenne en trail', () => {
    expect(s.zoneDistributionSec).not.toBeNull();
    expect(s.zoneDistributionSec!.reduce((a, b) => a + b, 0)).toBeGreaterThan(1000);
    expect(s.points.some((p) => p.gradePct > 10)).toBe(true);
    const climbPt = s.points.find((p) => p.gradePct > 10 && p.paceSecPerKm > 0)!;
    expect(climbPt.vapSecPerKm).toBeLessThan(climbPt.paceSecPerKm);
  });
  it('sans FC max : pas de zones ; vélo : VAP = allure mesurée ; récupération toujours inconnue', () => {
    expect(buildActivitySummary(act(track()), undefined).zoneDistributionSec).toBeNull();
    const v = buildActivitySummary(act(track(), 'road_cycling'), 186);
    expect(v.points.every((p) => p.vapSecPerKm === p.paceSecPerKm)).toBe(true);
    expect(v.recoveryHours).toBeNull();
  });
  it('sans heures sur la trace : pas de VAM inventée', () => {
    const noTime = track().map(({ time, ...p }) => p) as TrackPoint[];
    expect(buildActivitySummary(act(noTime), 186).avgVamMh).toBeNull();
  });
});

describe('profil et curseur', () => {
  const s = buildActivitySummary(act(track(1000)), 186);
  it('profil réduit, mêmes extrémités ; indexAtKm trouve le point le plus proche', () => {
    const p = profileOf(s.points, 100);
    expect(p.length).toBeLessThanOrEqual(101);
    expect(p[p.length - 1].km).toBe(s.points[s.points.length - 1].distanceKm);
    const i = indexAtKm(s.points, 3.0);
    expect(Math.abs(s.points[i].distanceKm - 3.0)).toBeLessThan(0.02);
    expect(indexAtKm(s.points, -1)).toBe(0);
    expect(indexAtKm(s.points, 1e6)).toBe(s.points.length - 1);
  });
});

describe('liveTelemetry', () => {
  it('D+, allure et pente depuis un brouillon', () => {
    let d = startRecording('u', 'trail', 't', T0);
    track(300).forEach((p, i) => { d = addFix(d, { lat: p.lat, lon: p.lon, alt: p.ele, accuracy: 5, time: T0 + i * 5000 }); });
    const tel = liveTelemetry(d, T0 + 299 * 5000, 186);
    expect(tel.distanceKm).toBeGreaterThan(3);
    expect(tel.elevationGainM).toBeGreaterThan(200);
    expect(tel.paceSecPerKm).toBeGreaterThan(300);
    expect(tel.paceSecPerKm).toBeLessThan(500);
    expect(tel.signalLost).toBe(false);
    expect(tel.heartRateBpm).toBeUndefined();
    expect(tel.hrZone).toBeUndefined();
  });
  it('brouillon vide : zéros, pas de plantage', () => {
    const tel = liveTelemetry(startRecording('u', 'trail', 't', T0), T0 + 5000);
    expect(tel.distanceKm).toBe(0);
    expect(tel.vamMh).toBeNull();
    expect(tel.currentAscentGainM).toBeNull();
  });
});
