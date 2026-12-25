// Données de la montre → zones de FC réelles et conseils du coach
import { describe, it, expect } from 'vitest';
import { analyzeCompletedActivity, computeTrainingMetrics, effectiveMaxHr, hrZoneOf, hrZoneSeconds } from '../domain/coachingEngine';
import { stravaToActivity } from '../lib/cloudServices';
import { ActivityRecord, PlannedSession } from '../types/altyo';

const DAY = new Date().toISOString().slice(0, 10);
const T0 = Date.parse(`${DAY}T07:00:00Z`);

/** Séance de `min` minutes, 1 point / 10 s, FC donnée par hrAt(minute) */
function act(id: string, min: number, hrAt: (m: number) => number, extra: Partial<ActivityRecord> = {}): ActivityRecord {
  const points = Array.from({ length: min * 6 + 1 }, (_, i) => ({
    lat: 44.5 + i * 0.0002, lon: 6.5, ele: 900,
    time: new Date(T0 + i * 10_000).toISOString(), hr: hrAt(i / 6)
  }));
  return { ...stravaToActivity({ name: id, sport: 'running', points }, 'u1'), id, ...extra };
}

const session = (p: Partial<PlannedSession>): PlannedSession => ({
  id: 's1', userId: 'u1', date: DAY, sport: 'running', title: 'Fractionné 10x400', sessionType: 'vma',
  phase: 'developpement', targetDurationMin: 50, intensityZone: 'Z5', targetLoad: 70, description: '', status: 'planned', ...p
});

describe('Zones de FC (données montre)', () => {
  it('classe la FC en % de FC max', () => {
    expect([100, 120, 140, 160, 180].map((hr) => hrZoneOf(hr, 190))).toEqual(['Z1', 'Z2', 'Z3', 'Z4', 'Z5']);
  });

  it('temps par zone à partir des points, pauses > 30 s exclues', () => {
    const a = act('a', 30, (m) => (m < 15 ? 120 : 170)); // 15 min Z2, 15 min Z4 (FC max 190)
    a.points[100] = { ...a.points[100], time: new Date(Date.parse(a.points[100].time!) + 600_000).toISOString() };
    const z = hrZoneSeconds(a, 190)!;
    expect(Math.round(z.Z2 / 60)).toBe(15);
    expect(z.Z4 / 60).toBeGreaterThan(14);
    expect(z.Z1 + z.Z3 + z.Z5).toBe(0);
  });

  it('sans FC par point : FC moyenne sur toute la durée ; sans FC du tout : null', () => {
    const a = { ...act('b', 10, () => 0), avgHr: 160, durationSec: 600 }; // 84 % : Z4
    expect(hrZoneSeconds(a, 190)).toEqual({ Z1: 0, Z2: 0, Z3: 0, Z4: 600, Z5: 0 });
    expect(hrZoneSeconds({ ...a, avgHr: undefined }, 190)).toBeNull();
    expect(hrZoneSeconds(a, undefined)).toBeNull();
  });

  it('FC max : profil, sinon la plus haute relevée par la montre', () => {
    const list = [{ maxHr: 181 }, { maxHr: 176 }, {}] as ActivityRecord[];
    expect(effectiveMaxHr(190, list)).toBe(190);
    expect(effectiveMaxHr(undefined, list)).toBe(181);
    expect(effectiveMaxHr(undefined, [])).toBeUndefined();
  });

  it('répartition des intensités sur 7 jours calculée (plus de valeurs fixes)', () => {
    const m = computeTrainingMetrics([act('c', 20, () => 120), act('d', 20, () => 170)], 190);
    expect(m.zoneDistribution).toEqual({ Z1: 0, Z2: 50, Z3: 0, Z4: 50, Z5: 0 });
    expect(computeTrainingMetrics([act('e', 20, () => 0)], 190).zoneDistribution).toBeNull();
  });
});

describe('Coach : conseils selon les données de la montre', () => {
  it('séance intense puis séance intense prévue sous 48 h → récupération proposée', () => {
    const hard = act('dur', 40, () => 172, { trainingEffect: 4.2 });
    const rec = analyzeCompletedActivity(hard, [session({})], [hard], 'bienveillant', 190);
    expect(rec.proposedAction.type).toBe('add_recovery');
    expect(rec.proposedAction.targetSessionId).toBe('s1');
    expect(rec.summary).toContain('Z4-Z5');
    expect(rec.summary).toContain('4,2');
  });

  it('séance facile : le plan est maintenu', () => {
    const easy = act('facile', 40, () => 125);
    expect(analyzeCompletedActivity(easy, [session({})], [easy], 'bienveillant', 190).proposedAction.type).toBe('keep_plan');
  });

  it('trop de Z3 sur la semaine → conseil « sorties faciles vraiment faciles »', () => {
    const grey = act('grise', 40, () => 145);
    const rec = analyzeCompletedActivity(grey, [], [grey], 'bienveillant', 190);
    expect(rec.rationale).toContain('Z3');
    expect(rec.rationale).toContain('133 bpm');
  });
});
