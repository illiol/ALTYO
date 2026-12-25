// File d'attente de synchronisation (lot 5, « hors ligne d'abord »).
// Avant chaque envoi, les éléments sont marqués « à envoyer » ; ils ne sont retirés qu'après un envoi réussi. Un échec (réseau,
// serveur) les laisse dans la file, qui est rejouée au démarrage et au retour du réseau. Avant le lot 5, un envoi raté était
// seulement noté dans la console : la donnée restait sur le téléphone sans jamais atteindre le compte en ligne.
// La file ne garde que des identifiants : au moment de rejouer, c'est la version actuelle de chaque élément qui part.
// Testé par src/tests/pendingQueue.test.ts.

import { idbDelete, idbGet, idbPut } from '../data/storage';

/** `obsoleteHashes` et `deletedSessions` : à supprimer du serveur. */
export interface Pending { activities: string[]; sessions: string[]; obsoleteHashes: string[]; deletedSessions: string[] }
const EMPTY: Pending = { activities: [], sessions: [], obsoleteHashes: [], deletedSessions: [] };
const key = (userId: string) => `altyo.syncQueue.v1.${userId}`;
// Stockage local plein (environ 5 Mo) : la file vit en mémoire, avec une copie en IndexedDB (bien plus grand) reprise au prochain rejeu
const memory = new Map<string, Pending>();

export function loadPending(userId: string): Pending {
  const m = memory.get(userId);
  if (m) return { ...m };
  try {
    const v = JSON.parse(localStorage.getItem(key(userId)) || 'null');
    return v ? { activities: v.activities ?? [], sessions: v.sessions ?? [], obsoleteHashes: v.obsoleteHashes ?? [], deletedSessions: v.deletedSessions ?? [] } : { ...EMPTY };
  } catch { return { ...EMPTY }; }
}

function save(userId: string, p: Pending) {
  try {
    if (!Object.values(p).some((l) => l.length)) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(p));
    memory.delete(userId);
  } catch {
    memory.set(userId, p);
    idbPut(key(userId), p).catch((e) => console.warn('File d’envoi gardée en mémoire seulement', e));
  }
}

/** Reprend la copie de secours laissée par une session où le stockage local était plein. Un élément renvoyé en double est sans effet (upsert). */
export async function restorePending(userId: string): Promise<void> {
  const saved = await idbGet<Pending>(key(userId)).catch(() => undefined);
  if (!saved) return;
  await idbDelete(key(userId));
  markPending(userId, saved);
}

export function markPending(userId: string, add: Partial<Pending>) {
  const p = loadPending(userId);
  for (const k of Object.keys(add) as (keyof Pending)[]) p[k] = [...new Set([...p[k], ...(add[k] ?? [])])];
  save(userId, p);
}

export function clearPending(userId: string, done: Partial<Pending>) {
  const p = loadPending(userId);
  for (const k of Object.keys(done) as (keyof Pending)[]) { const d = new Set(done[k]); p[k] = p[k].filter((x) => !d.has(x)); }
  save(userId, p);
}

/** Compte supprimé : sa file d'envoi et sa copie de secours. */
export async function forgetPending(userId: string): Promise<void> {
  memory.delete(userId);
  localStorage.removeItem(key(userId));
  await idbDelete(key(userId));
}

export const pendingCount = (userId: string) => { const p = loadPending(userId); return p.activities.length + p.sessions.length; };
