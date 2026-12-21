import { describe, it, expect } from 'vitest';
import { computeLoad, formHistory, plannedLoadOf, projectForm } from '../domain/loadEngine';
import { planAlerts } from '../lib/planPreview';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const NOW = Date.parse('2026-12-15T10:00:00Z');
const day = (n: number) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
const act = (d: string, load: number): ActivityRecord => ({ id: d, userId: 'u', title: 't', sport: 'running', date: d, durationSec: 3600, distanceKm: 10, trainingLoad: load, points: [], splits: [], source: 'fit' } as unknown as ActivityRecord);
const history = (n: number, step = 2) => Array.from({ length: Math.floor(n / step) }, (_, i) => act(day(i * step), 60));
const ses = (id: string, date: string, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: '', status: 'planned', ...o
});

describe('Courbe de forme', () => {
  it('le dernier point égale le résumé de charge (mêmes moyennes)', () => {
    const acts = history(80);
    const h = formHistory(acts, undefined, 56, NOW)!;
    const s = computeLoad(acts, undefined, NOW);
    expect(h.points).toHaveLength(56);
    expect(h.points[55]).toMatchObject({ date: day(0), ctl: s.ctl, atl: s.atl, tsb: s.tsb });
    expect(h.basis).toBe('estimee');
  });
  it('historique court : moins de points, jamais de valeur avant la première séance ; sans charge : null', () => {
    const h = formHistory(history(10), undefined, 56, NOW)!;
    expect(h.points.length).toBeLessThanOrEqual(11);
    expect(h.historyDays).toBeLessThan(11);
    expect(formHistory([], undefined, 56, NOW)).toBeNull();
  });
});

describe('Projection jusqu’au jour J', () => {
  const h = formHistory(history(80), undefined, 56, NOW)!;
  it('sans séance prévue la fatigue retombe plus vite que la forme : la fraîcheur monte', () => {
    const p = projectForm(h, [], day(0), '2026-12-29');
    expect(p).toHaveLength(14);
    expect(p[0].date).toBe('2026-12-16');
    expect(p[13].tsb).toBeGreaterThan(h.points[55].tsb);
  });
  it('des séances prévues chargées font baisser la fraîcheur ; seules les séances « prévues » comptent', () => {
    const none = projectForm(h, [], day(0), '2026-12-29')[13].tsb;
    const loaded = Array.from({ length: 13 }, (_, i) => ses('s' + i, `2026-12-${16 + i}`, { targetLoad: 120 }));
    expect(projectForm(h, loaded, day(0), '2026-12-29')[13].tsb).toBeLessThan(none);
    const done = loaded.map((s) => ({ ...s, status: 'completed' as const }));
    expect(projectForm(h, done, day(0), '2026-12-29')[13].tsb).toBe(none);
  });
  it('date passée, du jour ou trop lointaine : aucune projection', () => {
    expect(projectForm(h, [], day(0), day(0))).toEqual([]);
    expect(projectForm(h, [], day(0), '2026-12-01')).toEqual([]);
    expect(projectForm(h, [], day(0), '2028-01-01')).toEqual([]);
  });
  it('charge prévue : minutes × poids de la zone avec FC, charge du plan sinon', () => {
    expect(plannedLoadOf(ses('a', '2026-12-20', { targetDurationMin: 60, intensityZone: 'Z4' }), 'trimp')).toBe(240);
    expect(plannedLoadOf(ses('a', '2026-12-20', { targetLoad: 77 }), 'estimee')).toBe(77);
  });
});

describe('Alertes de charge du plan', () => {
  const week = (monday: string, minutes: number, extra: Partial<PlannedSession> = {}) => [ses('w' + monday, monday, { targetDurationMin: minutes, ...extra })];
  it('une semaine qui monte de plus de 15 % sur la plus chargée des 3 précédentes déclenche une alerte', () => {
    const plan = [...week('2026-12-14', 300), ...week('2026-12-21', 320), ...week('2026-12-28', 400)];
    const a = planAlerts(plan);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'volume', week: '2026-12-28' });
  });
  it('reprise normale après une semaine allégée : pas d’alerte', () => {
    expect(planAlerts([...week('2026-12-14', 300), ...week('2026-12-21', 216), ...week('2026-12-28', 310)])).toEqual([]);
  });
  it('deux séances dures à moins de 2 jours : alerte ; avec un jour facile entre elles ou en renforcement : aucune', () => {
    const hard = (id: string, date: string, o: Partial<PlannedSession> = {}) => ses(id, date, { intensityZone: 'Z4', ...o });
    expect(planAlerts([hard('a', '2026-12-15'), hard('b', '2026-12-16')]).map((x) => x.kind)).toEqual(['dures']);
    expect(planAlerts([hard('a', '2026-12-15'), hard('b', '2026-12-17')])).toEqual([]);
    expect(planAlerts([hard('a', '2026-12-15'), hard('b', '2026-12-16', { sport: 'strength' })])).toEqual([]);
  });
});
