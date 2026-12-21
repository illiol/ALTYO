// Espace de travail en IndexedDB (lot 1.4) : localStorage plafonne à ~5 Mo, soit quelques dizaines de traces GPS.
const DB_NAME = 'altyo';
const STORE = 'workspaces';
const legacyKey = (userId: string) => `altyo_v4_workspace_${userId}`;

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

function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = op(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = tx.onabort = () => reject(tx.error || req.error);
      })
  );
}

/** Charge l'espace ; migre automatiquement l'ancienne copie localStorage (V4.x), effacée seulement après écriture réussie. */
export async function loadWorkspace<T>(userId: string): Promise<T | null> {
  const stored = await run<T | undefined>('readonly', (s) => s.get(userId)).catch(() => undefined);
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

export async function saveWorkspace<T>(userId: string, ws: T): Promise<void> {
  try {
    await run('readwrite', (s) => s.put(ws, userId));
  } catch (e) {
    // IndexedDB indisponible (navigation privée de certains navigateurs) : repli sur l'ancien stockage
    console.warn('IndexedDB indisponible, repli localStorage', e);
    try {
      localStorage.setItem(legacyKey(userId), JSON.stringify(ws));
    } catch (e2) {
      console.error('Sauvegarde locale impossible (quota dépassé ?)', e2);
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
