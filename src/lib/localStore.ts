// Petits contenus à garder (discussion, rapports, liste des cartes hors ligne) quand le stockage du téléphone est plein (environ 5 Mo) :
// on libère d'abord ce qui se recalcule ou se retélécharge ; sinon la valeur reste lisible jusqu'à la fermeture de l'appli.
const REBUILDABLE = ['altyo.topo.v1', 'altyo.peaks.v1', 'altyo.conditions.v1'];
const memory = new Map<string, string>();

export function getLocal(key: string): string | null {
  try { return memory.get(key) ?? localStorage.getItem(key); } catch { return null; }
}

export function setLocal(key: string, value: string): void {
  memory.delete(key);
  try { return localStorage.setItem(key, value); } catch { /* plein : on fait de la place */ }
  try {
    REBUILDABLE.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(key, value);
  } catch { memory.set(key, value); }
}

export function removeLocal(key: string): void {
  memory.delete(key);
  try { localStorage.removeItem(key); } catch { /* stockage indisponible : rien à effacer */ }
}

/** Données personnelles rangées sous une clé fixe : elles appartiennent au compte ouvert (`OWNER`) et changent avec lui. */
export const PERSONAL_KEYS = ['altyo.coachChat.v1', 'altyo.analyses.v1', 'altyo.analyses.auto', 'altyo.coachDay.v1', 'altyo.lastPosition', 'altyo.offline.v1', 'altyo.conditions.v1', 'altyo.topo.v1', 'altyo.adviceSkip', 'altyo.inventedDurations.kept', 'altyo_backup_v1'];
const OWNER = 'altyo.owner';
export const localOwner = (): string | null => getLocal(OWNER);

/**
 * Ouvre l'appareil pour ce compte : ce qui appartient au précédent est mis de côté sous `clé@compte`, ce qui était de côté pour
 * celui-ci revient. Sans propriétaire connu (versions précédentes), ce qui est là reste au premier compte ouvert.
 */
export function openLocalFor(userId: string): void {
  const prev = localOwner();
  if (prev === userId) return;
  const move = (from: string, to: string) => { const v = getLocal(from); removeLocal(from); if (v !== null) setLocal(to, v); }; // retiré d'abord : fait la place si le stockage est plein
  if (prev) for (const k of PERSONAL_KEYS) { move(k, `${k}@${prev}`); move(`${k}@${userId}`, k); }
  setLocal(OWNER, userId);
}

/** Compte supprimé : ses données personnelles, ouvertes ou de côté. */
export function forgetLocalOf(userId: string): void {
  const open = localOwner() === userId;
  for (const k of PERSONAL_KEYS) { removeLocal(`${k}@${userId}`); if (open) removeLocal(k); }
  if (open) removeLocal(OWNER);
}
