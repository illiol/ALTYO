import { describe, it, expect } from 'vitest';
import { generateMultiWeekProgram } from '../domain/coachingEngine';
import { pickStrengthDay, strengthTemplate } from '../domain/strengthSessions';
import type { PlannedSession } from '../types/altyo';

const base = {
  userId: 'u', title: 'Prépa', sport: 'trail' as const, experienceYears: 2,
  goalDate: new Date(Date.now() + 56 * 86400000).toISOString().slice(0, 10), daysPerWeek: 4, weeklyHours: 5,
  preferences: '', constraints: ''
};
const gen = (extra = {}) => generateMultiWeekProgram({ ...base, ...extra });
const renfo = (s: PlannedSession[]) => s.filter((x) => x.sessionType === 'renforcement');

describe('séances de renforcement dans le plan', () => {
  it('désactivé : plan identique, aucune séance de renforcement', () => {
    const off = gen().sessions, offFalse = gen({ strength: false }).sessions;
    expect(renfo(off)).toHaveLength(0);
    expect(offFalse).toHaveLength(off.length);
  });
  it('activé : une par semaine sauf affûtage, jamais le même jour qu’une autre séance, avec exercices', () => {
    const { sessions } = gen({ strength: true });
    const main = sessions.filter((s) => s.sessionType !== 'renforcement');
    const r = renfo(sessions);
    expect(r.length).toBe(7); // 8 semaines, dernière = affûtage
    for (const s of r) {
      expect(s.sport).toBe('strength');
      expect(s.exercises!.length).toBeGreaterThanOrEqual(7);
      expect(main.some((m) => m.date === s.date)).toBe(false);
      expect(s.targetDurationMin).toBeGreaterThanOrEqual(30);
    }
    expect(new Set(r.map((s) => s.date)).size).toBe(r.length);
    expect(r.some((s) => s.phase === 'affutage')).toBe(false);
  });
  it('semaine allégée : version allégée', () => {
    const r = renfo(gen({ strength: true }).sessions);
    expect(r.filter((s) => s.title.includes('(allégé)')).length).toBe(r.filter((s) => s.phase === 'allegee').length);
    expect(r.some((s) => s.phase === 'allegee')).toBe(true);
  });
  it('sports de force : rien d’ajouté', () => {
    expect(renfo(gen({ strength: true, sport: 'strength' }).sessions)).toHaveLength(0);
  });
  it('7 séances par semaine : pas de jour libre, pas de renforcement', () => {
    expect(renfo(gen({ strength: true, daysPerWeek: 7 }).sessions)).toHaveLength(0);
  });
});

describe('exercices adaptés', () => {
  const has = (t: { exercises: string[] }, w: string) => t.exercises.some((e) => e.toLowerCase().includes(w));
  it('descente excentrique seulement pour un D+ visé élevé', () => {
    expect(has(strengthTemplate('trail', 'developpement', 1800), 'excentrique')).toBe(true);
    expect(has(strengthTemplate('trail', 'developpement', 300), 'excentrique')).toBe(false);
    expect(has(strengthTemplate('trail', 'developpement'), 'excentrique')).toBe(false);
  });
  it('contenu propre à chaque sport', () => {
    expect(has(strengthTemplate('trail', 'developpement'), 'squat bulgare')).toBe(true);
    expect(has(strengthTemplate('road_cycling', 'developpement'), 'pont fessier')).toBe(true);
    expect(has(strengthTemplate('swimming', 'developpement'), 'épaule')).toBe(true);
    expect(has(strengthTemplate('swimming', 'developpement'), 'squat')).toBe(false);
  });
  it('allégé : 2 séries et 30 min', () => {
    const t = strengthTemplate('trail', 'allegee');
    expect(t.durationMin).toBe(30);
    expect(t.exercises.some((e) => e.includes('2 x 8 par jambe'))).toBe(true);
  });
});

describe('placement', () => {
  const day = (n: number) => `2027-01-${String(n).padStart(2, '0')}`;
  const sess = (d: string, zone: PlannedSession['intensityZone'], min: number) => ({ date: d, intensityZone: zone, targetDurationMin: min }) as PlannedSession;
  it('prend le jour libre le plus éloigné de la sortie longue et des séances dures', () => {
    const days = [4, 5, 6, 7, 8, 9, 10].map(day);
    const week = [sess(day(4), 'Z2', 60), sess(day(6), 'Z4', 50), sess(day(10), 'Z2', 120)];
    const busy = new Set(week.map((s) => s.date));
    expect(pickStrengthDay(days, week, busy)).toBe(day(8)); // 2 jours de la Z4 et 2 de la sortie longue
  });
  it('aucun jour libre : null', () => {
    const days = [day(4)];
    expect(pickStrengthDay(days, [sess(day(4), 'Z2', 60)], new Set([day(4)]))).toBeNull();
  });
});

describe('progression', () => {
  const allegeeSessions = (p: 'prudente' | 'standard' | 'ambitieuse') => gen({ progression: p }).sessions.filter((s) => s.phase === 'allegee').length;
  it('prudente : semaine allégée plus souvent ; standard et absent identiques', () => {
    expect(allegeeSessions('prudente')).toBeGreaterThan(allegeeSessions('standard'));
    expect(gen().sessions.map((s) => s.targetDurationMin)).toEqual(gen({ progression: 'standard' }).sessions.map((s) => s.targetDurationMin));
  });
  it('ambitieuse : volume plus élevé que prudente en fin de plan', () => {
    const total = (p: 'prudente' | 'ambitieuse') => gen({ progression: p }).sessions.reduce((t, s) => t + s.targetDurationMin, 0);
    expect(total('ambitieuse')).toBeGreaterThan(total('prudente'));
  });
  it('objectif : distance et D+ conservés, jalon lisible, sans description saisie', () => {
    const { program } = gen({ goalDistanceKm: 30, goalElevationGainM: 1800 });
    expect(program.goalDistanceKm).toBe(30);
    expect(program.goalElevationGainM).toBe(1800);
    expect(program.milestones[0].label).toBe('Objectif : 30 km, 1\u202f800 m D+');
    expect(gen().program.milestones[0].label).toBe('Objectif : Prépa');
  });
});
