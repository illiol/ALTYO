import { describe, it, expect } from 'vitest';
import { recentLevel, startGuard } from '../domain/planLevel';
import type { ActivityRecord } from '../types/altyo';

const now = new Date('2026-12-15T12:00:00Z');
const act = (daysAgo: number, sport: string, km: number, gain: number, h: number) =>
  ({ id: 'a' + daysAgo + sport, sport, date: new Date(now.getTime() - daysAgo * 86400000).toISOString(), distanceKm: km, elevationGainM: gain, durationSec: h * 3600 }) as unknown as ActivityRecord;

describe('niveau réel (4 dernières semaines)', () => {
  it('indisponible sans sortie du sport (rien d’inventé)', () => {
    expect(recentLevel([], 'trail', now)).toBeNull();
    expect(recentLevel([act(3, 'running', 10, 100, 1)], 'trail', now)).toBeNull();
  });
  it('moyenne par semaine, sorties anciennes et futures ignorées', () => {
    const l = recentLevel([act(2, 'trail', 20, 800, 3), act(10, 'trail', 20, 400, 2), act(27, 'trail', 40, 400, 5), act(40, 'trail', 99, 9999, 9), act(-3, 'trail', 50, 50, 5)], 'trail', now)!;
    expect(l).toEqual({ count: 3, kmPerWeek: 20, gainPerWeek: 400, hoursPerWeek: 2.5 });
  });
});

describe('garde-fou +10 %', () => {
  it('rien jusqu’à +10 %, ou sans niveau connu', () => {
    expect(startGuard(33, 30, 'km')).toBeNull();
    expect(startGuard(30, 30, 'km')).toBeNull();
    expect(startGuard(80, undefined, 'km')).toBeNull();
    expect(startGuard(80, 0, 'km')).toBeNull();
  });
  it('alerte au-delà, avec le plafond conseillé', () => {
    const m = startGuard(40, 30, 'km')!;
    expect(m).toContain('33 %');
    expect(m).toContain('visez 33 km');
    expect(startGuard(8, 5, 'h')).toContain('visez 5.5 h');
  });
});
