import { describe, it, expect } from 'vitest';
import { analyzeCompletedActivity, applyProposalToSession } from '../domain/coachingEngine';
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

describe('Adaptation guidée par l’état de forme (FC de repos, HRV, ressenti)', () => {
  const tired = (state: 'prudence' | 'recuperation') => ({
    state, missing: [],
    signals: [
      { id: 'acwr', label: 'Charge récente / habituelle', value: 'ACWR 1', verdict: 'normal' as const },
      { id: 'hrv', label: 'HRV (variabilité cardiaque)', value: '40 ms (référence 60, -33 %)', verdict: state }
    ]
  });

  it('récupération : la prochaine séance devient une récupération, avec la donnée qui l’a motivée', () => {
    const rec = analyzeCompletedActivity(act(40), [session()], [], 'analytique', undefined, tired('recuperation'));
    expect(rec.proposedAction).toMatchObject({ type: 'add_recovery', targetSessionId: 's1' });
    expect(rec.rationale).toContain('HRV (variabilité cardiaque) 40 ms (référence 60, -33 %)');
    expect(rec.rationale).not.toContain('ACWR 1'); // seuls les signaux dégradés sont cités
  });

  it('prudence avant une séance intense proche : allègement de 20 %', () => {
    const rec = analyzeCompletedActivity(act(40), [session()], [], 'analytique', undefined, tired('prudence'));
    expect(rec.proposedAction).toMatchObject({ type: 'reduce_volume', deltaDurationMin: -12 });
  });

  it('fatigué : on ne rattrape jamais un volume manquant', () => {
    const short = { ...act(20), durationSec: 1800 };
    const s = { ...session(), date: '2026-05-01', intensityZone: 'Z2' as const };
    const next = { ...session(), id: 's2', date: '2026-05-06', intensityZone: 'Z2' as const };
    expect(analyzeCompletedActivity(short, [s, next], [], 'analytique').proposedAction.type).toBe('increase_volume');
    expect(analyzeCompletedActivity(short, [s, next], [], 'analytique', undefined, tired('prudence')).proposedAction.type).toBe('keep_plan');
  });

  it('état normal ou inconnu : comportement inchangé', () => {
    const a = analyzeCompletedActivity(act(40), [session()], [], 'analytique');
    const b = analyzeCompletedActivity(act(40), [session()], [], 'analytique', undefined, { state: 'indisponible', signals: [], missing: [] });
    expect(b.proposedAction).toEqual(a.proposedAction);
  });
});
