// Secrets de l'utilisateur sur l'appareil (lot 5, sécurité) : sur téléphone, coffre-fort natif (Android Keystore, via
// @aparajita/capacitor-secure-storage) ; dans un navigateur, qui n'en a pas, le stockage local comme avant.
// Migration : un secret déjà gardé en clair (versions précédentes) passe au coffre-fort à la première lecture, puis la copie
// en clair est effacée. Testé par src/tests/secureStore.test.ts.
import { Capacitor } from '@capacitor/core';

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> };
let vault: Promise<Store> | null = null;
/**
 * Coffre-fort natif, chargé seulement sur téléphone ; `__setVault` sert aux tests. Jamais rendu tel quel par une promesse : un module
 * Capacitor répond à n'importe quel nom, donc aussi à `then`. La promesse le prend alors pour une autre promesse et attend sans fin.
 */
const native = () => (vault ??= import('@aparajita/capacitor-secure-storage').then(({ SecureStorage: s }) => ({
  getItem: (k) => s.getItem(k), setItem: (k, v) => s.setItem(k, v), removeItem: (k) => s.removeItem(k)
})));
export const __setVault = (v: Store | null) => { vault = v ? Promise.resolve(v) : null; };
const useVault = () => vault !== null || Capacitor.isNativePlatform();

const plain = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* idem */ } }
};

export async function getSecret(k: string): Promise<string | null> {
  if (!useVault()) return plain.get(k);
  const v = await native();
  const found = await v.getItem(k);
  if (found !== null) return found;
  const old = plain.get(k);
  if (old !== null) { await v.setItem(k, old); plain.del(k); } // migration depuis le stockage en clair
  return old;
}

export async function setSecret(k: string, value: string): Promise<void> {
  if (!useVault()) return plain.set(k, value);
  await (await native()).setItem(k, value);
  plain.del(k);
}

export async function removeSecret(k: string): Promise<void> {
  plain.del(k);
  if (useVault()) await (await native()).removeItem(k);
}
