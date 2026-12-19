// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { hcSessionToActivity, mapHcExercise, HcSession } from '../lib/healthConnect';
import { mergeActivities } from '../lib/dedup';
import { buildActivityFromPoints } from '../lib/gpxParser';

const START = '2026-12-12T07:30:00Z';
const route = Array.from({ length: 600 }, (_, i) => ({
  lat: 45 + i * 0.00003,
  lon: 6,
  ele: 800 + i * 0.1,
  time: new Date(Date.parse(START) + i * 3000).toISOString()
}));
const base: HcSession = {
  id: 'abc-123',
  start: START,
  end: new Date(Date.parse(START) + 1800_000).toISOString(),
  exerciseType: 56,
  title: null,
  origin: 'com.sec.android.app.shealth',
  distanceM: 2000,
  avgHr: 141.6,
  maxHr: 170,
  routeStatus: 'consent_required'
};

describe('Health Connect (B)', () => {
  it('séance sans trace : résumé avec distance, FC, heure de départ et trace en attente', () => {
    const a = hcSessionToActivity(base, 'u1', 'trail');
    expect(a).toMatchObject({ sport: 'running', distanceKm: 2, durationSec: 1800, avgHr: 142, maxHr: 170, source: 'health_connect', startTime: START, hcRoutePending: true });
    expect(a.title).toMatch(/Samsung Health/);
    expect(a.points).toHaveLength(0);
  });

  it('séance avec trace : activité complète (splits, D+), FC de la montre conservée', () => {
    const a = hcSessionToActivity({ ...base, routeStatus: 'data', route }, 'u1', 'trail');
    expect(a.points).toHaveLength(600);
    expect(a.distanceKm).toBeGreaterThan(1.9);
    expect(a.elevationGainM).toBeGreaterThan(50);
    expect(a.avgHr).toBe(142);
    expect(a.hcRoutePending).toBeUndefined();
  });

  it('correspondance des sports', () => {
    expect(mapHcExercise(8, 'trail')).toBe('road_cycling');
    expect(mapHcExercise(37, 'trail')).toBe('hiking');
    expect(mapHcExercise(0, 'trail')).toBe('trail');
    expect(mapHcExercise(999, 'trail')).toBe('endurance_other');
  });

  it('anti-doublons : résumé Health Connect puis la même sortie via Strava → une seule activité, la trace gagne', () => {
    const summary = hcSessionToActivity(base, 'u1', 'trail');
    const strava = buildActivityFromPoints(
      route.map((p) => ({ ...p, ele: p.ele, time: new Date(Date.parse(p.time) + 20_000).toISOString() })),
      'Footing', 'u1', 'running', 'strava'
    );
    const merged = mergeActivities(mergeActivities([], [summary]).activities, [strava]);
    expect(merged.activities).toHaveLength(1);
    expect(merged.activities[0].source).toBe('strava');
    expect(merged.activities[0].id).toBe(summary.id);
  });

  it('re-synchro de la même séance : pas de doublon', () => {
    const a = hcSessionToActivity(base, 'u1', 'trail');
    expect(mergeActivities([a], [hcSessionToActivity(base, 'u1', 'trail')]).activities).toHaveLength(1);
  });
});
