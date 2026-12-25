// Historique Garmin par la clé API personnelle de l'utilisateur (documentation officielle Garmin « Personal API », OAS3 1.0.0).
// La clé reste sur ce téléphone : les appels vont du téléphone à Garmin, sans passer par aucun serveur ALTYO.
// Usage personnel seulement (FAQ Garmin : « not intended for commercial applications serving multiple end users »).
import { pluriel } from '../lib/pluriel';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { ActivityRecord, SportId } from '../types/altyo';
import { HISTORY_MAX_POINTS, importActivityArchive } from '../lib/archiveImport';
import { decimateTrackPoints } from '../lib/replay3d';
import { errorText } from '../lib/errorText';

export const GARMIN_PERSONAL_HOST = 'https://personal.connectapi.garmin.com';
export const garminPersonalKeyStore = (userId: string) => `altyo_garmin_personal_key_${userId}`;
export const garminPersonalLastStore = (userId: string) => `altyo_garmin_personal_last_${userId}`;
export const garminPersonalExpStore = (userId: string) => `altyo_garmin_personal_exp_${userId}`; // expiration déclarée par l'utilisateur (Garmin ne la communique pas)

export interface HttpRequest { url: string; method?: 'GET' | 'POST'; headers: Record<string, string>; binary?: boolean }
export interface HttpResult { status: number; text?: string; bytes?: Uint8Array }
export type Http = (r: HttpRequest) => Promise<HttpResult>;

/** Téléphone : requête native (le navigateur de l'appli est bloqué par CORS) ; navigateur : fetch (peut être refusé par Garmin). */
export const defaultHttp: Http = async (r) => {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({ url: r.url, method: r.method ?? 'GET', headers: r.headers, responseType: r.binary ? 'arraybuffer' : 'text', connectTimeout: 20_000, readTimeout: 60_000 });
    if (r.binary && typeof res.data === 'string') {
      const bin = atob(res.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { status: res.status, bytes };
    }
    return { status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
  }
  const res = await fetch(r.url, { method: r.method ?? 'GET', headers: r.headers });
  return r.binary ? { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) } : { status: res.status, text: await res.text() };
};

const bad = (status: number) =>
  status === 401 || status === 403
    ? new Error('Garmin a refusé la clé (expirée ou supprimée). Crées-en une nouvelle sur Garmin Connect.')
    : status === 429
      ? new Error('Garmin demande de patienter (trop de requêtes). Relance dans quelques minutes : ce qui est déjà importé est conservé.')
      : new Error(`Garmin a répondu avec l’erreur ${status}.`);

/** Jeton d'accès (24 h, non renouvelable) à partir de la clé. La réponse est du texte brut ou du JSON : les deux sont lus. */
export async function fetchToken(key: string, http: Http = defaultHttp): Promise<string> {
  const res = await http({ url: `${GARMIN_PERSONAL_HOST}/personalapitoken-service/personal-api/personal-api-key/token`, method: 'POST', headers: { Authorization: `ApiKey ${key.trim()}` } });
  if (res.status < 200 || res.status > 299) throw bad(res.status);
  const body = (res.text ?? '').trim();
  let token = body;
  try {
    const j = JSON.parse(body);
    token = typeof j === 'string' ? j : j?.access_token ?? j?.token ?? '';
  } catch { /* texte brut */ }
  if (!token) throw new Error('Garmin n’a pas renvoyé de jeton.');
  return token;
}

export interface GarminActivitySummary { activityId: number; activityName?: string; startTimeGMT?: string }

const toIso = (gmt?: string) => (gmt ? `${gmt.replace(' ', 'T')}Z` : '');

/** Séances déjà présentes (départ à ±2 min, la règle de l'anti-doublon de l'appli) : on ne les retélécharge pas. */
export function knownStarts(activities: ActivityRecord[]): (iso: string) => boolean {
  const buckets = new Set<number>();
  for (const a of activities) if (a.startTime) { const t = Date.parse(a.startTime); if (!Number.isNaN(t)) buckets.add(Math.floor(t / 60000)); }
  return (iso) => {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return false;
    const b = Math.floor(t / 60000);
    for (let d = -2; d <= 2; d++) if (buckets.has(b + d)) return true;
    return false;
  };
}

export interface GarminPersonalResult { activities: ActivityRecord[]; listed: number; skippedKnown: number; failed: number; stopped?: string }

export interface GarminPersonalOptions {
  key: string; userId: string; fallbackSport: SportId;
  sinceDay?: string; // AAAA-MM-JJ : seulement les séances de cette date à aujourd'hui (synchro courante) ; absent = tout l'historique
  isKnown?: (startIso: string) => boolean;
  onProgress?: (message: string) => void;
  http?: Http; pageSize?: number; delayMs?: number;
  signal?: { stopped: boolean }; // mis à true par le bouton « Arrêter »
}

/** Parcourt les séances du compte (les plus récentes d'abord), télécharge le fichier d'origine de chacune et le convertit. */
export async function syncGarminPersonal(o: GarminPersonalOptions): Promise<GarminPersonalResult> {
  const http = o.http ?? defaultHttp;
  const limit = o.pageSize ?? 50;
  const r: GarminPersonalResult = { activities: [], listed: 0, skippedKnown: 0, failed: 0 };
  const token = await fetchToken(o.key, http);
  const auth = { Authorization: `Bearer ${token}` };
  const lighten = (a: ActivityRecord) => { a.points = decimateTrackPoints(a.points, HISTORY_MAX_POINTS); };

  try {
    for (let start = 0; ; start += limit) {
      const q = `start=${start}&limit=${limit}&sortOrder=desc${o.sinceDay ? `&startDate=${o.sinceDay}` : ''}`;
      const page = await http({ url: `${GARMIN_PERSONAL_HOST}/activitylist-service/activities/search/activities?${q}`, headers: { ...auth, Accept: 'application/json' } });
      if (page.status < 200 || page.status > 299) throw bad(page.status);
      const items: GarminActivitySummary[] = JSON.parse(page.text || '[]');
      for (const it of items) {
        if (o.signal?.stopped) throw new Error('Import arrêté.');
        r.listed++;
        if (o.isKnown?.(toIso(it.startTimeGMT))) { r.skippedKnown++; continue; }
        o.onProgress?.(pluriel(`Garmin : ${r.listed} séance(s) parcourue(s), ${r.activities.length} nouvelle(s)…`));
        const file = await http({ url: `${GARMIN_PERSONAL_HOST}/download-service/files/activity/${it.activityId}`, headers: auth, binary: true });
        if (file.status < 200 || file.status > 299) { if (file.status === 429 || file.status === 401 || file.status === 403) throw bad(file.status); r.failed++; continue; }
        try {
          const arc = await importActivityArchive(file.bytes ?? new Blob([]), o.userId, o.fallbackSport);
          for (const a of arc.activities) {
            if (it.activityName) a.title = it.activityName;
            r.activities.push(a);
            if (r.activities.length === 21) r.activities.forEach(lighten);
            else if (r.activities.length > 21) lighten(a);
          }
          if (!arc.activities.length) r.failed++;
        } catch { r.failed++; }
        if (o.delayMs !== 0) await new Promise((s) => setTimeout(s, o.delayMs ?? 300));
      }
      if (items.length < limit) break;
    }
  } catch (e: any) {
    r.stopped = errorText(e); // on garde ce qui est déjà converti
  }
  return r;
}

export const garminSinceDay = (lastIso: string | null): string | undefined => {
  if (!lastIso) return undefined;
  const t = Date.parse(lastIso);
  return Number.isNaN(t) ? undefined : new Date(t - 3 * 86400000).toISOString().slice(0, 10);
};

/** Vérifie la clé auprès de Garmin (échange du jeton) sans rien importer. Lève une erreur claire si elle est refusée. */
export async function testGarminKey(key: string, http: Http = defaultHttp): Promise<void> {
  await fetchToken(key, http);
}

/** Message de rappel si la clé (date déclarée) expire dans 7 jours ou moins, ou a expiré ; null sinon ou sans date. */
export function expiryWarning(expIso: string | null, now = new Date()): string | null {
  const t = expIso ? Date.parse(expIso) : NaN;
  if (Number.isNaN(t)) return null;
  const days = Math.ceil((t - now.getTime()) / 86400000);
  const day = new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (days < 0) return `Ta clé Garmin a expiré vers le ${day}. Crées-en une nouvelle dans Moi › Montres.`;
  if (days <= 7) return `Ta clé Garmin expire vers le ${day} : pense à en créer une nouvelle.`;
  return null;
}
