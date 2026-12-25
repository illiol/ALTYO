import { describe, it, expect } from 'vitest';
import { periodCompare } from './stats';
import { trendPct } from '../domain/weeklySummary';
import type { ActivityRecord } from '../types/altyo';

const a = (date: string, km: number, min: number, elev: number, load = 50) =>
  ({ id: date + km, date: `${date}T08:00:00Z`, distanceKm: km, durationSec: min * 60, elevationGainM: elev, trainingLoad: load }) as ActivityRecord;

describe('periodCompare', () => {
  const acts = [a('2026-12-16', 10, 60, 100), a('2026-12-10', 5, 30, 50), a('2026-12-09', 8, 50, 0), a('2026-12-02', 20, 120, 400), a('2026-11-01', 99, 1, 1)];
  it('sépare la période courante, la précédente, et ignore le reste', () => {
    const r = periodCompare(acts, 7, '2026-12-16'); // courante : 10→16 déc ; précédente : 3→9 déc
    expect(r.current).toMatchObject({ count: 2, km: 15, durationMin: 90, elevM: 150 });
    expect(r.previous).toMatchObject({ count: 1, km: 8, durationMin: 50, elevM: 0 });
  });
  it('7 jours : la sortie du 2 déc. n’est dans aucune période', () => {
    expect(periodCompare(acts, 7, '2026-12-16').previous.km).toBe(8);
  });
  it('écart en % ; null sans base de comparaison', () => {
    expect(trendPct(15, 8)).toBe(88);
    expect(trendPct(5, 10)).toBe(-50);
    expect(trendPct(5, 0)).toBeNull();
    expect([trendPct(30, 10), trendPct(2924, 100)]).toEqual([200, null]); // période d'avant presque vide
    expect(periodCompare([], 30, '2026-12-16').current.count).toBe(0);
  });
});
