import { describe, it, expect } from 'vitest';
import { bilanStats, isRecentRecord, weekPct, type WeekSummary } from '../lib/stats';

const W = (plannedMin: number, doneMin: number, plannedSessions = 4, completedSessions = 4, doneElevationM = 0): WeekSummary =>
  ({ week: '2026-01-01', plannedSessions, completedSessions, plannedMin, plannedKm: 0, doneMin, doneKm: 10, doneElevationM, activityCount: 1 });

describe('Bilan prévu / réalisé', () => {
  it('pourcentage : aucun « 0 % » pour la semaine en cours sans activité, ni sans prévu', () => {
    expect(weekPct(W(300, 0), true)).toBeNull();
    expect(weekPct(W(300, 0), false)).toBe(0);
    expect(weekPct(W(0, 100), false)).toBeNull();
    expect(weekPct(W(300, 330), false)).toBe(110);
  });
  it('chiffres clés : la semaine en cours compte dans les totaux mais pas dans les taux', () => {
    // récente d'abord : [en cours, 100 %, 50 %, 110 %, 90 %]
    const s = bilanStats([W(300, 60, 4, 1), W(300, 300), W(300, 150, 4, 2), W(300, 330), W(300, 270)]);
    expect(s.doneMin).toBe(60 + 300 + 150 + 330 + 270);
    expect(s.weeksCounted).toBe(4);
    expect(s.weeksInTarget).toBe(3);
    expect(s.streak).toBe(1); // rompue par la semaine à 50 %
    expect(s.sessionsPlanned).toBe(16);
    expect(s.sessionsDone).toBe(14);
    expect(s.regularityPct).toBe(88);
  });
  it('sans séance prévue : régularité indisponible (null), série à 0', () => {
    const s = bilanStats([W(0, 0, 0, 0), W(0, 100, 0, 0)]);
    expect(s.regularityPct).toBeNull();
    expect(s.weeksCounted).toBe(0);
    expect(s.streak).toBe(0);
  });
  it('tendance du dénivelé : moitié récente contre moitié ancienne ; indisponible avec moins de 4 semaines terminées', () => {
    const up = bilanStats([W(0, 0, 0, 0), W(1, 1, 1, 1, 1200), W(1, 1, 1, 1, 1200), W(1, 1, 1, 1, 1000), W(1, 1, 1, 1, 1000)]);
    expect(up.elevationTrendPct).toBe(20);
    expect(bilanStats([W(0, 0, 0, 0), W(1, 1, 1, 1, 500), W(1, 1, 1, 1, 400)]).elevationTrendPct).toBeNull();
    expect(bilanStats([W(0, 0, 0, 0), W(1, 1, 1, 1, 0), W(1, 1, 1, 1, 0), W(1, 1, 1, 1, 0), W(1, 1, 1, 1, 0)]).elevationTrendPct).toBeNull();
  });
  it('record « nouveau » : moins de 30 jours, jamais dans le futur', () => {
    expect(isRecentRecord('2026-12-01T10:00:00Z', '2026-12-15')).toBe(true);
    expect(isRecentRecord('2026-11-01', '2026-12-15')).toBe(false);
    expect(isRecentRecord('2026-12-20', '2026-12-15')).toBe(false);
  });
});

import { plannedHoursByDay, recentRecords } from '../lib/stats';
describe('Bilan de la semaine', () => {
  it('prévu par jour : lundi d’abord, repos et autres semaines ignorés', () => {
    const S = (date: string, min: number, status = 'planned') => ({ date, targetDurationMin: min, status } as any);
    const h = plannedHoursByDay([S('2026-12-14', 90), S('2026-12-16', 60), S('2026-12-16', 30), S('2026-12-17', 120, 'rest'), S('2026-12-21', 60)], '2026-12-14');
    expect(h).toEqual([1.5, 0, 1.5, 0, 0, 0, 0]);
  });
  it('records récents : 3 plus récents tous sports confondus', () => {
    const e = (label: string, date: string) => ({ label, value: 1, unit: 'km', activityId: label, activityTitle: label, date } as any);
    const r = recentRecords([
      { sport: 'trail', count: 2, records: [e('a', '2026-12-01'), e('b', '2026-11-01')] },
      { sport: 'running', count: 1, records: [e('c', '2026-12-10'), e('d', '2026-10-01')] }
    ] as any);
    expect(r.map((x) => x.label)).toEqual(['c', 'a', 'b']);
    expect(r[0].sport).toBe('running');
  });
});

import { ageLabel } from '../lib/stats';
describe('Ancienneté d’un record', () => {
  it('libellés en jours, mois, ans ; vide dans le futur', () => {
    expect(ageLabel('2026-12-15', '2026-12-15')).toBe('aujourd’hui');
    expect(ageLabel('2026-12-14', '2026-12-15')).toBe('il y a 1 jour');
    expect(ageLabel('2026-12-05', '2026-12-15')).toBe('il y a 10 jours');
    expect(ageLabel('2026-09-15', '2026-12-15')).toBe('il y a 3 mois');
    expect(ageLabel('2025-12-14', '2026-12-15')).toBe('il y a 1 an');
    expect(ageLabel('2026-12-20', '2026-12-15')).toBe('');
  });
});
