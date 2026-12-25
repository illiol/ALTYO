import type { ActivityRecord, PlannedSession, TrainingProgram } from '../types/altyo';
import { activityStart, sameOuting } from './dedup';

/** Trace d'une suppression : sans elle, la synchro (compte en ligne, Garmin, Santé Connect, Strava) ramènerait l'élément. `id` : empreinte d'une sortie ou identifiant d'une séance. */
export interface Deleted { id: string; start?: string; km?: number }

export const deletedOuting = (a: ActivityRecord): Deleted => ({ id: a.hash, start: activityStart(a), km: a.distanceKm });

/** Même règle que l'anti-doublon : heure de départ et distance, ou l'empreinte pour une sortie sans heures. */
export const wasDeleted = (a: ActivityRecord, list: Deleted[] = []): boolean => {
  const start = activityStart(a);
  return list.some((d) => (start && d.start ? sameOuting(start, a.distanceKm, d.start, d.km ?? 0) : d.id === a.hash));
};

interface Lists { activities: ActivityRecord[]; sessions: PlannedSession[]; deleted?: Deleted[] }

/** Applique les suppressions venues d'un autre téléphone (celles que `known` ne contient pas). */
export function dropDeleted<T extends Lists>(ws: T, known: Deleted[] = []): T {
  const old = new Set(known.map((d) => d.id)), fresh = (ws.deleted ?? []).filter((d) => !old.has(d.id));
  if (!fresh.length) return ws;
  const ids = new Set(fresh.map((d) => d.id));
  return { ...ws, activities: ws.activities.filter((a) => !wasDeleted(a, fresh)), sessions: ws.sessions.filter((s) => !ids.has(s.id)) };
}

/**
 * Ce qu'on garde d'une lecture du compte en ligne. Écarté : ce qui attend d'être supprimé du serveur, et ce qui a été supprimé ici depuis le
 * début de la lecture (`known` : suppressions connues à ce moment). Le reste est accepté, même supprimé autrefois : quelqu'un l'a remis.
 */
export function acceptRemote(remote: { activities: ActivityRecord[]; sessions: PlannedSession[] }, pending: { obsoleteHashes: string[]; deletedSessions: string[] }, deleted: Deleted[] = [], known: Deleted[] = []) {
  const old = new Set(known.map((d) => d.id)), recent = deleted.filter((d) => !old.has(d.id));
  const activities = remote.activities.filter((a) => !pending.obsoleteHashes.includes(a.hash) && !wasDeleted(a, recent));
  const sessions = remote.sessions.filter((s) => !pending.deletedSessions.includes(s.id) && !recent.some((d) => d.id === s.id));
  const back = new Set(sessions.map((s) => s.id));
  return { activities, sessions, deleted: deleted.filter((d) => !back.has(d.id) && !activities.some((a) => wasDeleted(a, [d]))) };
}

/** Séances d'un programme encore à faire, aujourd'hui compris. */
export const sessionsToCome = (sessions: PlannedSession[], today: string, ids: string[]): PlannedSession[] =>
  sessions.filter((s) => s.status === 'planned' && s.date >= today && !!s.programId && ids.includes(s.programId));

/**
 * Retire des programmes et leurs séances à venir. Le passé reste : les séances validées telles quelles, les séances prévues et non
 * faites deviennent « manquées », sinon l'agenda proposerait de les rattraper dans le nouveau plan.
 */
export function withoutPrograms(ws: { programs: TrainingProgram[]; sessions: PlannedSession[] }, ids: string[], today: string) {
  const gone = sessionsToCome(ws.sessions, today, ids), out = new Set(gone.map((s) => s.id)), missed: PlannedSession[] = [];
  const sessions = ws.sessions.filter((s) => !out.has(s.id)).map((s) => {
    if (s.status !== 'planned' || s.date >= today || !s.programId || !ids.includes(s.programId)) return s;
    const m = { ...s, status: 'missed' as const };
    missed.push(m);
    return m;
  });
  return { programs: ws.programs.filter((p) => !ids.includes(p.id)), sessions, gone, missed };
}
