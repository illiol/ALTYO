// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { buildChatContext, retryChat, sendChat } from '../lib/coachChat';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const act = { id: 'a1', title: 'Sortie', sport: 'running', date: '2026-12-15T08:00:00Z', durationSec: 3600, distanceKm: 10, elevationGainM: 50, avgPaceMinPerKm: 6, avgSpeedKmh: 10, avgHr: 150, trainingLoad: 80, points: [], splits: [] } as unknown as ActivityRecord;
const plan = (date: string, status = 'planned') => ({ date, status, sport: 'running', title: 'Séance ' + date, targetDurationMin: 45, intensityZone: 'Z2' }) as PlannedSession;
const store = () => JSON.parse(localStorage.getItem('altyo.coachChat.v1') || '[]');

describe('buildChatContext', () => {
  it('ne contient que des données réelles : 5 prochaines séances futures, mémoire seulement si présente', () => {
    const sessions = ['2026-12-10', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'].map((d) => plan(d)).concat(plan('2026-12-18', 'completed'));
    const c: any = buildChatContext({ activities: [act], sessions, memory: [], today: '2026-12-16' });
    expect(c.prochainesSeances).toHaveLength(5);
    expect(c.prochainesSeances[0].date).toBe('2026-12-17');
    expect(c.memoire).toBeUndefined();
    expect(c.septDerniersJours).toBeUndefined();
    expect(c.sortie.avgHr).toBe(150);
  });
  it('joint le rapport de la sortie quand on discute à partir de lui', () => {
    const analysis = { resume: 'ok', pointsForts: [], axes: [], recommandations: [], comparaison: null };
    const c: any = buildChatContext({ activities: [act], sessions: [], memory: [{ kind: 'blessure', text: 'genou' }], focus: { activity: act, analysis }, today: '2026-12-16' });
    expect(c.rapportDeLaSortie).toEqual(analysis);
    expect(c.memoire).toHaveLength(1);
  });
});

describe('sendChat', () => {
  beforeEach(() => localStorage.clear());
  it('conserve la conversation et n’envoie que les derniers messages', async () => {
    let sent: any[] = [];
    for (let i = 0; i < 8; i++) await sendChat(`q${i}`, {}, 'direct', async (_c, m) => { sent = m; return `r${i}`; });
    expect(store()).toHaveLength(16);
    expect(sent).toHaveLength(10);
    expect(sent[sent.length - 1]).toEqual({ role: 'user', text: 'q7' });
  });
  it('en cas d’échec la question reste, puis « Réessayer » obtient la réponse', async () => {
    await sendChat('Comment va ma forme ?', {}, 'direct', async () => { throw new Error('Quota atteint'); });
    expect(store().map((m: any) => m.role)).toEqual(['user']);
    await retryChat({}, 'direct', async () => 'Plutôt bien.');
    expect(store().map((m: any) => m.text)).toEqual(['Comment va ma forme ?', 'Plutôt bien.']);
  });
  it('refuse une réponse vide', async () => {
    await sendChat('Salut', {}, 'direct', async () => '  ');
    expect(store()).toHaveLength(1);
  });
});
