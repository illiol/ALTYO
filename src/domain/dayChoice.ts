// Choix du jour, sur l'accueil : la séance prévue ou 30 minutes faciles, et que faire d'une séance qui n'a pas pu se faire. Testé par src/tests/dayChoice.test.ts.
import type { PlannedSession } from '../types/altyo';
import { proposeRecalibration } from './planRecalibrate';

const EASY_MIN = 30;
/** Version facile utile : inutile pour une séance déjà courte et facile, ou une séance en salle. */
export const canGoEasy = (s: PlannedSession) =>
  !s.replaced && !['strength', 'fitness', 'ppg'].includes(s.sport) && (s.targetDurationMin > 45 || (s.targetDurationMin >= EASY_MIN && s.intensityZone !== 'Z1' && s.intensityZone !== 'Z2'));

export function easyVersion(s: PlannedSession): PlannedSession {
  const { title, sessionType, targetDurationMin, targetDistanceKm, intensityZone, targetLoad, description, exercises } = s;
  return {
    ...s, title: `${EASY_MIN} minutes faciles`, sessionType: 'facile', targetDurationMin: EASY_MIN, targetDistanceKm: undefined, intensityZone: 'Z2', targetLoad: Math.round(EASY_MIN * 0.85),
    description: `À la place de « ${title} ». Allure où tu peux parler sans t’essouffler ; arrête-toi quand tu veux.`, exercises: undefined,
    replaced: { title, sessionType, targetDurationMin, targetDistanceKm, intensityZone, targetLoad, description, exercises }
  };
}

export const originalVersion = (s: PlannedSession): PlannedSession => (s.replaced ? { ...s, ...s.replaced, replaced: undefined } : s);

/**
 * Séances des 7 derniers jours qui n'ont pas pu se faire. Peu : on demande pour la première, `keep` la replace au prochain jour libre (absent : aucun
 * jour libre). Beaucoup : `keep` ne rattrape rien et allège la semaine qui vient. `forget` : rien d'autre ne change dans le plan.
 */
export function missedChoice(sessions: PlannedSession[], today: string): { session: PlannedSession; count: number; to?: string; keep?: PlannedSession[]; forget: PlannedSession[] } | null {
  const rec = proposeRecalibration(sessions, today), first = rec.missed[0];
  if (!first) return null;
  const many = rec.mode === 'lighten', gone = new Set((many ? rec.missed : [first]).map((s) => s.id));
  const forget = sessions.map((s) => (gone.has(s.id) ? { ...s, status: 'missed' as const } : s));
  if (many) return { session: first, count: rec.missed.length, keep: rec.next, forget };
  const moved = rec.next.find((s) => s.id === first.id && s.status === 'planned');
  return { session: first, count: 1, forget, ...(moved ? { to: moved.date, keep: sessions.map((s) => (s.id === first.id ? moved : s)).sort((a, b) => a.date.localeCompare(b.date)) } : {}) };
}
