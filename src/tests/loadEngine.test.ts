import { describe, it, expect } from 'vitest';
import { computeLoad, readinessOf, trimpOf } from '../lib/loadEngine';
import { computeTrainingMetrics } from '../lib/coachingEngine';
import type { ActivityRecord, WellnessEntry } from '../types/altyo';

const NOW = Date.parse('2026-12-15T12:00:00Z');
const dayStr = (ago: number) => new Date(NOW - ago * 86400000).toISOString().slice(0, 10);

// Séance de 60 min à FC constante (1 point / 10 s) ; hr = 130 pour FC max 190 → 68 % = Z2
function act(daysAgo: number, hr: number | undefined, over: Partial<ActivityRecord> = {}): ActivityRecord {
  const start = NOW - daysAgo * 86400000 - 3600000;
  const points = Array.from({ length: 361 }, (_, i) => ({
    lat: 45, lon: 6 + i * 1e-4, ele: 1000, hr, time: new Date(start + i * 10000).toISOString()
  }));
  return {
    id: `a${daysAgo}${hr}`, userId: 'u', title: 't', sport: 'running', date: dayStr(daysAgo), durationSec: 3600, distanceKm: 10,
    elevationGainM: 0, elevationLossM: 0, maxEleM: 1000, minEleM: 1000, avgSpeedKmh: 10, trainingLoad: 51, source: 'gpx',
    hash: `h${daysAgo}${hr}`, points, splits: [], ...over
  } as ActivityRecord;
}

describe('TRIMP (Edwards)', () => {
  it('60 min en Z2 = 120 ; en Z4 = 240', () => {
    expect(trimpOf(act(1, 130), 190)?.value).toBe(120);
    expect(trimpOf(act(1, 160), 190)?.value).toBe(240);
  });
  it('sans FC ou sans FC max : indisponible (null), jamais inventé', () => {
    expect(trimpOf(act(1, undefined), 190)).toBeNull();
    expect(trimpOf(act(1, 130), undefined)).toBeNull();
  });
  it('FC moyenne seule : calculé mais signalé « moyenne »', () => {
    const a = act(1, undefined, { avgHr: 130, points: [] });
    expect(trimpOf(a, 190)).toEqual({ value: 120, basis: 'moyenne' });
  });
});

describe('Charge : CTL / ATL / ACWR / monotonie', () => {
  it('aucune séance : tout est indisponible, pas de valeur par défaut', () => {
    const l = computeLoad([], 190, NOW);
    expect(l).toMatchObject({ loadBasis: null, ctl: null, atl: null, tsb: null, acwr: null, monotony: null });
  });
  it('les séances sans FC sont exclues quand d’autres en ont ; couverture indiquée', () => {
    const l = computeLoad([act(1, 130), act(2, undefined)], 190, NOW);
    expect(l.loadBasis).toBe('trimp');
    expect(l.loadUsed).toBe(1);
    expect(l.loadTotal).toBe(2);
  });
  it('aucune FC nulle part : charge estimée, étiquetée', () => {
    expect(computeLoad([act(1, undefined)], 190, NOW).loadBasis).toBe('estimee');
  });
  it('ACWR : indisponible sous 28 jours d’historique, calculé au-delà', () => {
    expect(computeLoad([act(1, 130), act(3, 130)], 190, NOW).acwr).toBeNull();
    // une séance de 120 chaque jour pendant 35 jours → charge régulière → ACWR = 1
    const days = Array.from({ length: 35 }, (_, i) => act(i, 130));
    const l = computeLoad(days, 190, NOW);
    expect(l.acwr).toBe(1);
    expect(l.historyDays).toBe(34);
  });
  it('monotonie : charge identique 7 jours de suite → écart nul → indisponible ; une seule séance → bas', () => {
    expect(computeLoad(Array.from({ length: 7 }, (_, i) => act(i, 130)), 190, NOW).monotony).toBeNull();
    const one = computeLoad([act(0, 130)], 190, NOW);
    expect(one.monotony).toBeLessThan(0.5);
    expect(one.strain).toBe(Math.round(120 * one.monotony!));
  });
  it('CTL monte lentement, ATL vite (moyennes exponentielles)', () => {
    const l = computeLoad(Array.from({ length: 10 }, (_, i) => act(i, 130)), 190, NOW);
    expect(l.atl!).toBeGreaterThan(l.ctl!);
    expect(l.tsb).toBe(l.ctl! - l.atl!);
  });
  it('computeTrainingMetrics garde sa forme et ajoute la charge', () => {
    const m = computeTrainingMetrics([act(1, 130)], 190, NOW);
    expect(m.weeklyDistanceKm).toBe(10);
    expect(m.loadBasis).toBe('trimp');
  });
});

describe('Récupération (3 états, signaux réels uniquement)', () => {
  const wellness = (o: Partial<WellnessEntry> = {}): WellnessEntry =>
    ({ date: dayStr(0), fatigueScore: 3, sleepHours: 8, sleepQuality: 4, soreness: 2, hydrationLiters: 2, stressLevel: 2, ...o });

  it('sans signaux suffisants : indisponible, avec ce qui manque', () => {
    const r = readinessOf({ acwr: null, monotony: null }, undefined, NOW);
    expect(r.state).toBe('indisponible');
    expect(r.missing.length).toBe(3);
  });
  it('ressenti du jour seul suffit (3 signaux) : normal', () => {
    expect(readinessOf({ acwr: null, monotony: null }, wellness(), NOW).state).toBe('normal');
  });
  it('un ressenti ancien de plus de 3 jours n’est pas utilisé', () => {
    expect(readinessOf({ acwr: 1, monotony: 1 }, wellness({ date: dayStr(5), fatigueScore: 9 }), NOW).state).toBe('normal');
  });
  it('le pire signal l’emporte', () => {
    expect(readinessOf({ acwr: 1.4, monotony: 1 }, undefined, NOW).state).toBe('prudence');
    expect(readinessOf({ acwr: 1.6, monotony: 1 }, undefined, NOW).state).toBe('recuperation');
    expect(readinessOf({ acwr: 1, monotony: 1 }, wellness({ fatigueScore: 8 }), NOW).state).toBe('recuperation');
    expect(readinessOf({ acwr: 1, monotony: 2.4 }, undefined, NOW).state).toBe('prudence');
    expect(readinessOf({ acwr: 1, monotony: 1 }, wellness({ sleepHours: 5 }), NOW).state).toBe('prudence');
  });
});
