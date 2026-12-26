// Espace de travail en IndexedDB (lot 1.4) : localStorage plafonne à ~5 Mo, soit quelques dizaines de traces GPS.
// Les traces sont rangées à part, une par sortie, sous la clé [compte, sortie], et réécrites seulement si elles changent : un clic
// réécrivait tout l'historique (49 Mo pour 600 sorties). Fiche du compte et traces partent dans la même transaction : tout ou rien.
// Même base et même version qu'avant : une fiche de l'ancien format (traces dedans) se lit telle quelle et se range au premier
// enregistrement. Testé par tests-e2e/traces-a-part.cjs, donnees-sures.cjs et stockage-500.cjs.
const DB_NAME = 'altyo';
const STORE = 'workspaces';
const legacyKey = (userId: string) => `altyo_v4_workspace_${userId}`;
// Dernier état écrit pendant que la base refusait les écritures : toujours plus récent qu'elle, effacé dès qu'elle remarche
export const rescueKey = (userId: string) => `altyo_secours_${userId}`;

interface WithTraces { activities?: { id: string; points?: unknown[] }[] }
interface Trace { id: string; points: unknown[] }
const tracesOf = (userId: string) => IDBKeyRange.bound([userId], [userId, []]);
/** Traces présentes dans la base pour le compte ouvert : comparées par référence, un tableau de points n'est jamais modifié sur place. */
let stored: { userId: string; points: Map<string, unknown[]> } | null = null;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { stored = null; req.result.createObjectStore(STORE); }; // base neuve ou effacée : tout est à écrire
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

/** Transaction prête ; une connexion refusée ou fermée par le système (appli en arrière-plan) est rouverte une fois. */
async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest, retry = true): Promise<T> {
  const opening = openDb();
  let done: Promise<T>;
  try {
    const tx = (await opening).transaction(STORE, mode);
    done = new Promise<T>((resolve, reject) => {
      let req: IDBRequest;
      try { req = op(tx.objectStore(STORE)); } catch (e) { tx.abort(); throw e; } // valeur refusée : rien de ce qui précède n'est gardé
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = tx.onabort = () => reject(tx.error || req.error);
    });
  } catch (e) {
    if (dbPromise === opening) dbPromise = null;
    if (!retry) throw e;
    return run(mode, op, false);
  }
  return done;
}

/**
 * Charge l'espace ; null = aucune donnée pour ce compte. Une base illisible lève une erreur : la confondre avec « aucune donnée »
 * ferait enregistrer un compte vide par-dessus l'historique.
 * `withTraces` à false : pour compter ou lister, sans lire les traces.
 * La copie de secours, puis l'ancienne copie localStorage (V4.x), sont remises en base et effacées seulement après écriture réussie.
 */
export async function loadWorkspace<T>(userId: string, withTraces = true): Promise<T | null> {
  const rescue = localStorage.getItem(rescueKey(userId));
  if (rescue) {
    const ws = JSON.parse(rescue) as T;
    await saveWorkspace(userId, ws);
    return ws;
  }
  let traces: Trace[] = [];
  const saved = typeof indexedDB === 'undefined' ? undefined : await next(() => run<(T & WithTraces) | undefined>('readonly', (s) => {
    if (withTraces) { const all = s.getAll(tracesOf(userId)); all.onsuccess = () => { traces = all.result; }; }
    return s.get(userId);
  }));
  if (saved) {
    if (!withTraces) return saved;
    const points = new Map(traces.map((t) => [t.id, t.points]));
    stored = { userId, points };
    // Des points déjà dans la fiche (ancien format) font foi
    return { ...saved, activities: saved.activities?.map((a) => (a.points?.length || !points.has(a.id) ? a : { ...a, points: points.get(a.id) })) };
  }

  const raw = localStorage.getItem(legacyKey(userId));
  if (!raw) return null;
  let legacy: T & WithTraces;
  try {
    legacy = JSON.parse(raw);
  } catch {
    return null;
  }
  try {
    await write(userId, legacy);
    localStorage.removeItem(legacyKey(userId));
  } catch (e) {
    console.warn('Migration IndexedDB impossible, données laissées dans localStorage', e);
  }
  return legacy;
}

/** Fiche du compte sans les traces, et seulement les traces nouvelles, changées ou disparues, dans une seule transaction. */
async function write<T extends WithTraces>(userId: string, ws: T): Promise<void> {
  const points = new Map<string, unknown[]>();
  await run('readwrite', (s) => {
    points.clear(); // la transaction peut être rejouée après une connexion perdue
    const known = stored?.userId === userId ? stored.points : null; // sinon on ignore ce qui est en base : on réécrit tout
    if (!known) s.delete(tracesOf(userId));
    const activities = ws.activities?.map((a) => {
      if (!a.points?.length || points.has(a.id)) return a; // deux sorties de même identifiant : la seconde garde sa trace dans la fiche
      points.set(a.id, a.points);
      if (known?.get(a.id) !== a.points) s.put({ id: a.id, points: a.points } satisfies Trace, [userId, a.id]);
      return { ...a, points: [] };
    });
    known?.forEach((_, id) => { if (!points.has(id)) s.delete([userId, id]); });
    return s.put({ ...ws, activities }, userId);
  });
  stored = { userId, points };
}

// Un enregistrement à la fois : chacun se compare à ce que le précédent a réellement écrit
let last: Promise<unknown> = Promise.resolve();
const next = <T,>(job: () => Promise<T>): Promise<T> => { const p = last.then(job); last = p.catch(() => undefined); return p; };

/** Compte supprimé : sa fiche et toutes ses traces. */
export const deleteWorkspace = (userId: string): Promise<void> => next(async () => {
  await run('readwrite', (s) => { s.delete(tracesOf(userId)); return s.delete(userId); });
  if (stored?.userId === userId) stored = null;
});

/** false : rien n'a pu être enregistré (l'appli doit le dire). */
export const saveWorkspace = <T,>(userId: string, ws: T): Promise<boolean> => next(async () => {
  try {
    await write(userId, ws as T & WithTraces);
    localStorage.removeItem(rescueKey(userId));
    return true;
  } catch (e) {
    console.warn('Base du téléphone indisponible, copie de secours', e);
    try {
      localStorage.setItem(rescueKey(userId), JSON.stringify(ws));
      return true;
    } catch (e2) {
      console.error('Enregistrement impossible (stockage plein ?)', e2);
      return false;
    }
  }
});

/** Demande au navigateur de ne pas évincer les données sous pression de stockage (sans effet si refusé). */
export function requestPersistentStorage(): void {
  navigator.storage?.persist?.().catch(() => undefined);
}

/** Valeurs diverses (ex. brouillon d'enregistrement GPS), même base que les espaces de travail. */
export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key));
export const idbPut = (key: string, value: unknown) => run<IDBValidKey>('readwrite', (s) => s.put(value, key));
export const idbDelete = (key: string) => run<undefined>('readwrite', (s) => s.delete(key));
