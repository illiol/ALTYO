import { describe, it, expect } from 'vitest';
import { feedbackProposal } from '../domain/feedbackAdjust';
import type { PlannedSession } from '../types/altyo';

const s = (id: string, date: string, zone: PlannedSession['intensityZone'], extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: `Séance ${id}`, sessionType: 'Seuil', phase: 'build', targetDurationMin: 60,
  intensityZone: zone, targetLoad: 60, description: '', status: 'planned', ...extra
} as PlannedSession);
const ctx = { userId: 'u', style: 'bienveillant' as const };

describe('Avis après séance', () => {
  it('trop dure : −15 % sur la prochaine séance du même genre, à valider', () => {
    const done = s('a', '2026-12-20', 'Z4', { status: 'completed', feedback: 'hard' });
    const r = feedbackProposal(done, [done, s('b', '2026-12-21', 'Z2'), s('c', '2026-12-23', 'Z4')], ctx)!;
    expect(r.proposedAction).toMatchObject({ type: 'reduce_volume', targetSessionId: 'c', deltaDurationMin: -10 });
    expect(r.status).toBe('pending');
  });
  it('pas pu finir : −25 %', () => {
    const done = s('a', '2026-12-20', 'Z5', { status: 'completed', feedback: 'failed' });
    expect(feedbackProposal(done, [done, s('c', '2026-12-23', 'Z4')], ctx)!.proposedAction.deltaDurationMin).toBe(-15);
  });
  it('trop facile : seulement à la deuxième fois de suite et si la forme le permet', () => {
    const prev = s('p', '2026-12-16', 'Z4', { status: 'completed', feedback: 'easy' });
    const done = s('a', '2026-12-20', 'Z4', { status: 'completed', feedback: 'easy' });
    const next = s('c', '2026-12-23', 'Z4');
    expect(feedbackProposal(done, [done, next], ctx)).toBeNull();
    expect(feedbackProposal(done, [prev, done, next], ctx)!.proposedAction).toMatchObject({ type: 'increase_volume', deltaDurationMin: 5 });
    expect(feedbackProposal(done, [prev, done, next], { ...ctx, readiness: { state: 'prudence', signals: [], missing: [] } })).toBeNull();
  });
  it('adaptée, ou aucune séance à venir : rien', () => {
    const ok = s('a', '2026-12-20', 'Z4', { status: 'completed', feedback: 'ok' });
    expect(feedbackProposal(ok, [ok, s('c', '2026-12-23', 'Z4')], ctx)).toBeNull();
    const hard = { ...ok, feedback: 'hard' as const };
    expect(feedbackProposal(hard, [hard], ctx)).toBeNull();
  });
});
