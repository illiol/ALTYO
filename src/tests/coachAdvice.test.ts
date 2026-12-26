import { describe, it, expect } from 'vitest';
import { adviceFacts, dailyAdvice, spaceHardSessions } from '../domain/coachAdvice';
import { computeLoad, type Readiness } from '../domain/loadEngine';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

// Jeux synthétiques uniquement (aucune donnée réelle d'utilisateur).
const NOW = Date.parse('2026-12-15T12:00:00Z');
const TODAY = '2026-12-15';
const dayStr = (ago: number) => new Date(NOW - ago * 86400000).toISOString().slice(0, 10);

function act(daysAgo: number, o: { hr?: number; min?: number; gain?: number } = {}): ActivityRecord {
  const min = o.min ?? 60, start = NOW - daysAgo * 86400000 - min * 60000;
  const points = Array.from({ length: min * 6 + 1 }, (_, i) => ({ lat: 45, lon: 6 + i * 1e-4, ele: 1000, hr: o.hr, time: new Date(start + i * 10000).toISOString() }));
  return {
    id: `a${daysAgo}`, userId: 'u', title: 'Sortie', sport: 'trail', date: dayStr(daysAgo), durationSec: min * 60, distanceKm: 10,
    elevationGainM: o.gain ?? 300, elevationLossM: o.gain ?? 300, maxEleM: 1000, minEleM: 1000, avgSpeedKmh: 10, trainingLoad: 50,
    source: 'gpx', hash: `h${daysAgo}`, points, splits: []
  } as ActivityRecord;
}
const sess = (daysAgo: number, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `s${daysAgo}${o.title ?? ''}`, userId: 'u', date: dayStr(daysAgo), sport: 'running', title: 'Endurance', sessionType: 'endurance',
  phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: '', status: 'planned', ...o
});
const normalReadiness: Readiness = { state: 'normal', signals: [{ id: 'charge', label: 'Charge', value: 'stable', verdict: 'normal' }], missing: [] };

function advise(activities: ActivityRecord[], sessions: PlannedSession[] = [], readiness: Readiness | null = normalReadiness, maxHr: number | undefined = 190) {
  const load = computeLoad(activities, maxHr, NOW);
  const f = adviceFacts({ today: TODAY, activities, sessions, load, readiness });
  return { f, a: dailyAdvice(f, TODAY) };
}
// 6 semaines régulières : une sortie tous les 2 jours, 60 min en Z2, 300 m D+
const regular = (from = 1, to = 42, o: Parameters<typeof act>[1] = { hr: 130 }) => Array.from({ length: 42 }, (_, k) => k + 1).filter((d) => d >= from && d <= to && d % 2 === 1).map((d) => act(d, o));

describe('Conseil explicable : forme commune', () => {
  it('toujours un conseil, un pourquoi chiffré et une alternative', () => {
    const { a } = advise(regular(), [sess(0, { title: 'Footing' })]);
    expect(a.conseil.length).toBeGreaterThan(10);
    expect(a.alternative.length).toBeGreaterThan(10);
    expect(a.pourquoi.join(' ')).toMatch(/\d/);
  });
});

describe('Conseil explicable : jeux synthétiques', () => {
  it('semaine normale : faire la séance prévue', () => {
    const { a } = advise(regular(), [sess(0, { title: 'Footing', targetDurationMin: 50 })]);
    expect(a.kind).toBe('seance');
    expect(a.conseil).toContain('« Footing » (50 min, Z2)');
    expect(a.pourquoi[0]).toMatch(/Charge des 7 derniers jours [+−]\d+ % par rapport à ta moyenne des 28 jours \(rapport \d,\d\d\)/);
  });
  it('surcharge : repos ou très facile, chiffres à l’appui, séance de récupération proposée', () => {
    // 5 semaines faciles puis 6 jours de suite longs et durs
    const acts = [...regular(8, 42), ...[1, 2, 3, 4, 5, 6].map((d) => act(d, { hr: 165, min: 120 }))];
    const { f, a } = advise(acts);
    expect(f.acwr!).toBeGreaterThan(1.5);
    expect(a.kind).toBe('surcharge');
    expect(a.pourquoi.join(' ')).toMatch(/\+\d+ % par rapport à ta moyenne des 28 jours/);
    expect(a.session).toMatchObject({ zone: 'Z1', durationMin: 40 });
  });
  it('reprise après arrêt : séances courtes et faciles, durée de la coupure citée', () => {
    const acts = [...regular(25, 42), act(3), act(1)];
    const { f, a } = advise(acts);
    expect(f.breakDays).toBeGreaterThanOrEqual(14);
    expect(a.kind).toBe('reprise');
    expect(a.pourquoi[0]).toMatch(/^\d+ jours sans séance/);
  });
  it('données cardiaques absentes : conseil donné, charge signalée comme estimée', () => {
    const { a } = advise(regular(1, 42, {}), [sess(0)]);
    expect(a.kind).toBe('seance');
    expect(a.pourquoi.join(' ')).toContain('charge estimée à partir de la durée et du dénivelé');
  });
  it('montre non synchronisée : d’abord synchroniser, car la charge est sous-estimée', () => {
    const acts = regular(5, 42);
    const { a } = advise(acts, [sess(2, { status: 'completed' }), sess(1, { status: 'completed' })]);
    expect(a.kind).toBe('sync');
    expect(a.pourquoi[0]).toMatch(/^2 séances validées sans sortie importée/);
  });
  it('douleur signalée il y a moins de 3 jours : pas d’intensité, et avis d’un professionnel si elle persiste', () => {
    const { a } = advise(regular(), [sess(1, { status: 'completed', pain: true, title: 'Fractionné' }), sess(0)]);
    expect(a.kind).toBe('douleur');
    expect(a.pourquoi[0]).toContain('« Fractionné »');
    expect(a.alternative).toContain('professionnel de santé');
  });
  it('montre pas à jour, mais douleur ou fatigue signalée : la prudence passe devant', () => {
    const late = [sess(2, { status: 'completed' }), sess(1, { status: 'completed', pain: true }), sess(0)];
    expect(advise(regular(5, 42), late).a.kind).toBe('douleur');
    const tired: Readiness = { state: 'prudence', signals: [{ id: 'fatigue', label: 'Fatigue déclarée', value: '7/10', verdict: 'prudence' }], missing: [] };
    expect(advise(regular(5, 42), [{ ...late[1], pain: undefined }, late[2]], tired).a.kind).toBe('prudence');
  });
  it('hausse brutale du dénivelé : alerte avec les deux chiffres', () => {
    const acts = [...regular(8, 42), act(1, { hr: 130, gain: 900 }), act(3, { hr: 130, gain: 900 }), act(5, { hr: 130, gain: 900 })];
    const { a } = advise(acts);
    expect(a.kind).toBe('denivele');
    expect(a.pourquoi[0]).toMatch(/2\s700 m, \+\d+ % par rapport à ta moyenne des 3 semaines précédentes \(1\s000 m\)/);
  });
  it('trop peu d’historique : ne juge pas la forme', () => {
    const { a } = advise([act(1, { hr: 130 })]);
    expect(a.kind).toBe('peu');
    expect(a.pourquoi[0]).toMatch(/il en faut 14/);
  });
  it('sortie en montagne : rappel des conditions datées et du renoncement', () => {
    const { a } = advise(regular(), [sess(0, { sport: 'trail', title: 'Sommet du Morgon' })]);
    expect(a.conditions).toMatch(/bulletin avalanche datés.*Dans le doute, renonce/);
  });
});

describe('Plan : jamais deux séances difficiles sans récupération', () => {
  it('la seconde de deux séances dures consécutives passe en zone 2 ; avec un jour entre elles, rien ne change', () => {
    const out = spaceHardSessions([sess(-1, { id: 'a', intensityZone: 'Z4' }), sess(-2, { id: 'b', intensityZone: 'Z5' }), sess(-4, { id: 'c', intensityZone: 'Z4' })]);
    expect(out.find((s) => s.id === 'a')!.intensityZone).toBe('Z4');
    expect(out.find((s) => s.id === 'b')!.intensityZone).toBe('Z2');
    expect(out.find((s) => s.id === 'c')!.intensityZone).toBe('Z4');
  });
});
