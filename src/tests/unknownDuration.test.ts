import { describe, it, expect } from 'vitest';
import { buildActivityFromPoints, hasInventedDuration, withoutDuration } from '../lib/gpxParser';
import { buildReplaySamples } from '../lib/replay3d';
import { buildActivitySummary } from '../lib/altyoMapData';
import { buildSessionFacts, factLines } from '../lib/sessionAnalysis';
import { generateAdaptiveRecommendation } from '../domain/coachingEngine';
import type { ActivityRecord, PlannedSession, TrackPoint } from '../types/altyo';

// Trace fictive de 6,7 km, un point tous les 55 m, 5 m de montée par point
const pts = (secPerPoint?: number): TrackPoint[] => Array.from({ length: 121 }, (_, i) => ({
  lat: 44.56 + i * 0.0005, lon: 6.5, ele: 1000 + i * 5,
  ...(secPerPoint ? { time: new Date(Date.parse('2026-12-20T08:00:00Z') + i * secPerPoint * 1000).toISOString() } : {})
}));
const build = (p: TrackPoint[]) => buildActivityFromPoints(p, 'Tracé fictif', 'u', 'trail', 'gpx');
/** Ce que l'ancienne version enregistrait pour un fichier sans heures. */
const old = (): ActivityRecord => {
  const splits = build(pts(20)).splits.map((s) => ({ ...s, durationSec: Math.round(s.distanceKm * 330) }));
  return { ...build(pts()), splits, durationSec: splits.reduce((t, s) => t + s.durationSec, 0), avgPaceMinPerKm: 5.5, avgSpeedKmh: 10.9, trainingLoad: 31 };
};

describe('fichier sans heures : durée inconnue, jamais inventée', () => {
  it('ni durée, ni allure, ni vitesse, ni charge, ni temps de passage ; distance et dénivelé gardés', () => {
    const a = build(pts());
    expect(a).toMatchObject({ durationSec: 0, avgSpeedKmh: 0, avgPaceMinPerKm: undefined, trainingLoad: 0, splits: [] });
    expect(a.distanceKm).toBeGreaterThan(6);
    expect(a.elevationGainM).toBe(600);
  });
  it('fichier avec heures : rien ne change', () => {
    const a = build(pts(20));
    expect(a.durationSec).toBe(2400);
    expect(a.splits.length).toBeGreaterThanOrEqual(6);
    expect(a.trainingLoad).toBeGreaterThan(0);
  });
  it('faits, bilan et replay : « indisponible », pas de vitesse', () => {
    const a = build(pts());
    const f = buildSessionFacts(a, [a], []);
    expect(f.missing).toEqual(expect.arrayContaining(['durée', 'allure']));
    expect(factLines(f).join(' ')).not.toMatch(/Allure|km le plus/);
    const s = buildActivitySummary(a);
    expect(s.points.every((p) => p.paceSecPerKm === 0)).toBe(true);
    expect(s.ascents.every((x) => x.durationSec === 0)).toBe(true);
    const r = buildReplaySamples(a.points, a.durationSec);
    expect(r.every((p) => p.speedKmh === 0)).toBe(true);
    expect(r[r.length - 1].tMs).toBeGreaterThan(60000); // l'animation, elle, avance
  });
  it('le coach ne conclut pas à un volume insuffisant', () => {
    const plan = [0, 2].map((d) => ({ id: `s${d}`, userId: 'u', date: `2026-12-2${d}`, sport: 'trail', title: 'EF', sessionType: 'EF', phase: 'developpement', targetDurationMin: 90, intensityZone: 'Z2', targetLoad: 70, description: '', status: 'planned' })) as PlannedSession[];
    const a = { ...build(pts()), date: '2026-12-20' };
    const rec = generateAdaptiveRecommendation('u', 'direct', a, [a], plan);
    expect(rec.summary).toContain('durée inconnue');
    expect(rec.summary).not.toContain('inférieur');
  });
  it('anciennes durées inventées : reconnues et retirables ; une vraie sortie ne l’est jamais', () => {
    expect(hasInventedDuration(old())).toBe(true);
    expect(hasInventedDuration(build(pts()))).toBe(false);
    expect(hasInventedDuration(build(pts(18.35)))).toBe(false); // vraie sortie à 5:30 /km : elle a des heures
    expect(hasInventedDuration({ ...old(), durationSec: 2700 })).toBe(false); // durée donnée par la montre
    const fixed = withoutDuration(old());
    expect(hasInventedDuration(fixed)).toBe(false);
    expect(fixed).toMatchObject({ durationSec: 0, trainingLoad: 0, distanceKm: old().distanceKm, points: old().points });
  });
});
