import { describe, it, expect } from 'vitest';
import { proposeRecalibration } from '../domain/planRecalibrate';
import { previewWeeks, removeSession, shiftSession } from '../lib/planPreview';
import type { PlannedSession } from '../types/altyo';

const T = '2026-12-15'; // mardi
const s = (id: string, date: string, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2',
  targetLoad: 60, description: 'd', status: 'planned', ...o
});

describe('Recaler mon plan', () => {
  it('rien à proposer sans séance manquée', () => {
    const r = proposeRecalibration([s('a', '2026-12-12', { status: 'completed' }), s('b', '2026-12-18')], T);
    expect(r.mode).toBe('none');
    expect(r.next).toEqual([s('a', '2026-12-12', { status: 'completed' }), s('b', '2026-12-18')]);
  });
  it('une séance manquée : replacée sur le premier jour libre, sans toucher au reste', () => {
    const plan = [s('m', '2026-12-13'), s('f', '2026-12-12', { status: 'completed' }), s('x', '2026-12-15'), s('y', '2026-12-16')];
    const r = proposeRecalibration(plan, T);
    expect(r.mode).toBe('moved');
    expect(r.changes).toEqual([{ id: 'm', title: 'm', kind: 'move', from: '2026-12-13', to: '2026-12-17' }]);
    expect(r.next.find((x) => x.id === 'm')).toMatchObject({ date: '2026-12-17', status: 'planned' });
    expect(r.next.find((x) => x.id === 'x')!.date).toBe('2026-12-15');
    expect(plan.find((x) => x.id === 'm')!.date).toBe('2026-12-13'); // l'entrée n'est pas modifiée
  });
  it('semaine ratée : on n’y revient pas, les 7 prochains jours sont allégés de 20 %', () => {
    const plan = [s('m1', '2026-12-10'), s('m2', '2026-12-12'), s('a', '2026-12-16', { targetDurationMin: 90, targetLoad: 90 }), s('b', '2026-12-30')];
    const r = proposeRecalibration(plan, T);
    expect(r.mode).toBe('lighten');
    expect(r.next.filter((x) => x.status === 'missed').map((x) => x.id)).toEqual(['m1', 'm2']);
    expect(r.next.find((x) => x.id === 'a')).toMatchObject({ targetDurationMin: 70, targetLoad: 70 });
    expect(r.next.find((x) => x.id === 'b')!.targetDurationMin).toBe(60); // hors des 7 jours
  });
  it('2 manquées mais plus de séances faites : on replace plutôt que d’alléger ; puis plus de proposition', () => {
    const plan = [s('m1', '2026-12-10'), s('m2', '2026-12-11'), s('f1', '2026-12-09', { status: 'completed' }), s('f2', '2026-12-12', { status: 'completed' }), s('f3', '2026-12-13', { status: 'completed' })];
    const r = proposeRecalibration(plan, T);
    expect(r.mode).toBe('moved');
    expect(r.changes.map((c) => c.to)).toEqual(['2026-12-15', '2026-12-16']);
    expect(proposeRecalibration(r.next, T).mode).toBe('none');
  });
  it('aucun jour libre dans les 7 jours : la séance est abandonnée', () => {
    const busy = Array.from({ length: 7 }, (_, i) => s(`b${i}`, `2026-12-${15 + i}`));
    const r = proposeRecalibration([s('m', '2026-12-13'), ...busy], T);
    expect(r.changes).toMatchObject([{ kind: 'drop' }]);
    expect(r.next.find((x) => x.id === 'm')!.status).toBe('missed');
  });
});

describe('Aperçu du plan', () => {
  const plan = [s('a', '2026-12-15'), s('b', '2026-12-17'), s('c', '2026-12-22')];
  it('regroupe par semaine (lundi) avec le total de minutes', () => {
    const w = previewWeeks(plan);
    expect(w.map((x) => [x.start, x.sessions.length, x.totalMin])).toEqual([['2026-12-14', 2, 120], ['2026-12-21', 1, 60]]);
  });
  it('décale d’un jour et retire sans modifier l’original', () => {
    expect(shiftSession(plan, 'a', 1)[0].date).toBe('2026-12-16');
    expect(shiftSession(plan, 'a', -1)[0].date).toBe('2026-12-14');
    expect(removeSession(plan, 'b').map((x) => x.id)).toEqual(['a', 'c']);
    expect(plan[0].date).toBe('2026-12-15');
  });
});
