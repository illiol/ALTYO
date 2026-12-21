import { describe, it, expect } from 'vitest';
import { addDays, addMonths, fmtHours, groupByDate, isoWeekNumber, monthGrid, rangeStats, weekDays, weekStart, yearMonths } from '../domain/planCalendar';
import type { PlannedSession } from '../types/altyo';

const s = (date: string, min: number, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id: date + min, userId: 'u', date, sport: 'running', title: 't', sessionType: 'x', phase: 'developpement',
  targetDurationMin: min, intensityZone: 'Z2', targetLoad: 10, description: '', status: 'planned', ...extra
});

describe('calendrier du plan', () => {
  it('le lundi de la semaine et les 7 jours', () => {
    expect(weekStart('2026-12-15')).toBe('2026-12-14'); // mardi -> lundi
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // dimanche -> lundi précédent
    expect(weekDays('2026-12-15')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
  it('numéro de semaine ISO', () => {
    expect(isoWeekNumber('2026-12-15')).toBe(51);
    expect(isoWeekNumber('2026-01-01')).toBe(1);
    expect(isoWeekNumber('2027-01-01')).toBe(53); // vendredi 1er janvier 2027 : encore la semaine 53 de 2026
  });
  it('addDays et addMonths franchissent mois et années', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-01');
  });
  it('grille de décembre 2026 : 5 semaines, du lundi 30 nov au dimanche 3 janvier', () => {
    const g = monthGrid('2026-12-15');
    expect(g.length).toBe(5);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0][0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(g[0][1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(g[4][6]).toEqual({ date: '2027-01-03', inMonth: false });
    expect(g.flat().filter((c) => c.inMonth).length).toBe(31);
  });
  it('février 2027 tient en 4 semaines', () => {
    expect(monthGrid('2027-02-10').length).toBe(4);
  });
  it('regroupe par jour, trié par heure de début', () => {
    const g = groupByDate([s('2026-12-15', 30), s('2026-12-15', 40, { startTime: '08:00' }), s('2026-12-16', 50)]);
    expect(g['2026-12-15'].map((x) => x.targetDurationMin)).toEqual([40, 30]);
    expect(Object.keys(g)).toHaveLength(2);
  });
  it('totaux d’une période : prévues et validées, bornes incluses', () => {
    const list = [s('2026-12-14', 60), s('2026-12-20', 30, { status: 'completed' }), s('2026-12-21', 99)];
    expect(rangeStats(list, '2026-12-14', '2026-12-20')).toEqual({ count: 2, plannedMin: 90, doneCount: 1, doneMin: 30 });
    expect(rangeStats([], '2026-12-14', '2026-12-20').count).toBe(0);
  });
  it('année : 12 mois depuis le mois courant, les mois sans plan restent à zéro', () => {
    const y = yearMonths('2026-12-15', [s('2026-12-15', 60), s('2027-02-09', 120)]);
    expect(y).toHaveLength(12);
    expect(y[0].start).toBe('2026-12-01');
    expect(y[0].end).toBe('2026-12-31');
    expect(y[1].count).toBe(0);
    expect(y[2].plannedMin).toBe(120);
    expect(y[11].start).toBe('2027-11-01');
  });
  it('durées lisibles', () => {
    expect(fmtHours(330)).toBe('5 h 30');
    expect(fmtHours(45)).toBe('45 min');
    expect(fmtHours(120)).toBe('2 h');
    expect(fmtHours(125)).toBe('2 h 05');
  });
});
