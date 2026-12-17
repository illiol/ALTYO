import { describe, it, expect } from 'vitest';
import { analyzeCompletedActivity, applyProposalToSession } from '../lib/coachingEngine';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const act = (load: number): ActivityRecord => ({
  id: 'a', userId: 'u', title: 'Sortie longue', sport: 'trail', date: '2026-05-01', durationSec: 7200, distanceKm: 18, elevationGainM: 900,
  elevationLossM: 900, maxEleM: 2000, minEleM: 1000, avgSpeedKmh: 9, trainingLoad: load, source: 'gpx', hash: 'h', points: [], splits: []
} as ActivityRecord);
const session = (): PlannedSession => ({
  id: 's1', userId: 'u', date: '2026-05-03', sport: 'trail', title: 'Fractionné', sessionType: 'Fractionné', phase: 'developpement',
  targetDurationMin: 60, intensityZone: 'Z4', targetLoad: 70, description: '', status: 'planned'
});

describe('Propositions du coach en quatre blocs', () => {
  it('charge élevée : situation, modification, justification, conséquences chiffrées', () => {
    const rec = analyzeCompletedActivity(act(200), [session()], [], 'analytique');
    expect(rec.proposedAction.type).toBe('reduce_volume');
    expect(rec.situation).toContain('Sortie longue');
    expect(rec.situation).toContain('Fractionné');
    expect(rec.consequences).toContain('de 60 à 48 min'); // -20 %
    expect(rec.consequences).toContain('charge visée 70 → 60');
    expect(rec.consequences).toContain('déjà réalisées ne changent pas');
    expect(rec.proposedAction.label).not.toMatch(/Z2/); // la proposition ne promet plus un changement de zone qu'elle ne fait pas
  });

  it('les conséquences annoncées sont exactement celles appliquées', () => {
    const rec = analyzeCompletedActivity(act(200), [session()], [], 'analytique');
    const after = applyProposalToSession(session(), rec.proposedAction);
    expect([after.targetDurationMin, after.targetLoad, after.intensityZone]).toEqual([48, 60, 'Z4']);
  });

  it('récupération : zone Z1 annoncée et appliquée', () => {
    const after = applyProposalToSession(session(), { type: 'add_recovery', label: '', targetSessionId: 's1' });
    expect(after).toMatchObject({ intensityZone: 'Z1', targetDurationMin: 42, targetLoad: 42 });
    expect(after.title).toBe('Récupération : Fractionné');
  });

  it('rien à changer ou aucune séance à venir : « Aucune séance du plan n’est modifiée »', () => {
    const rec = analyzeCompletedActivity(act(40), [], [], 'analytique');
    expect(rec.situation).toContain('Aucune séance planifiée');
    expect(rec.consequences).toContain('Aucune séance du plan');
    const s = session();
    expect(applyProposalToSession(s, { type: 'keep_plan', label: '' })).toBe(s);
  });
});
