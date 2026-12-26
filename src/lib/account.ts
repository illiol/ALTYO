// Compte : profils locaux, PIN chiffré, consentement RGPD, effacement des données de l'appareil.
import { forgetPending } from '../sync/pendingQueue';
import { removeSecret } from '../sync/secureStore';
import { garminPersonalKeyStore } from '../sync/garminPersonal';
import { DEFAULT_REMINDER, syncReminders } from './dailyReminder';
import { forgetLocalOf, localOwner, removeLocal } from './localStore';
import { forgetZone, loadZones } from './offlineTiles';
import { AthleteProfile } from '../types/altyo';
import { deleteWorkspace, idbDelete, rescueKey } from '../data/storage';
import { profileDirtyKey } from '../sync/profileQueue';

export const LOCAL_PROFILES_KEY = 'altyo_v4_local_profiles';
export const SESSION_USER_KEY = 'altyo_v4_current_user';
/** À augmenter quand la politique change sur un point important : le consentement est alors redemandé. */
export const PRIVACY_VERSION = 3; // 2 : mémoire du coach envoyée à Gemini ; 3 : année de naissance et réglages copiés dans le compte en ligne

export interface LocalProfileEntry {
  profile: AthleteProfile;
  pin?: string; // ancien format (PIN en clair), converti à la connexion suivante
  pinHash?: string;
  pinSalt?: string;
  asked?: true; // mot de passe saisi depuis qu'il est exigé ; absent : à faire choisir de nouveau (LocalUnlock)
}

export function loadLocalProfiles(): Record<string, LocalProfileEntry> {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalEntry(email: string, entry: LocalProfileEntry) {
  const all = loadLocalProfiles();
  all[email.toLowerCase()] = entry;
  localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(all));
}

const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

async function pbkdf2(pin: string, saltHex: string): Promise<string> {
  if (!crypto?.subtle) throw new Error('Chiffrement indisponible : ouvre ALTYO en https ou dans l’application.');
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256));
}

export async function saveLocalProfile(email: string, profile: AthleteProfile, pin?: string) {
  if (!pin) return saveLocalEntry(email, { profile });
  const pinSalt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  saveLocalEntry(email, { profile, asked: true, pinSalt, pinHash: await pbkdf2(pin, pinSalt) });
}

/** Vérifie le PIN (sans PIN enregistré : accès libre, comme en V4.6) ; convertit un ancien PIN en clair. */
export async function checkLocalPin(email: string, entry: LocalProfileEntry, pin: string): Promise<boolean> {
  if (entry.pinHash && entry.pinSalt) return (await pbkdf2(pin, entry.pinSalt)) === entry.pinHash;
  if (!entry.pin) return true;
  if (entry.pin !== pin) return false;
  await saveLocalProfile(email, entry.profile, pin);
  return true;
}

const consentKey = (userId: string) => `altyo_consent_${userId}`;

export function hasConsent(userId: string): boolean {
  try {
    return JSON.parse(localStorage.getItem(consentKey(userId)) ?? 'null')?.version >= PRIVACY_VERSION;
  } catch {
    return false;
  }
}

export function recordConsent(userId: string) {
  localStorage.setItem(consentKey(userId), JSON.stringify({ version: PRIVACY_VERSION, date: new Date().toISOString() }));
}

/** Efface tout ce qu'ALTYO garde sur l'appareil pour ce compte (les autres comptes ne sont pas touchés). */
export async function deleteLocalUserData(profile: AthleteProfile) {
  // Cartes hors ligne, notifications (elles citent les séances) et clé Garmin du coffre-fort : une étape en échec n'empêche pas les autres
  await Promise.allSettled([
    deleteWorkspace(profile.id), idbDelete(`recording_${profile.id}`), forgetPending(profile.id),
    removeSecret(garminPersonalKeyStore(profile.id)), syncReminders([], DEFAULT_REMINDER),
    ...loadZones(localOwner() === profile.id ? undefined : `altyo.offline.v1@${profile.id}`).map((z) => forgetZone(z.id))
  ]);
  forgetLocalOf(profile.id);
  for (const k of [
    `altyo_v4_workspace_${profile.id}`,
    rescueKey(profile.id),
    profileDirtyKey(profile.id),
    `altyo_hc_enabled_${profile.id}`,
    `altyo_hc_last_sync_${profile.id}`,
    `altyo_strava_connected_${profile.id}`,
    `altyo_garmin_connected_${profile.id}`,
    `altyo.extras.seen.${profile.id}`,
    `altyo.versions.v1.${profile.id}`,
    `altyo.cloudBackfill.v1.${profile.id}`,
    `altyo_garmin_personal_key_${profile.id}`, // clé API personnelle Garmin : doit disparaître avec le compte
    `altyo_garmin_personal_last_${profile.id}`,
    `altyo_garmin_personal_exp_${profile.id}`,
    consentKey(profile.id),
    SESSION_USER_KEY
  ])
    removeLocal(k);
  const all = loadLocalProfiles();
  for (const [email, e] of Object.entries(all)) if (e.profile.id === profile.id) delete all[email];
  localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(all));
}
