import { Browser } from '@capacitor/browser';
import type { SessionAnalysis, SessionFacts } from './sessionAnalysis';
import { App as CapApp } from '@capacitor/app';
import { roundPos, type BeraResult } from './conditions';
import { supabase } from './supabase';
import { applyWatchSummary, buildActivityFromPoints, type WatchSummary } from './gpxParser';
import { ActivityRecord, CoachRecommendation, SportId } from '../types/altyo';
import { errorText } from './errorText';

export const OAUTH_REDIRECT = 'com.altyo.outdoor://oauth-callback';

export const stravaClientId = (import.meta.env.VITE_STRAVA_CLIENT_ID as string | undefined) || '';
/** Bouton « Continuer avec Apple » : seulement si Apple est configuré dans Supabase (compte Apple Developer requis) */
export const appleSignInEnabled = import.meta.env.VITE_APPLE_SIGNIN === '1';
export const stravaConnectedKey = (userId: string) => `altyo_strava_connected_${userId}`;
const STRAVA_STATE_KEY = 'altyo_strava_login_state';
/** Code aléatoire tiré au départ, vérifié au retour et utilisable une fois : un lien forgé ne peut ni connecter l'appli au compte d'un autre, ni y relier son Strava. */
const stravaStateOk = (state: string) => {
  const expected = localStorage.getItem(STRAVA_STATE_KEY);
  localStorage.removeItem(STRAVA_STATE_KEY);
  return state === expected;
};
const STRAVA_UNEXPECTED = 'Retour Strava inattendu : recommence la connexion';

/** Autorisation Strava : connexion du compte (synchro) ou connexion à ALTYO avec Strava. */
export async function openStravaAuthorization(purpose: 'connect' | 'login' = 'connect') {
  if (!stravaClientId) throw new Error('VITE_STRAVA_CLIENT_ID manquant : Strava n’est pas configuré dans cette version de l’appli.');
  const state = `strava_${purpose}.${crypto.randomUUID()}`;
  localStorage.setItem(STRAVA_STATE_KEY, state);
  const url = `https://www.strava.com/oauth/mobile/authorize?client_id=${encodeURIComponent(stravaClientId)}` +
    `&redirect_uri=${encodeURIComponent(OAUTH_REDIRECT)}&response_type=code&approval_prompt=auto` +
    `&scope=read,activity:read_all&state=${encodeURIComponent(state)}`;
  await Browser.open({ url });
}

/** Dit quelles séances n'ont pas pu être lues : elles ne reviendront pas à la prochaine synchro, il faut leur fichier. */
export const unreadableText = (names?: string[]) =>
  names?.length ? ` ${names.length > 1 ? `${names.length} séances illisibles non importées` : '1 séance illisible non importée'} (${names.slice(0, 3).map((n) => `« ${n} »`).join(', ')}${names.length > 3 ? '…' : ''}) : importe leur fichier depuis Moi › Montres & Apps.` : '';

/** Bouton Garmin : seulement si l'APK est compilé avec VITE_GARMIN_ENABLED=1 (secrets GARMIN_* posés côté Supabase). */
export const garminEnabled = import.meta.env.VITE_GARMIN_ENABLED === '1';
export const garminConnectedKey = (userId: string) => `altyo_garmin_connected_${userId}`;

/** Garmin : la fonction crée l'état + le PKCE côté serveur et renvoie l'adresse d'autorisation. */
export async function openGarminAuthorization() {
  const { url } = await invoke<{ url: string }>('wearables-oauth', { provider: 'garmin', action: 'start' });
  await Browser.open({ url });
}

export const disconnectGarmin = () => invoke<{ disconnected: boolean }>('wearables-oauth', { provider: 'garmin', action: 'disconnect' });

/** Séance Garmin reçue par le webhook (même forme que celle de Strava) → activité, même calcul que les imports de fichiers. */
export function garminToActivity(a: StravaActivity, userId: string): ActivityRecord {
  const act = buildActivityFromPoints(a.points, a.name || 'Activité Garmin', userId, a.sport, 'garmin');
  return a.summary ? applyWatchSummary(act, a.summary) : act;
}

interface GarminSyncResponse { activities: StravaActivity[]; ids: string[]; more: boolean }

/**
 * Récupère les séances Garmin en attente, par lots de 10. Chaque lot est enregistré (importBatch) AVANT d'être confirmé au
 * serveur au tour suivant : si l'appli s'arrête entre les deux, le lot est renvoyé à la synchro suivante (les doublons sont écartés).
 */
export async function syncGarminInbox(
  userId: string,
  importBatch: (acts: ActivityRecord[]) => { imported: number; duplicates: number }
): Promise<{ imported: number; duplicates: number; stopped?: string; unreadable?: string[] }> {
  const bad: string[] = [];
  const done = (r: { stopped?: string } = {}) => ({ imported, duplicates, ...r, ...(bad.length ? { unreadable: bad } : {}) });
  let ack: string[] = [];
  let imported = 0;
  let duplicates = 0;
  try {
    for (let round = 0; round < 20; round++) { // garde-fou : 200 séances max par synchro
      const r = await invoke<GarminSyncResponse>('garmin-sync', { ack });
      ack = [];
      if (!r.ids.length) return done();
      const acts: ActivityRecord[] = [];
      for (const a of r.activities) {
        try { acts.push(garminToActivity(a, userId)); } catch { bad.push(a.name || 'Sans titre'); } // confirmée quand même, sinon elle bloquerait la file ; l'appli le dit
      }
      const res = acts.length ? importBatch(acts) : { imported: 0, duplicates: 0 };
      imported += res.imported;
      duplicates += res.duplicates;
      ack = r.ids;
      if (!r.more) {
        await invoke('garmin-sync', { ack });
        return done();
      }
    }
    return done({ stopped: 'Import partiel (200 séances) : relance la synchronisation pour continuer.' });
  } catch (e: any) {
    return done({ stopped: `${errorText(e).replace(/\.$/, '')} — relance la synchronisation plus tard, elle reprendra là où elle s’est arrêtée.` });
  }
}

export type GarminResult = 'connected' | 'denied' | 'expired' | 'failed';

/** Retour de Garmin (com.altyo.outdoor://oauth-callback?garmin=…, posé par la fonction). Retourne la fonction de nettoyage. */
export function listenGarminCallback(onResult: (result: GarminResult) => void): () => void {
  const handle = CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(OAUTH_REDIRECT)) return;
    const params = new URL(url.replace('com.altyo.outdoor://', 'https://altyo.local/')).searchParams;
    const r = params.get('garmin');
    if (!r) return;
    await Browser.close().catch(() => {});
    onResult(r === 'connected' || r === 'denied' || r === 'expired' ? r : 'failed');
  });
  return () => { handle.then((h) => h.remove()); };
}

/** Écoute le retour de Strava dans l'appli. Retourne la fonction de nettoyage. */
export function listenStravaCallback(onCode: (code: string | null, error?: string) => void): () => void {
  const handle = CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(OAUTH_REDIRECT)) return;
    const params = new URL(url.replace('com.altyo.outdoor://', 'https://altyo.local/')).searchParams;
    const state = params.get('state') ?? '';
    if (!state.startsWith('strava_connect.')) return;
    await Browser.close().catch(() => {}); // déjà fermé sur certains appareils
    if (!stravaStateOk(state)) return onCode(null, STRAVA_UNEXPECTED);
    onCode(params.get('code'), params.get('error') ?? undefined);
  });
  return () => { handle.then((h) => h.remove()); };
}

/** Connexion Google ou Apple : ouverte dans le navigateur du téléphone (Google refuse les WebView d'applis). */
export async function openProviderSignIn(provider: 'google' | 'apple') {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    // select_account : Google affiche toujours le choix du compte au lieu de reprendre le dernier utilisé
    options: { redirectTo: OAUTH_REDIRECT, skipBrowserRedirect: true, ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}) }
  });
  if (error || !data?.url) throw new Error(error ? errorText(error) : 'Adresse de connexion absente');
  await Browser.open({ url: data.url });
}

/** Retour de la connexion Google, Apple ou Strava (hors liaison de Strava, gérée par listenStravaCallback). Retourne la fonction de nettoyage. */
export function listenSignInCallback(onResult: (user: { id: string; email?: string; user_metadata?: any } | null, error?: string) => void): () => void {
  const handle = CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(OAUTH_REDIRECT)) return;
    const params = new URL(url.replace('com.altyo.outdoor://', 'https://altyo.local/')).searchParams;
    const state = params.get('state') ?? '';
    if (params.has('garmin')) return; // connexion de Garmin : géré par listenGarminCallback
    if (state.startsWith('strava_connect.')) return; // connexion de Strava pour la synchro : géré par listenStravaCallback
    await Browser.close().catch(() => {});
    const code = params.get('code');
    if (!code || !supabase) return onResult(null, params.has('error') ? errorText({ code: params.get('error'), message: params.get('error_description') }) : 'Connexion annulée');
    try {
      if (state.startsWith('strava_login.')) {
        if (!stravaStateOk(state)) return onResult(null, STRAVA_UNEXPECTED);
        const { token_hash } = await invoke<{ token_hash: string }>('strava-login', { code });
        const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' });
        if (data?.user) localStorage.setItem(stravaConnectedKey(data.user.id), '1'); // synchro Strava automatique
        return onResult(data?.user ?? null, error ? errorText(error) : undefined);
      }
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      onResult(data?.user ?? null, error ? errorText(error) : undefined);
    } catch (e: any) {
      onResult(null, errorText(e));
    }
  });
  return () => { handle.then((h) => h.remove()); };
}

async function invoke<T>(name: string, body?: unknown): Promise<T> {
  if (!supabase) throw new Error('Supabase non configuré');
  // Coach et avalanche : 90 s. Les autres fonctions écrivent sur le serveur : on n'abandonne qu'après lui (coupé vers 150 s),
  // sinon des sorties Strava déjà marquées comme remises seraient perdues.
  const { data, error } = await supabase.functions.invoke(name, { body: body as any, timeout: /^(gemini-|bera)/.test(name) ? 90_000 : 160_000 });
  if (error) {
    // Le message utile est dans le corps de la réponse de la fonction
    const ctx = (error as any).context;
    if (ctx?.name === 'AbortError') throw new Error(errorText(ctx));
    const detail = await ctx?.json?.().catch(() => null);
    throw new Error(functionErrorMessage(name, ctx?.status, detail?.error, (error as any).name, error.message));
  }
  return data as T;
}

/** Erreur d'appel d'une fonction serveur, en clair : la cause et quoi faire. */
export function functionErrorMessage(name: string, status: number | undefined, detail: string | undefined, errorName: string, raw: string): string {
  if (detail) return errorText(detail);
  if (status === 404) return `Fonction serveur « ${name} » introuvable : elle n’est pas déployée (supabase functions deploy ${name}).`;
  if (status === 401) return 'Session expirée : reconnecte-toi.';
  if (errorName === 'FunctionsFetchError') return 'Serveur injoignable : vérifie la connexion internet.';
  return errorText(raw).replace('par une erreur', status ? `par une erreur (${status})` : 'par une erreur');
}

/** Bulletin avalanche Météo-France du massif de la position (arrondie à 0,1° avant l'envoi), mémorisé pour la session. */
const beraMemo = new Map<string, Promise<BeraResult>>();
export function fetchBera(lat: number, lon: number): Promise<BeraResult> {
  const k = `${roundPos(lat)},${roundPos(lon)}`;
  if (!beraMemo.has(k)) beraMemo.set(k, invoke<BeraResult>('bera', { lat: roundPos(lat), lon: roundPos(lon) }).catch((e) => { beraMemo.delete(k); throw e; }));
  return beraMemo.get(k)!;
}

/** « Tester le coach IA » : un appel minimal qui vérifie fonction déployée, clé, modèle et quota. */
export async function testGemini(): Promise<{ ms: number }> {
  const res = await invoke<{ analysis: string; ms: number }>('gemini-coach', { ping: true });
  return { ms: res.ms };
}

export const exchangeStravaCode = (code: string) => invoke<{ connected: boolean }>('strava-oauth', { code });
/** Efface le compte en ligne (toutes les tables suivent par « on delete cascade ») et révoque l'accès Strava. */
export const deleteCloudAccount = () => invoke<{ deleted: boolean }>('delete-account');

interface StravaActivity {
  name: string;
  sport: SportId;
  points: { lat: number; lon: number; ele: number; time: string; hr?: number; cad?: number; power?: number }[];
  summary?: WatchSummary;
}

/** Points Strava → activité, même calcul que les imports de fichiers (splits, D+, empreinte anti-doublon), puis chiffres Strava. */
export function stravaToActivity(a: StravaActivity, userId: string): ActivityRecord {
  const act = buildActivityFromPoints(a.points, a.name || 'Activité Strava', userId, a.sport, 'strava');
  return a.summary ? applyWatchSummary(act, a.summary) : act;
}

/** Récupère toutes les nouvelles activités Strava (par paquets de 10 côté serveur). */
interface StravaSyncResponse {
  activities: StravaActivity[];
  more: boolean;
  processed?: number;
  rateLimited?: boolean;
  unavailable?: boolean;
}

/**
 * Récupère les nouvelles activités par lots de 10. Le curseur est mémorisé côté serveur : en cas d'arrêt
 * (limite Strava, réseau, Strava indisponible), on renvoie ce qui a déjà été reçu — sinon ces activités,
 * déjà « consommées » par le curseur, seraient perdues — et la synchro suivante reprend au même endroit.
 */
export async function fetchNewStravaActivities(
  userId: string,
  onProgress?: (n: number) => void
): Promise<{ activities: ActivityRecord[]; stopped?: string; unreadable?: string[] }> {
  const all: ActivityRecord[] = [];
  const bad: string[] = [];
  const done = (stopped?: string) => ({ activities: all, ...(stopped ? { stopped } : {}), ...(bad.length ? { unreadable: bad } : {}) });
  const RESUME = 'relance la synchronisation plus tard, elle reprendra là où elle s’est arrêtée.';
  try {
    for (let round = 0; round < 20; round++) { // garde-fou : 200 activités max par synchro
      const r = await invoke<StravaSyncResponse>('strava-sync');
      for (const a of r.activities) {
        try { all.push(stravaToActivity(a, userId)); } catch { bad.push(a.name || 'Sans titre'); }
      }
      onProgress?.(all.length);
      if (r.rateLimited) return done(`Limite de requêtes Strava atteinte (environ 15 min d’attente) : ${RESUME}`);
      if (r.unavailable) return done(`Strava ne répond pas correctement : ${RESUME}`);
      if (!r.more) return done();
      if (r.processed === 0) return done(`Synchronisation bloquée : ${RESUME}`);
    }
    return done('Import partiel (200 activités) : relance la synchronisation pour continuer.');
  } catch (e: any) {
    return done(`${errorText(e).replace(/\.$/, '')} — ${RESUME}`);
  }
}

/** Un tour de conversation avec le coach ; `context` = chiffres calculés par l'appli (voir lib/coachChat). */
export async function askCoachChat(context: unknown, messages: { role: 'user' | 'coach'; text: string }[], coachStyle: string): Promise<string> {
  return (await invoke<{ reply: string }>('gemini-chat', { context, messages, coachStyle })).reply;
}

/** Rapport d'analyse d'une séance : l'IA explique des faits déjà calculés (voir lib/sessionAnalysis). */
export async function analyzeSession(facts: SessionFacts, coachStyle: string): Promise<SessionAnalysis> {
  const res = await invoke<{ analysis: SessionAnalysis }>('gemini-analyze', { facts, coachStyle });
  return res.analysis;
}

/** Gemini explique une proposition déjà calculée par les règles ; il ne reçoit ni nom, ni e-mail, ni trace. */
export async function explainProposalWithGemini(rec: CoachRecommendation, memory?: unknown): Promise<string> {
  const { situation, rationale, consequences, proposedAction } = rec;
  const res = await invoke<{ analysis: string }>('gemini-coach', {
    coachStyle: rec.style, memory, proposal: { situation, label: proposedAction.label, rationale, consequences }
  });
  return res.analysis;
}

/** Mot du jour : envoie seulement le texte du conseil décidé par les règles (ni nom, ni e-mail, ni trace). */
export async function rephraseDailyWithGemini(text: string, coachStyle: string, memory?: unknown): Promise<string> {
  const res = await invoke<{ analysis: string }>('gemini-coach', { daily: text, coachStyle, memory });
  return res.analysis;
}
