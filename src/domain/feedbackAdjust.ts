// Avis de l'athlète après une séance → proposition d'ajustement de la prochaine séance du même genre.
// La règle décide (jamais l'IA) et la proposition passe par la validation habituelle du coach (acceptée / refusée).
//  - « Pas pu finir » : −25 % ; « Trop dure » : −15 % ;
//  - « Trop facile » deux fois de suite sur ce genre de séance, et seulement si l'état de forme n'est pas dégradé : +10 % ;
//  - « Adaptée » : rien ne change.
// Testé par src/tests/feedbackAdjust.test.ts.
import { shortDate } from '../lib/journal';
import type { CoachRecommendation, PlannedSession, SessionFeedback } from '../types/altyo';
import { describeConsequences } from './coachingEngine';
import type { Readiness } from './loadEngine';

export const FEEDBACK_LABEL: Record<SessionFeedback, string> = { easy: 'Trop facile', ok: 'Adaptée', hard: 'Trop dure', failed: 'Pas pu finir' };

const kind = (z: PlannedSession['intensityZone']) => (z === 'Z4' || z === 'Z5' ? 'intense' : z === 'Z3' ? 'soutenue' : 'endurance');
const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

export function feedbackProposal(
  done: PlannedSession,
  sessions: PlannedSession[],
  ctx: { userId: string; style: CoachRecommendation['style']; readiness?: Readiness; now?: Date }
): CoachRecommendation | null {
  const fb = done.feedback;
  if (!fb || fb === 'ok') return null;
  const k = kind(done.intensityZone);
  const next = sessions
    .filter((s) => s.id !== done.id && s.status === 'planned' && s.date >= done.date && kind(s.intensityZone) === k)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return null;

  let type: 'reduce_volume' | 'increase_volume';
  let delta: number;
  let why: string;
  if (fb === 'easy') {
    const previous = sessions
      .filter((s) => s.id !== done.id && s.status === 'completed' && s.feedback && kind(s.intensityZone) === k && s.date <= done.date)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (previous?.feedback !== 'easy') return null; // un seul « trop facile » peut être un bon jour : on attend une confirmation
    if (ctx.readiness && (ctx.readiness.state === 'prudence' || ctx.readiness.state === 'recuperation')) return null;
    type = 'increase_volume'; delta = round5(next.targetDurationMin * 0.1);
    why = `Deux séances ${k === 'endurance' ? 'd’endurance' : k === 'intense' ? 'intenses' : 'soutenues'} de suite jugées trop faciles, et un état de forme correct.`;
  } else {
    type = 'reduce_volume'; delta = -round5(next.targetDurationMin * (fb === 'failed' ? 0.25 : 0.15));
    why = fb === 'failed' ? `« ${done.title} » n’a pas pu être terminée.` : `« ${done.title} » a été jugée trop dure.`;
  }
  const action = { type, label: `${type === 'reduce_volume' ? 'Alléger' : 'Allonger'} « ${next.title} » de ${Math.abs(delta)} min`, targetSessionId: next.id, deltaDurationMin: delta };
  return {
    id: crypto.randomUUID(),
    userId: ctx.userId,
    createdAt: (ctx.now ?? new Date()).toISOString(),
    style: ctx.style,
    summary: `Ton avis : ${FEEDBACK_LABEL[fb].toLowerCase()}. ${action.label} ?`,
    rationale: `${why} La durée de la prochaine séance du même genre est ajustée ; le nombre de répétitions suit la nouvelle durée.`,
    situation: `Avis donné sur « ${done.title} » (${shortDate(done.date)}) : ${FEEDBACK_LABEL[fb]}.`,
    consequences: describeConsequences(next, action),
    proposedAction: action,
    status: 'pending'
  };
}
