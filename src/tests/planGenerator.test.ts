import { describe, it, expect } from 'vitest';
import { generateMultiWeekProgram } from '../domain/coachingEngine';
import { validateSlots, describeSlots, slotMinutes, totalSlotHours } from '../domain/planSlots';
import type { DaySlot } from '../types/altyo';

const base = {
  userId: 'u', title: 'Prépa', sport: 'running' as const, experienceYears: 2, goalDescription: '10 km',
  goalDate: new Date(Date.now() + 42 * 86400000).toISOString().slice(0, 10), daysPerWeek: 3, weeklyHours: 5,
  preferences: '', constraints: '', limitations: ''
};
const isoDay = (iso: string) => (new Date(iso + 'T12:00:00').getDay() + 6) % 7 + 1;
const week0 = <T extends { date: string }>(sessions: T[]): T[] => {
  const first = sessions[0].date;
  return sessions.filter((s) => Date.parse(s.date) - Date.parse(first) < 7 * 86400000);
};

describe('Créneaux par jour', () => {
  const slots: DaySlot[] = [{ day: 2, start: '18:00', end: '19:00' }, { day: 4, start: '12:15', end: '13:00' }, { day: 6, start: '08:00', end: '11:30' }, { day: 7, start: '09:00', end: '10:00' }];

  it('les séances tombent sur les bons jours, à l’heure du créneau, sans dépasser sa durée', () => {
    const { sessions } = generateMultiWeekProgram({ ...base, availability: slots });
    for (const s of sessions) {
      const slot = slots.find((x) => x.day === isoDay(s.date))!;
      expect(slot).toBeTruthy();
      expect(s.startTime).toBe(slot.start);
      expect(s.targetDurationMin).toBeLessThanOrEqual(slotMinutes(slot));
      expect(s.date >= new Date().toISOString().slice(0, 10)).toBe(true);
    }
  });

  it('trois séances par semaine : les trois créneaux les plus longs ; la plus longue reçoit la sortie longue', () => {
    const { sessions } = generateMultiWeekProgram({ ...base, availability: slots });
    const w = week0(sessions);
    expect(w).toHaveLength(3);
    expect(new Set(w.map((s) => isoDay(s.date)))).toEqual(new Set([2, 6, 7]));
    const longestDay = w.find((s) => isoDay(s.date) === 6)!;
    expect(longestDay.sessionType).toBe('Sortie longue');
    expect(longestDay.targetDurationMin).toBeGreaterThanOrEqual(w.find((s) => isoDay(s.date) === 2)!.targetDurationMin);
  });

  it('sans créneaux : comportement habituel (le nombre de séances par semaine est respecté)', () => {
    const { sessions } = generateMultiWeekProgram({ ...base });
    expect(week0(sessions).length).toBeGreaterThanOrEqual(3);
    expect(sessions.every((s) => s.startTime === undefined)).toBe(true);
  });

  it('validation : fin avant début, trop court, doublon, heure invalide', () => {
    expect(validateSlots(slots)).toBeNull();
    expect(validateSlots([{ day: 1, start: '19:00', end: '18:00' }])).toMatch(/Lundi/);
    expect(validateSlots([{ day: 3, start: '18:00', end: '18:10' }])).toMatch(/au moins 25/);
    expect(validateSlots([{ day: 3, start: '18:00', end: '19:00' }, { day: 3, start: '07:00', end: '08:00' }])).toMatch(/un seul créneau/);
    expect(validateSlots([{ day: 3, start: '25:00', end: '26:00' }])).toMatch(/invalides/);
  });
  it('texte et total', () => {
    expect(describeSlots(slots)).toBe('Mar. 18:00–19:00 · Jeu. 12:15–13:00 · Sam. 08:00–11:30 · Dim. 09:00–10:00');
    expect(totalSlotHours(slots)).toBe(6.3);
  });
});

describe('Distance hebdomadaire', () => {
  it('pilote les durées : 40 km/semaine en course = environ 40 km planifiés en première semaine', () => {
    const { sessions } = generateMultiWeekProgram({ ...base, weeklyDistanceKm: 40, daysPerWeek: 4 });
    const km = week0(sessions).reduce((t, s) => t + (s.targetDistanceKm ?? 0), 0);
    expect(km).toBeGreaterThan(36);
    expect(km).toBeLessThan(44);
  });
  it('plus de kilomètres = plus de minutes', () => {
    const a = generateMultiWeekProgram({ ...base, weeklyDistanceKm: 20 }).sessions;
    const b = generateMultiWeekProgram({ ...base, weeklyDistanceKm: 60 }).sessions;
    expect(b[0].targetDurationMin).toBeGreaterThan(a[0].targetDurationMin);
  });
  it('sport sans allure de référence : la distance est ignorée, les heures servent', () => {
    const { sessions } = generateMultiWeekProgram({ ...base, sport: 'swimming', weeklyDistanceKm: 99 });
    expect(sessions[0].targetDistanceKm).toBeUndefined();
  });
});
