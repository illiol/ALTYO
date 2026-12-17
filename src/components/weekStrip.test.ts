import { describe, it, expect } from 'vitest';
import { weekStates } from './WeekStrip';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const sess = (date: string, status: PlannedSession['status']) => ({ date, status }) as PlannedSession;
const act = (date: string) => ({ date }) as ActivityRecord;

describe('weekStates', () => {
  // mercredi 16 décembre 2026 → semaine du lundi 14 au dimanche 20
  const now = new Date(2026, 11, 16, 10);
  it('démarre le lundi et marque aujourd’hui', () => {
    const w = weekStates([], [], now);
    expect(w.map((d) => d.day)[0]).toBe('2026-12-14');
    expect(w[6].day).toBe('2026-12-20');
    expect(w.filter((d) => d.isToday).map((d) => d.day)).toEqual(['2026-12-16']);
  });
  it('réalisé = activité du jour ou séance validée ; prévu = séance planifiée', () => {
    const w = weekStates([sess('2026-12-15', 'completed'), sess('2026-12-17', 'planned'), sess('2026-12-18', 'rest')], [act('2026-12-14T07:00:00Z')], now);
    expect(w.map((d) => d.state)).toEqual(['done', 'done', 'none', 'planned', 'none', 'none', 'none']);
  });
});
