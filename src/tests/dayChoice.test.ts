import { describe, expect, it } from 'vitest';
import { canGoEasy, easyVersion, missedChoice, originalVersion } from '../domain/dayChoice';
import type { PlannedSession } from '../types/altyo';

const T = '2027-01-09'; // samedi
const s = (o: Partial<PlannedSession> = {}): PlannedSession => ({ id: 'a', userId: 'u', date: T, sport: 'trail', title: 'Côtes', sessionType: 'Cotes', phase: 'developpement', targetDurationMin: 70, targetDistanceKm: 9, intensityZone: 'Z4', targetLoad: 77, description: 'Côtes courtes', exercises: ['x'], status: 'planned', ...o });

describe('30 minutes faciles à la place de la séance prévue', () => {
  it('allège la séance, garde le même jour et le même créneau, et on peut revenir en arrière sans rien perdre', () => {
    const plan = s({ startTime: '08:00', programId: 'p' }), easy = easyVersion(plan);
    expect(easy).toMatchObject({ id: 'a', date: T, startTime: '08:00', programId: 'p', targetDurationMin: 30, intensityZone: 'Z2', targetLoad: 26 });
    expect(easy.targetDistanceKm ?? easy.exercises).toBeUndefined();
    expect(canGoEasy(easy)).toBe(false);
    expect(originalVersion(JSON.parse(JSON.stringify(easy)))).toEqual(plan); // après un aller-retour par le stockage
  });
  it('proposée seulement quand elle change quelque chose', () => {
    expect(canGoEasy(s())).toBe(true);
    expect(canGoEasy(s({ intensityZone: 'Z2', targetDurationMin: 90 }))).toBe(true);
    expect(canGoEasy(s({ intensityZone: 'Z2', targetDurationMin: 40 }))).toBe(false);
    expect(canGoEasy(s({ sport: 'strength' }))).toBe(false);
  });
});

describe('séance qui n’a pas pu se faire', () => {
  const done = (id: string, date: string) => s({ id, date, status: 'completed' });
  it('rien à demander quand tout est fait', () => expect(missedChoice([done('b', '2027-01-07'), s()], T)).toBeNull());
  it('une seule : la garder la replace au prochain jour libre, l’oublier ne touche qu’à elle', () => {
    const plan = [done('b', '2027-01-05'), s({ id: 'm', date: '2027-01-07' }), s(), s({ id: 'c', date: '2027-01-10' })];
    const m = missedChoice(plan, T)!;
    expect(m).toMatchObject({ count: 1, to: '2027-01-11', session: { id: 'm' } });
    expect(m.keep!.find((x) => x.id === 'm')).toMatchObject({ date: '2027-01-11', status: 'planned' });
    expect(m.forget.map((x) => x.status)).toEqual(['completed', 'missed', 'planned', 'planned']);
    for (const next of [m.keep!, m.forget]) { expect(missedChoice(next, T)).toBeNull(); expect(next.filter((x) => !plan.includes(x)).map((x) => x.id)).toEqual(['m']); }
  });
  it('deux manquées, trois faites : une question à la fois, la réponse ne touche qu’à la première', () => {
    const plan = [done('1', '2027-01-03'), done('2', '2027-01-04'), done('3', '2027-01-05'), s({ id: 'm1', date: '2027-01-06' }), s({ id: 'm2', date: '2027-01-08' })];
    const m = missedChoice(plan, T)!;
    expect([m.count, m.session.id]).toEqual([1, 'm1']);
    expect(missedChoice(m.forget, T)!.session.id).toBe('m2');
  });
  it('plusieurs : garder le plan ne change pas les séances à venir, alléger les raccourcit', () => {
    const plan = [s({ id: 'm1', date: '2027-01-06' }), s({ id: 'm2', date: '2027-01-08' }), s({ id: 'n', date: '2027-01-11' })];
    const m = missedChoice(plan, T)!;
    expect(m.count).toBe(2);
    expect(m.forget.find((x) => x.id === 'n')!.targetDurationMin).toBe(70);
    expect(m.keep!.find((x) => x.id === 'n')!.targetDurationMin).toBe(55);
    expect(missedChoice(m.keep!, T)).toBeNull();
  });
  it('aucun jour libre : seul « L’oublier » est proposé', () => {
    const full = Array.from({ length: 7 }, (_, i) => s({ id: `f${i}`, date: `2027-01-${String(9 + i).padStart(2, '0')}` }));
    const m = missedChoice([done('b', '2027-01-04'), done('b2', '2027-01-05'), s({ id: 'm', date: '2027-01-07' }), ...full], T)!;
    expect(m.keep).toBeUndefined();
  });
});
