import { describe, it, expect } from 'vitest';
import { fmtDateFr, phaseLabel, splitAgenda } from '../lib/agenda';
import type { PlannedSession } from '../types/altyo';

const s = (id: string, date: string, status: PlannedSession['status'] = 'planned'): PlannedSession =>
  ({ id, userId: 'u', date, sport: 'trail', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: '', status } as PlannedSession);

describe('Agenda', () => {
  it('à venir trié du plus proche au plus lointain, aujourd’hui compris ; passé du plus récent au plus ancien', () => {
    const r = splitAgenda([s('c', '2026-12-18'), s('a', '2026-12-16'), s('t', '2026-12-15'), s('p1', '2026-12-10', 'completed'), s('p2', '2026-12-12')], '2026-12-15');
    expect(r.upcoming.map((x) => x.id)).toEqual(['t', 'a', 'c']);
    expect(r.past.map((x) => x.id)).toEqual(['p2', 'p1']);
    expect(r.missed).toBe(1); // p2 jamais validée
  });
  it('ne modifie pas la liste d’origine et gère le vide', () => {
    const src = [s('b', '2026-12-20'), s('a', '2026-12-16')];
    splitAgenda(src, '2026-12-15');
    expect(src.map((x) => x.id)).toEqual(['b', 'a']);
    expect(splitAgenda([], '2026-12-15')).toEqual({ upcoming: [], past: [], missed: 0 });
  });
  it('dates en français, sans décalage de jour, valeur illisible conservée', () => {
    expect(fmtDateFr('2026-12-16')).toMatch(/^mer\.? 16 déc/);
    expect(fmtDateFr('2026-01-01T23:59:00Z')).toMatch(/1 janv/);
    expect(fmtDateFr('n’importe quoi')).toBe('n’importe quoi');
  });
  it('phases lisibles avec accents ; inconnue conservée', () => {
    expect(phaseLabel('developpement')).toBe('Développement');
    expect(phaseLabel('affutage')).toBe('Affûtage');
    expect(phaseLabel('recuperation')).toBe('Récupération');
    expect(phaseLabel('autre')).toBe('autre');
  });
});
