// Juge les programmes comme le ferait un entraîneur, sur des centaines de combinaisons (sport, course, date, nombre de séances, créneaux).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTrainingPlan } from '../domain/coachingEngine';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { planAlerts, previewWeeks } from '../lib/planPreview';
import { addDays } from '../domain/planCalendar';
import { dayDiff, goalDateError, hasOldTrailLong, planWarnings, raceMinutes } from '../domain/planShape';
import type { DaySlot, PlannedSession, SportId, TrainingProgram } from '../types/altyo';

const TODAY = '2027-01-06'; // un mercredi
const prog = (over: Partial<TrainingProgram> = {}): TrainingProgram => ({
  id: 'p', userId: 'u', title: 'T', sport: 'trail', goalDescription: '', goalDate: addDays(TODAY, 84), daysPerWeek: 4, weeklyHours: 6,
  constraints: '', limitations: '', milestones: [], createdAt: '', ...over
});
const isHard = (s: PlannedSession) => ['Z3', 'Z4', 'Z5'].includes(s.intensityZone) && s.sport !== 'strength';
const longest = (l: PlannedSession[]) => Math.max(0, ...l.map((s) => s.targetDurationMin));
const minutes = (l: PlannedSession[]) => l.reduce((t, s) => t + s.targetDurationMin, 0);

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${TODAY}T10:00:00`)); });
afterEach(() => vi.useRealTimers());

const SPORTS: SportId[] = ['running', 'trail', 'road_cycling', 'mtb', 'gravel', 'hiking', 'swimming', 'triathlon', 'ski_touring', 'ski_nordic'];
const WEEKEND: DaySlot[] = [{ day: 2, start: '18:00', end: '19:00' }, { day: 4, start: '12:00', end: '13:00' }, { day: 6, start: '08:00', end: '12:00' }, { day: 7, start: '09:00', end: '11:00' }];
const RACES: Partial<TrainingProgram>[] = [{}, { goalDistanceKm: 10, goalElevationGainM: 200 }, { goalDistanceKm: 42, goalElevationGainM: 1800 }, { goalDistanceKm: 100, goalElevationGainM: 6000 }];

describe('règles d’entraîneur, pour tous les programmes', () => {
  for (const sport of SPORTS) it(`${SPORTS_CATALOG[sport].label}`, () => {
    const broken = new Map<string, string>(); // règle non tenue → premier programme en cause
    for (const race of RACES) for (const days of [3, 6, 10, 21, 36, 39, 56, 84, 119, 200, 300]) for (const n of [1, 2, 3, 4, 5, 7]) for (const availability of [undefined, WEEKEND]) for (const progression of ['prudente', 'ambitieuse'] as const) {
      const p = prog({ sport, daysPerWeek: n, availability, progression, goalDate: addDays(TODAY, days), ...race }), list = generateTrainingPlan(p);
      const rule = (name: string, ok: boolean) => { if (!ok && !broken.has(name)) broken.set(name, JSON.stringify({ race, days, n, slots: !!availability, progression })); };
      const left = list.map((s) => dayDiff(s.date, p.goalDate)), hard = list.filter(isHard);
      rule('au moins une séance dès 10 jours', days < 10 || list.length > 0);
      rule('rien dans le passé', list.every((s) => s.date >= TODAY));
      rule('rien la veille, le jour de la course ni après', left.every((d) => d >= 2));
      rule('le programme va jusqu’à la course', days < 10 || Math.min(...left) <= 8);
      rule('une seule séance par jour', new Set(list.map((s) => s.date)).size === list.length);
      rule('rien de difficile les 6 derniers jours', hard.every((s) => dayDiff(s.date, p.goalDate) >= 7));
      rule('jamais deux séances difficiles de suite', hard.every((s, i) => !i || dayDiff(hard[i - 1].date, s.date) > 1));
      rule('séances difficiles pas plus longues que leur modèle', hard.every((s) => s.targetDurationMin <= SPORTS_CATALOG[sport].sessionTypes.find((t) => t.type === s.sessionType)!.defaultMin * 1.1 + 5));
      rule('40 % du temps au plus dans les séances difficiles', list.length <= 8 || minutes(hard) <= minutes(list) * 0.4);
      rule('la plus longue sortie est facile', days < 21 || list.some((s) => s.targetDurationMin === longest(list) && !isHard(s)));
      const weeks = previewWeeks(list), top = Math.max(...weeks.map((w) => w.totalMin));
      rule('semaine de la course légère', days < 28 || minutes(list.filter((s) => dayDiff(s.date, p.goalDate) < 7)) <= top * 0.7);
      rule('le générateur ne déclenche pas ses propres alertes', planAlerts(list).length === 0);
      if (availability) rule('créneaux respectés', list.every((s) => { const slot = WEEKEND.find((w) => w.start === s.startTime)!; return s.targetDurationMin <= (Number(slot.end.slice(0, 2)) - Number(slot.start.slice(0, 2))) * 60; }));
    }
    expect(Object.fromEntries(broken)).toEqual({});
  });
});

describe('la course change le programme', () => {
  const plan = (o: Partial<TrainingProgram>) => generateTrainingPlan(prog(o));
  it('100 km et 6 000 m : sorties plus longues que pour 10 km et 200 m, avec du D+ et des week-ends enchaînés', () => {
    const base = { daysPerWeek: 5, weeklyHours: 9, goalDate: addDays(TODAY, 112) };
    const short = plan({ ...base, goalDistanceKm: 10, goalElevationGainM: 200 }), ultra = plan({ ...base, goalDistanceKm: 100, goalElevationGainM: 6000 });
    expect(longest(ultra)).toBeGreaterThan(longest(short) * 1.5);
    expect(ultra.some((s) => s.sessionType === 'Ultra')).toBe(true);
    expect(short.some((s) => s.sessionType === 'Ultra')).toBe(false);
    for (const s of ultra.filter((x) => x.sessionType === 'Ultra')) expect(ultra.find((x) => x.date === addDays(s.date, 1))?.sessionType).toBe('Sortie longue');
    expect(ultra.find((s) => s.sessionType === 'Sortie longue')!.description).toMatch(/Vise environ .* m de D\+/);
  });
  it('trail avec un créneau de 4 h le samedi : une sortie longue facile, plus des côtes', () => {
    const l = plan({ availability: WEEKEND });
    const sat = l.filter((s) => s.startTime === '08:00');
    expect(sat.length).toBeGreaterThan(8);
    expect(sat.every((s) => s.intensityZone === 'Z2')).toBe(true);
    expect(l.some((s) => s.sessionType === 'Cotes')).toBe(true);
  });
  it('course lointaine : moins de séances intenses au début, le programme va jusqu’à la course', () => {
    const goalDate = addDays(TODAY, 210), l = plan({ goalDate, daysPerWeek: 5 });
    expect(dayDiff(l[l.length - 1].date, goalDate)).toBeLessThanOrEqual(5);
    const perWeek = (from: number, to: number) => l.filter((s) => { const w = Math.floor(dayDiff(s.date, goalDate) / 7); return isHard(s) && w >= from && w < to; }).length / (to - from);
    expect(perWeek(17, 29)).toBeLessThan(perWeek(4, 15));
  });
});

describe('dates et avertissements', () => {
  it('date passée, trop proche ou trop lointaine : refus expliqué', () => {
    expect(goalDateError(addDays(TODAY, -1), TODAY)).toMatch(/au moins 3 jours/);
    expect(goalDateError(addDays(TODAY, 2), TODAY)).toMatch(/au moins 3 jours/);
    expect(goalDateError('', TODAY)).not.toBeNull();
    expect(goalDateError(addDays(TODAY, 400), TODAY)).toMatch(/un an/);
    expect(goalDateError(addDays(TODAY, 3), TODAY)).toBeNull();
  });
  it('100 km dans 5 semaines : délai et volume signalés ; 10 km dans 8 semaines : rien', () => {
    const a = prog({ goalDate: addDays(TODAY, 35), goalDistanceKm: 100, goalElevationGainM: 6000 });
    expect(planWarnings(a, generateTrainingPlan(a), TODAY)).toHaveLength(2);
    const b = prog({ goalDate: addDays(TODAY, 56), goalDistanceKm: 10, goalElevationGainM: 200 });
    expect(planWarnings(b, generateTrainingPlan(b), TODAY)).toEqual([]);
    expect(raceMinutes(b)).toBe(74);
  });
  it('repère un ancien programme trail (côtes à la place de la sortie longue), pas un nouveau', () => {
    const old = { id: 's', userId: 'u', date: addDays(TODAY, 3), sport: 'trail', title: '', sessionType: 'Cotes', phase: 'developpement', targetDurationMin: 190, intensityZone: 'Z4', targetLoad: 1, description: '', status: 'planned' } as PlannedSession;
    expect(hasOldTrailLong([old], TODAY)).toBe(true);
    expect(hasOldTrailLong(generateTrainingPlan(prog({ weeklyHours: 14 })), TODAY)).toBe(false);
  });
});
