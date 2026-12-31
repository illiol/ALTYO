import { describe, it, expect } from 'vitest';
import { computeLoad, formHistory, hrZoneSeconds, readinessOf, trimpOf } from '../domain/loadEngine';
import { computeTrainingMetrics } from '../domain/coachingEngine';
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

describe('Trace déjà lue', () => {
  const counted = () => {
    let reads = 0;
    const a = act(1, 130);
    const points = new Proxy(a.points, { get: (t, k, r) => { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
    return { a: { ...a, points }, reads: () => reads };
  };
  it('le résumé et la courbe de forme ne relisent pas les points, même avec un nouvel objet de repères', () => {
    const { a, reads } = counted();
    computeLoad([a], { max: 190, rest: 50 }, NOW);
    const once = reads();
    expect(once).toBeGreaterThan(0);
    computeLoad([{ ...a, title: 'renommée' }], { max: 190, rest: 50 }, NOW);
    formHistory([a], { max: 190, rest: 50 }, 56, NOW);
    expect(reads()).toBe(once);
  });
  it('repères cardiaques ou trace changés : le calcul est refait', () => {
    const a = act(1, 130);
    expect(trimpOf(a, 190)?.value).toBe(120);
    expect(trimpOf(a, 145)?.value).toBe(240); // 130 / 145 = 90 % : juste sous Z5
    expect(trimpOf(a, { max: 190, rest: 50 })?.value).toBe(60); // 57 % de la réserve : Z1
    expect(trimpOf({ ...a, points: act(1, 160).points }, 190)?.value).toBe(240);
    expect(trimpOf(a, 190)?.value).toBe(120);
  });
  it('modifier les zones reçues ne change pas la lecture suivante', () => {
    const a = act(1, 130);
    hrZoneSeconds(a, 190)!.Z2 = 0;
    expect(hrZoneSeconds(a, 190)!.Z2).toBe(3600);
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
    expect(r.missing.length).toBe(4); // ACWR, monotonie, ressenti, FC de repos / HRV
  });
  it('ressenti du jour seul suffit (3 signaux) : normal', () => {
    expect(readinessOf({ acwr: null, monotony: null }, wellness(), NOW).state).toBe('normal');
  });
  it('un seul signal : jamais « normal », mais « Fatigué » suffit pour être prudent', () => {
    const one = (fatigueScore: number) => readinessOf({ acwr: null, monotony: null }, { date: dayStr(0), fatigueScore }, NOW).state;
    expect([one(3), one(7), one(9)]).toEqual(['indisponible', 'prudence', 'recuperation']);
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
    // seul le sommeil est noté : ni fatigue ni courbatures supposées
    expect(readinessOf({ acwr: 1, monotony: 1 }, { date: dayStr(0), sleepHours: 5 }, NOW).signals.map((s) => s.id)).toEqual(['acwr', 'monotony', 'sleep']);
    expect(readinessOf({ acwr: 1, monotony: 1 }, { date: dayStr(0), hrvMs: 60 }, NOW).missing.some((m) => /Ressenti/.test(m))).toBe(true);
  });
});

describe('FC de repos et HRV (référence personnelle)', () => {
  // 10 jours de référence (J-4 à J-13) : FC repos 50, HRV 60 ms
  const base = Array.from({ length: 10 }, (_, i) => ({ date: dayStr(4 + i), restingHr: 50, hrvMs: 60 }));
  const ok = { acwr: 1, monotony: 1 };

  it('valeurs proches de la référence : normal, avec les deux signaux affichés', () => {
    const r = readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), restingHr: 51, hrvMs: 58 }]);
    expect(r.state).toBe('normal');
    expect(r.signals.map((s) => s.id)).toEqual(['acwr', 'monotony', 'restingHr', 'hrv']);
    expect(r.signals.find((s) => s.id === 'hrv')!.value).toBe('58 ms (référence 60, -3 %)');
  });
  it('FC de repos +6 bpm : prudence ; +12 bpm sur deux matins : récupération', () => {
    expect(readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), restingHr: 56 }]).state).toBe('prudence');
    expect(readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), restingHr: 62 }, { date: dayStr(1), restingHr: 62 }]).state).toBe('recuperation');
  });
  it('une seule mesure très dégradée ne suffit pas à conclure à la récupération', () => {
    expect(readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), hrvMs: 30 }]).state).toBe('prudence');
    expect(readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), hrvMs: 40 }, { date: dayStr(1), hrvMs: 40 }]).state).toBe('recuperation');
  });
  it('référence insuffisante ou mesure absente : pas de verdict, raison indiquée', () => {
    const r = readinessOf(ok, undefined, NOW, [...base.slice(0, 3), { date: dayStr(0), restingHr: 70 }]);
    expect(r.state).toBe('normal');
    expect(r.missing).toContain('FC de repos : 3 mesures sur 7 nécessaires pour établir ta référence');
    expect(r.missing).toContain('HRV : aucune mesure depuis 3 jours');
  });
  it('valeurs aberrantes ignorées (saisie erronée)', () => {
    const r = readinessOf(ok, undefined, NOW, [...base, { date: dayStr(0), restingHr: 500, hrvMs: 0 }]);
    expect(r.signals.map((s) => s.id)).toEqual(['acwr', 'monotony']);
  });
});

describe('Lot 3 : zones personnalisées (Karvonen) et charge par le ressenti', () => {
  it('avec la FC de repos, zones en % de la FC de réserve ; sans elle, en % de la FC max', async () => {
    const { hrZoneOf, hrAt } = await import('../domain/loadEngine');
    expect(hrZoneOf(130, 190)).toBe('Z2');                   // 68 % de la FC max
    expect(hrZoneOf(130, { max: 190, rest: 50 })).toBe('Z1'); // (130-50)/(190-50) = 57 % de la réserve
    expect(hrZoneOf(160, { max: 190, rest: 50 })).toBe('Z3'); // 79 %
    expect(hrAt({ max: 190, rest: 50 }, 0.7)).toBe(148);
    expect(hrAt(190, 0.7)).toBe(133);
  });
  it('FC de repos invraisemblable : ignorée, retour aux % de la FC max', async () => {
    const { hrZoneOf } = await import('../domain/loadEngine');
    expect(hrZoneOf(130, { max: 190, rest: 160 })).toBe('Z2');
    expect(hrZoneOf(130, { max: 190, rest: 12 })).toBe('Z2');
  });
  it('sans FC : charge = minutes × ressenti / 2 (barème des zones d’Edwards) ; la FC reste prioritaire', () => {
    expect(trimpOf(act(1, undefined, { rpe: 6 }), 190)).toEqual({ value: 180, basis: 'ressenti' });
    expect(trimpOf(act(1, 130, { rpe: 9 }), 190)?.basis).toBe('points');
    expect(trimpOf(act(1, undefined, { rpe: 0 }), 190)).toBeNull();
  });
  it('des sorties notées au ressenti comptent dans la charge, sans basculer en « estimée »', () => {
    const l = computeLoad([act(1, undefined, { rpe: 6 }), act(3, 130)], 190, NOW);
    expect(l.loadBasis).toBe('trimp');
    expect(l.loadUsed).toBe(2);
  });
});
