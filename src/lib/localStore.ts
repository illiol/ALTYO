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
