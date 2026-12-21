// File d'attente de synchronisation (lot 5, « hors ligne d'abord »).
// Avant chaque envoi, les éléments sont marqués « à envoyer » ; ils ne sont retirés qu'après un envoi réussi. Un échec (réseau,
// serveur) les laisse dans la file, qui est rejouée au démarrage et au retour du réseau. Avant le lot 5, un envoi raté était
// seulement noté dans la console : la donnée restait sur le téléphone sans jamais atteindre le compte en ligne.
// La file ne garde que des identifiants : au moment de rejouer, c'est la version actuelle de chaque élément qui part.
// Testé par src/tests/pendingQueue.test.ts.

export interface Pending { activities: string[]; sessions: string[]; obsoleteHashes: string[] }
const EMPTY: Pending = { activities: [], sessions: [], obsoleteHashes: [] };
const key = (userId: string) => `altyo.syncQueue.v1.${userId}`;

export function loadPending(userId: string): Pending {
  try {
    const v = JSON.parse(localStorage.getItem(key(userId)) || 'null');
    return v ? { activities: v.activities ?? [], sessions: v.sessions ?? [], obsoleteHashes: v.obsoleteHashes ?? [] } : { ...EMPTY };
  } catch { return { ...EMPTY }; }
}

function save(userId: string, p: Pending) {
  try {
    if (!p.activities.length && !p.sessions.length && !p.obsoleteHashes.length) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(p));
  } catch { /* stockage plein : la file reste en mémoire pour cette session seulement */ }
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

export const pendingCount = (userId: string) => { const p = loadPending(userId); return p.activities.length + p.sessions.length; };
