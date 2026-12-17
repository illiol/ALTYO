import { describe, it, expect } from 'vitest';
import { buildSessionFacts, factLines, fmtPace, isSessionAnalysis } from './sessionAnalysis';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const splits = (paces: number[]) => paces.map((p, i) => ({ km: i + 1, distanceKm: 1, durationSec: p * 60, paceMinPerKm: p, elevDiffM: 0, effortPaceMinPerKm: p }));
const act = (o: Partial<ActivityRecord> = {}): ActivityRecord => ({
  id: 'a1', userId: 'u', title: 'Sortie longue', sport: 'running', date: '2026-12-15T08:00:00Z', durationSec: 6000, distanceKm: 18, elevationGainM: 200, elevationLossM: 200,
  maxEleM: 0, minEleM: 0, avgPaceMinPerKm: 5.6, avgSpeedKmh: 10.7, avgHr: 148, trainingLoad: 120, source: 'fit', hash: 'h', points: [], splits: [], ...o
} as ActivityRecord);

describe('buildSessionFacts', () => {
  it('formate l’allure en m:ss', () => { expect(fmtPace(5.6)).toBe('5:36'); expect(fmtPace(5.2)).toBe('5:12'); });
  it('départ rapide : écart du 1er km et des deux moitiés', () => {
    const f = buildSessionFacts(act({ splits: splits([5.2, 5.6, 5.6, 5.6, 5.8, 5.8]) }), [], []);
    expect(f.splits!.firstKmPace).toBe('5:12');
    expect(f.splits!.firstKmDeltaSec).toBeLessThan(0);
    expect(f.splits!.secondHalfDeltaSec).toBeGreaterThan(0);
  });
  it('donnée absente : listée comme manquante, aucun champ inventé', () => {
    const f = buildSessionFacts(act({ avgHr: undefined, avgPaceMinPerKm: undefined, avgSpeedKmh: 0, distanceKm: 0 }), [], []);
    expect(f.avgPace).toBeUndefined();
    expect(f.avgHr).toBeUndefined();
    expect(f.missing).toEqual(expect.arrayContaining(['allure', 'fréquence cardiaque']));
  });
  it('rapproche la séance prévue du jour et la sortie comparable précédente', () => {
    const plan = { date: '2026-12-15', sport: 'running', title: 'Endurance', intensityZone: 'Z2', targetDurationMin: 80, status: 'planned' } as PlannedSession;
    const prev = act({ id: 'p', title: 'Sortie du 6', date: '2026-12-06T08:00:00Z', distanceKm: 17, avgPaceMinPerKm: 5.7, avgHr: 150 });
    const far = act({ id: 'f', title: 'Trop courte', date: '2026-12-10T08:00:00Z', distanceKm: 5 });
    const f = buildSessionFacts(act(), [act(), prev, far], [plan]);
    expect(f.planned!.durationDeltaPct).toBe(25); // 100 min pour 80 prévues
    expect(f.previous!.title).toBe('Sortie du 6');
    expect(f.previous!.paceDeltaSec).toBe(-6);
    expect(f.previous!.hrDelta).toBe(-2);
  });
  it('les phrases ne citent que des faits calculés', () => {
    const l = factLines(buildSessionFacts(act({ splits: splits([5.2, 5.6, 5.6, 5.6]) }), [], []));
    expect(l.join(' ')).toContain('Allure moyenne 5:36');
    expect(l.join(' ')).not.toMatch(/cadence|météo|puissance/i);
  });
});

describe('isSessionAnalysis', () => {
  const ok = { resume: 'Sortie régulière.', pointsForts: ['a'], axes: [], recommandations: ['b'], comparaison: null };
  it('accepte une structure complète, refuse le reste', () => {
    expect(isSessionAnalysis(ok)).toBe(true);
    expect(isSessionAnalysis({ ...ok, resume: '' })).toBe(false);
    expect(isSessionAnalysis({ ...ok, axes: 'x' })).toBe(false);
    expect(isSessionAnalysis({ ...ok, pointsForts: Array(6).fill('x') })).toBe(false);
    expect(isSessionAnalysis(null)).toBe(false);
  });
});
