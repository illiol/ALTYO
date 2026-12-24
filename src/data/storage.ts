// Espace de travail en IndexedDB (lot 1.4) : localStorage plafonne à ~5 Mo, soit quelques dizaines de traces GPS.
const DB_NAME = 'altyo';
const STORE = 'workspaces';
const legacyKey = (userId: string) => `altyo_v4_workspace_${userId}`;
// Dernier état écrit pendant que la base refusait les écritures : toujours plus récent qu'elle, effacé dès qu'elle remarche
export const rescueKey = (userId: string) => `altyo_secours_${userId}`;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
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
      const req = op(tx.objectStore(STORE));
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
 * La copie de secours, puis l'ancienne copie localStorage (V4.x), sont remises en base et effacées seulement après écriture réussie.
 */
export async function loadWorkspace<T>(userId: string): Promise<T | null> {
  const rescue = localStorage.getItem(rescueKey(userId));
  if (rescue) {
    const ws = JSON.parse(rescue) as T;
    await saveWorkspace(userId, ws);
    return ws;
  }
  const stored = typeof indexedDB === 'undefined' ? undefined : await run<T | undefined>('readonly', (s) => s.get(userId));
  if (stored) return stored;

  const raw = localStorage.getItem(legacyKey(userId));
  if (!raw) return null;
  let legacy: T;
  try {
    legacy = JSON.parse(raw);
  } catch {
    return null;
  }
  try {
    await run('readwrite', (s) => s.put(legacy, userId));
    localStorage.removeItem(legacyKey(userId));
  } catch (e) {
    console.warn('Migration IndexedDB impossible, données laissées dans localStorage', e);
  }
  return legacy;
}

/** false : rien n'a pu être enregistré (l'appli doit le dire). */
export async function saveWorkspace<T>(userId: string, ws: T): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put(ws, userId));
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
}

/** Demande au navigateur de ne pas évincer les données sous pression de stockage (sans effet si refusé). */
export function requestPersistentStorage(): void {
  navigator.storage?.persist?.().catch(() => undefined);
}

/** Valeurs diverses (ex. brouillon d'enregistrement GPS), même base que les espaces de travail. */
export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key));
export const idbPut = (key: string, value: unknown) => run<IDBValidKey>('readwrite', (s) => s.put(value, key));
export const idbDelete = (key: string) => run<undefined>('readwrite', (s) => s.delete(key));
