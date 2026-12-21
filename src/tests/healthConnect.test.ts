// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { hcDailyReadings, hcSessionToActivity, mapHcExercise, HcSession } from '../lib/healthConnect';
import { mergeReadings, readinessOf } from '../domain/loadEngine';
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

describe('FC de repos et HRV lues dans Health Connect', () => {
  it('une valeur par jour : FC de repos la plus basse, HRV moyenne ; lignes invalides ignorées', () => {
    const r = hcDailyReadings([
      { type: 'restingHr', date: '2026-12-19', value: 52 },
      { type: 'restingHr', date: '2026-12-19', value: 49 },
      { type: 'hrv', date: '2026-12-19', value: 60 },
      { type: 'hrv', date: '2026-12-19', value: 65 },
      { type: 'hrv', date: '2026-12-20', value: 58 },
      { type: 'hrv', date: 'pas une date', value: 40 },
      { type: 'restingHr', date: '2026-12-20', value: NaN }
    ]);
    expect(r).toEqual([{ date: '2026-12-19', restingHr: 49, hrvMs: 63 }, { date: '2026-12-20', hrvMs: 58 }]);
  });

  it('la saisie manuelle l’emporte sur la montre, mesure par mesure', () => {
    const merged = mergeReadings(
      [{ date: '2026-12-20', hrvMs: 70 }, { date: '2026-12-18' }], // la 2e ligne (ressenti sans mesure) n'efface rien
      [{ date: '2026-12-20', restingHr: 50, hrvMs: 55 }, { date: '2026-12-18', restingHr: 51 }]
    );
    expect(merged).toEqual([{ date: '2026-12-20', restingHr: 50, hrvMs: 70 }, { date: '2026-12-18', restingHr: 51, hrvMs: undefined }]);
  });

  it('chaîne complète : 3 semaines de montre suffisent à établir la référence', () => {
    const NOW = Date.parse('2026-12-20T09:00:00Z');
    const day = (ago: number) => new Date(NOW - ago * 86400000).toISOString().slice(0, 10);
    const raw = [
      ...Array.from({ length: 20 }, (_, i) => ({ type: 'hrv' as const, date: day(4 + i), value: 60 })),
      { type: 'hrv' as const, date: day(0), value: 41 }, { type: 'hrv' as const, date: day(1), value: 43 }
    ];
    const r = readinessOf({ acwr: 1, monotony: 1 }, undefined, NOW, mergeReadings([], hcDailyReadings(raw)));
    expect(r.state).toBe('recuperation');
    expect(r.signals.find((s) => s.id === 'hrv')?.value).toBe('42 ms (référence 60, -30 %)');
  });
});
