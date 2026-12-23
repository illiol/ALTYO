import { describe, it, expect } from 'vitest';
import { ridgePoints, weekHours } from '../domain/weekRidge';

const act = (date: string, h: number) => ({ date, durationSec: h * 3600, sport: 'trail' }) as any;
const ses = (date: string, min: number, status = 'planned') => ({ date, targetDurationMin: min, status }) as any;

describe('ligne de crête', () => {
  it('passé = sorties, semaine en cours = sorties + reste prévu, futur = prévu', () => {
    const w = weekHours([act('2026-12-15', 2), act('2026-12-21', 1)], [ses('2026-12-22', 60), ses('2026-12-23', 60, 'completed'), ses('2026-12-26', 180), ses('2026-12-30', 90)], '2026-12-23', 1, 1);
    expect(w.map((x) => x.start)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(w.map((x) => x.hours)).toEqual([2, 4, 1.5]); // la séance passée non faite et la séance validée ne comptent pas
  });
  it('la plus grosse semaine est le plus haut sommet, une semaine vide reste visible', () => {
    const p = ridgePoints([0, 4, 2], 300, 100);
    expect(Math.min(...p.map((q) => q[1]))).toBe(p.find((q) => q[0] === 150)![1]);
    expect(p.every(([x, y]) => x >= 0 && x <= 300 && y >= 0 && y < 100)).toBe(true);
    expect(ridgePoints([0, 0], 100, 50).every((q) => Number.isFinite(q[1]))).toBe(true);
  });
});
