// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { __setVault, getSecret, removeSecret, setSecret } from '../sync/secureStore';

// Coffre-fort natif simulé (sur téléphone : Android Keystore)
const box = new Map<string, string>();
const fakeVault = { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => { box.set(k, v); }, removeItem: async (k: string) => { box.delete(k); } };

describe('Secrets sur l’appareil', () => {
  beforeEach(() => { localStorage.clear(); box.clear(); __setVault(null); });

  it('navigateur (pas de coffre-fort) : stockage local comme avant', async () => {
    await setSecret('k', 'v');
    expect(localStorage.getItem('k')).toBe('v');
    expect(await getSecret('k')).toBe('v');
  });
  it('téléphone : le secret va au coffre-fort, jamais en clair', async () => {
    __setVault(fakeVault);
    await setSecret('k', 'v');
    expect(box.get('k')).toBe('v');
    expect(localStorage.getItem('k')).toBeNull();
  });
  it('migration : une clé gardée en clair par une ancienne version passe au coffre-fort et la copie en clair est effacée', async () => {
    localStorage.setItem('k', 'ancienne');
    __setVault(fakeVault);
    expect(await getSecret('k')).toBe('ancienne');
    expect(box.get('k')).toBe('ancienne');
    expect(localStorage.getItem('k')).toBeNull();
  });
  it('oublier : effacée des deux côtés', async () => {
    __setVault(fakeVault);
    await setSecret('k', 'v'); localStorage.setItem('k', 'reste');
    await removeSecret('k');
    expect(box.has('k')).toBe(false);
    expect(localStorage.getItem('k')).toBeNull();
  });
  it('vrai module du téléphone (non simulé) : le coffre-fort répond', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const answer = await Promise.race([setSecret('garmin', 'cle').then(() => getSecret('garmin')), new Promise((r) => setTimeout(() => r('BLOQUÉ'), 1500))]);
    vi.restoreAllMocks();
    expect(answer).toBe('cle');
  });
});
