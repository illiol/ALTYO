// Relie une sortie reçue (Strava, montre, fichier) à la séance prévue qu'elle réalise. Règles fixes, testées par src/tests/planMatch.test.ts.
import { addDays } from './planCalendar';
import type { ActivityRecord, PlannedSession, SportId } from '../types/altyo';

const FAMILIES: SportId[][] = [['running', 'trail'], ['road_cycling', 'gravel', 'mtb']];
/** Même effort pour le plan : un trail réalise un footing, un gravel une sortie vélo. */
export const sameEffort = (a: SportId, b: SportId) => a === b || FAMILIES.some((f) => f.includes(a) && f.includes(b));

/** Sortie trop courte pour compter comme la séance : moins de la moitié du temps prévu (échauffement, essai de montre). Durée inconnue : on ne tranche pas. */
const longEnough = (a: ActivityRecord, s: PlannedSession) => a.durationSec > 0 && a.durationSec / 60 >= s.targetDurationMin / 2;

/**
 * Séances « prévues » réalisées par ces sorties : le même jour, sinon la veille (séance faite avec un jour de retard).
 * Une sortie réalise une séance au plus, et inversement. Une séance déjà validée n'est jamais modifiée.
 */
export function linkOutings(sessions: PlannedSession[], outings: ActivityRecord[]): { sessions: PlannedSession[]; linked: PlannedSession[] } {
  const done = new Map<string, PlannedSession>(), used = new Set(sessions.flatMap((s) => s.completedActivityId ?? []));
  for (const back of [0, -1]) {
    for (const a of outings) {
      if (used.has(a.id)) continue;
      const day = addDays(a.date.slice(0, 10), back);
      const open = sessions.filter((s) => s.status === 'planned' && !done.has(s.id) && s.date === day && sameEffort(s.sport, a.sport) && longEnough(a, s));
      const s = open.find((x) => x.sport === a.sport) ?? open[0];
      if (!s) continue;
      used.add(a.id);
      done.set(s.id, { ...s, status: 'completed', completedActivityId: a.id });
    }
  }
  return { sessions: done.size ? sessions.map((s) => done.get(s.id) ?? s) : sessions, linked: [...done.values()] };
}
