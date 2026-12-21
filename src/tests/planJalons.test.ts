import { describe, expect, it } from 'vitest';
import { generateMultiWeekProgram } from '../domain/coachingEngine';
import { planBOf } from '../lib/planB';

const base = { userId: 'u', title: 'Trail', sport: 'trail' as const, experienceYears: 2, daysPerWeek: 3, weeklyHours: 5, preferences: '', constraints: '' };
const goal = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

describe('séances jalons et plan B', () => {
  it('retitre un test de forme et une répétition générale, sans changer le nombre de séances ni la charge', () => {
    const a = generateMultiWeekProgram({ ...base, goalDate: goal(84), jalons: false }).sessions;
    const b = generateMultiWeekProgram({ ...base, goalDate: goal(84), jalons: true }).sessions;
    expect(b.length).toBe(a.length);
    expect(b.reduce((t, s) => t + s.targetLoad, 0)).toBe(a.reduce((t, s) => t + s.targetLoad, 0));
    expect(b.filter((s) => s.title === 'Jalon : répétition générale')).toHaveLength(1);
    expect(b.filter((s) => s.title === 'Jalon : test de forme')).toHaveLength(1);
    expect(a.some((s) => s.title.startsWith('Jalon'))).toBe(false);
  });
  it('plan B : 30 min maximum, plus court si la séance l’est déjà', () => {
    const [s] = generateMultiWeekProgram({ ...base, goalDate: goal(84) }).sessions;
    expect(planBOf({ ...s, targetDurationMin: 90, intensityZone: 'Z4' }).durationMin).toBe(30);
    expect(planBOf({ ...s, targetDurationMin: 25 }).durationMin).toBe(25);
  });
});
