// Deux téléphones, un compte : chaque sortie et chaque séance porte en ligne l'heure de sa dernière modification (`extra.updatedAt`).
// Ce téléphone retient la version qu'il connaît : une autre en ligne veut dire « modifié ailleurs ». Modifié des deux côtés : la plus récente gagne.
// shortcut: heures des téléphones, pas du serveur ; à revoir (colonne datée par la base) si deux téléphones mal réglés se contredisent.
// Testé par src/tests/versions.test.ts.
import { getLocal, setLocal } from '../lib/localStore';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import { clearPending, loadPending } from './pendingQueue';

/** Identifiant d'une séance ou empreinte d'une sortie → heure de sa version. */
export type Versions = Record<string, number>;
const key = (userId: string) => `altyo.versions.v1.${userId}`;
export const readVersions = (userId: string): Versions => { try { return JSON.parse(getLocal(key(userId)) || '{}'); } catch { return {}; } };
export const noteVersions = (userId: string, add: Versions) => { if (Object.keys(add).length) setLocal(key(userId), JSON.stringify({ ...readVersions(userId), ...add })); };

/** Lecture du compte en ligne : `versions` des éléments datés, `known` ce que ce téléphone connaissait en commençant à lire. */
export interface RemoteVersions { versions: Versions; known: Versions }

/**
 * Tri d'une lecture : rend ce qu'il faut reprendre du serveur (séances par identifiant, sorties par empreinte) et retient les versions lues.
 * `idOf` : identifiant local d'une sortie à partir de son empreinte.
 */
export function changedElsewhere(userId: string, remote: RemoteVersions, idOf: (key: string) => string): Set<string> {
  const p = loadPending(userId), now = readVersions(userId), take = new Set<string>(), seen: Versions = {}, lost: string[] = [];
  const waiting = new Set([...p.activities, ...p.sessions]);
  for (const [k, at] of Object.entries(remote.versions)) {
    if (now[k] === at || now[k] !== remote.known[k]) continue; // déjà connue, ou envoyée d'ici pendant la lecture
    seen[k] = at;
    const id = idOf(k);
    if (waiting.has(id) && (p.at[id] ?? Infinity) >= at) continue; // modifiée ici plus tard : elle partira avec la file
    if (waiting.has(id)) lost.push(id);
    take.add(k);
  }
  noteVersions(userId, seen);
  clearPending(userId, { activities: lost, sessions: lost });
  return take;
}

/** Version du serveur ; l'avis et la douleur, qui ne quittent pas le téléphone, restent tant que la séance est validée. */
export const adoptSession = (here: PlannedSession, there: PlannedSession): PlannedSession =>
  there.status === 'completed' && here.status === 'completed' ? { ...there, feedback: here.feedback, rpe: here.rpe, pain: here.pain } : there;

/** Version du serveur, lue sans sa trace : la trace d'ici est la même (même empreinte). */
export const adoptActivity = (here: ActivityRecord, there: ActivityRecord): ActivityRecord =>
  ({ ...there, id: here.id, points: here.points, splits: here.splits, rpe: here.rpe, hcSessionId: here.hcSessionId, hcRoutePending: here.hcRoutePending });
