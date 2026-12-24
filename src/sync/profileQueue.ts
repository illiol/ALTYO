// Profil modifié mais pas encore reçu par le serveur : tant que la marque existe, le téléphone fait foi et l'envoi est retenté.
// Testé par src/tests/profileQueue.test.ts.
import { getLocal, removeLocal, setLocal } from '../lib/localStore';
import type { AthleteProfile } from '../types/altyo';

export const profileDirtyKey = (userId: string) => `altyo_profile_dirty_${userId}`;
export const isProfileDirty = (userId: string) => getLocal(profileDirtyKey(userId)) !== null;
export const markProfileDirty = (userId: string) => setLocal(profileDirtyKey(userId), crypto.randomUUID());

/** Envoie le profil ; la marque reste si l'envoi échoue ou si le profil a encore changé pendant l'envoi. */
export async function flushProfile(profile: AthleteProfile, send: (p: AthleteProfile) => Promise<boolean>): Promise<void> {
  const mark = getLocal(profileDirtyKey(profile.id));
  if (mark && (await send(profile)) && getLocal(profileDirtyKey(profile.id)) === mark) removeLocal(profileDirtyKey(profile.id));
}
