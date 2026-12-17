import { describe, it, expect } from 'vitest';
import type { ActivityRecord } from '../types/altyo';
import { filterJournal, groupByMonth, thumbPath } from '../lib/journal';

const A = (id: string, date: string, sport: string, title: string, km: number, dp: number) =>
  ({ id, date, sport, title, distanceKm: km, elevationGainM: dp, points: [] } as unknown as ActivityRecord);
const ACTS = [
  A('a', '2026-12-13', 'trail', 'Boucle Crêtes', 16.8, 940),
  A('b', '2026-12-10', 'road_cycling', 'Sortie Col', 58.4, 1120),
  A('c', '2026-11-29', 'trail', 'Sortie longue', 24.5, 1450)
];

describe('Journal des activités', () => {
  it('regroupe par mois (récent d’abord) avec les totaux', () => {
    const g = groupByMonth(ACTS);
    expect(g.map((x) => x.key)).toEqual(['2026-12', '2026-11']);
    expect(g[0].items).toHaveLength(2);
    expect(g[0].km).toBe(75.2);
    expect(g[0].gainM).toBe(2060);
    expect(g[0].label).toMatch(/^D.cembre 2026$/);
  });
  it('recherche sans accents ni casse, sur le titre et le sport ; filtre de sport', () => {
    expect(filterJournal(ACTS, { q: 'cretes', sport: 'all' }).map((a) => a.id)).toEqual(['a']);
    expect(filterJournal(ACTS, { q: 'SORTIE', sport: 'all' }).map((a) => a.id)).toEqual(['b', 'c']);
    expect(filterJournal(ACTS, { q: '', sport: 'trail' }).map((a) => a.id)).toEqual(['a', 'c']);
    expect(filterJournal(ACTS, { q: 'zzz', sport: 'all' })).toEqual([]);
  });
  it('mini-tracé : rien sans trace, tracé dans le cadre sinon', () => {
    expect(thumbPath([])).toBeNull();
    expect(thumbPath([{ lat: 45, lon: 6 }])).toBeNull();
    expect(thumbPath([{ lat: 45, lon: 6 }, { lat: 45, lon: 6 }])).toBeNull();
    const d = thumbPath([{ lat: 45, lon: 6 }, { lat: 45.01, lon: 6.01 }, { lat: 45.02, lon: 6 }], 62, 40)!;
    expect(d.startsWith('M')).toBe(true);
    const nums = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
    expect(nums.every((n, i) => (i % 2 === 0 ? n >= 0 && n <= 62 : n >= 0 && n <= 40))).toBe(true);
  });
});
