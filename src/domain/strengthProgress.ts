// Renforcement qui progresse : la fois suivante propose une répétition ou un peu de charge en plus, et baisse après une douleur ou une séance ratée.
// Double progression classique : d'abord les répétitions, ensuite la charge. Règles fixes. Testé par src/tests/strengthProgress.test.ts.
import { exerciseOf, splitDose } from '../data/exercises';
import type { PlannedSession } from '../types/altyo';

export interface Dose { reps: number; kg?: number }
export interface NextDose { last: Dose & { date: string }; aim: Dose; why: string }

/** « 3 × 8 par jambe » → 8 répétitions ; « 3 × 40 s » → 40 secondes. null : dose sans nombre (« 1 à 2 min par zone »). */
export function doseOf(line: string): { reps: number; unit: 's' | 'rép.' } | null {
  const m = splitDose(line).dose?.match(/\d+\s*[x×]\s*(\d+)\s*(min|s\b)?/i);
  return m && m[2]?.toLowerCase() !== 'min' ? { reps: Number(m[1]), unit: m[2] ? 's' : 'rép.' } : null;
}

const half = (kg: number) => Math.round(kg * 2) / 2;

/** Objectif de cet exercice d'après la dernière fois où il a été noté. null : jamais noté. `tired` : forme basse aujourd'hui. */
export function nextDose(line: string, session: PlannedSession, sessions: PlannedSession[], tired: boolean): NextDose | null {
  const e = exerciseOf(line), dose = doseOf(line);
  if (!e || !dose) return null;
  const s = sessions.filter((x) => x.id !== session.id && x.date < session.date && x.sets?.[e.id]).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!s) return null;
  const { reps, kg } = s.sets![e.id], last = { reps, kg, date: s.date }, base = dose.reps, step = dose.unit === 's' ? 5 : 1;
  if (s.pain) return { last, aim: { reps: Math.min(reps, base), kg: kg && half(kg * 0.8) }, why: 'Tu as signalé une douleur la dernière fois. Prends la version plus facile, et passe l’exercice s’il réveille la douleur.' };
  if (s.feedback === 'failed') return { last, aim: { reps: Math.min(reps, base), kg: kg && half(kg * 0.9) }, why: 'Séance pas finie la dernière fois : un peu moins lourd.' };
  if (tired) return { last, aim: { reps: Math.min(reps, base), kg }, why: 'Ta forme est basse : même charge, une série de moins.' };
  if (s.feedback === 'hard' || (s.rpe ?? 0) >= 9) return { last, aim: { reps, kg }, why: 'La dernière séance était dure : on garde pareil.' };
  if (reps < base) return { last, aim: { reps: base, kg }, why: 'D’abord toutes les répétitions, ensuite la charge.' };
  if (kg && reps >= base + 2 * step) return { last, aim: { reps: base, kg: half(kg + Math.max(1, kg * 0.05)) }, why: 'Répétitions acquises : un peu plus lourd, et on repart de la base.' };
  if (!kg && reps >= base * 1.5) return { last, aim: { reps: base }, why: `Acquis. Passe à plus dur : ${e.harder.charAt(0).toLowerCase()}${e.harder.slice(1)}` };
  return { last, aim: { reps: reps + step, kg }, why: `${step === 5 ? 'Cinq secondes' : 'Une répétition'} de plus par série, si la technique reste propre.` };
}
