// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const h = vi.hoisted(() => ({ sync: vi.fn(), test: vi.fn() }));
vi.mock('../sync/garminPersonal', async (orig) => ({ ...(await orig<typeof import('../sync/garminPersonal')>()), syncGarminPersonal: h.sync, testGarminKey: h.test }));
const { GarminPersonalPanel } = await import('../components/GarminPersonalPanel');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root, el: HTMLElement;
const KEY = 'CLE-DE-TEST-123';
const mount = async (imported = vi.fn(() => ({ imported: 2, duplicates: 0 }))) => {
  await act(async () => { root.render(<GarminPersonalPanel userId="u1" primarySport="running" activities={[]} onActivitiesImported={imported} />); });
  return imported;
};
const btn = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(t)) as HTMLButtonElement;
const click = async (t: string) => { await act(async () => btn(t).click()); };
const type = async (v: string) => { const i = el.querySelector('input[type=password]') as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }); };

beforeEach(() => { localStorage.clear(); h.sync.mockReset(); h.test.mockReset(); el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); });
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Assistant historique Garmin (clé personnelle)', () => {
  it('carte d’entrée : explication, rien n’est lancé, l’assistant s’ouvre à l’étape 1 avec la mention d’usage personnel', async () => {
    await mount();
    expect(el.textContent).toContain('Récupérer mon historique Garmin');
    expect(h.sync).not.toHaveBeenCalled();
    await click('Ouvrir l’assistant');
    expect(el.textContent).toContain('étape 1 sur 5');
    expect(el.textContent).toContain('Usage personnel');
  });

  it('parcours complet : créer, tester (clé gardée sur le téléphone, expiration déclarée), importer depuis une date, terminer', async () => {
    h.test.mockResolvedValue(undefined);
    h.sync.mockResolvedValue({ activities: [{ id: 'a' }, { id: 'b' }], listed: 2, skippedKnown: 0, failed: 0 });
    const imported = await mount();
    await click('Ouvrir l’assistant'); await click('Commencer');
    expect(el.textContent).toContain('Ouvrir la page Garmin');
    expect((el.querySelector('a[href*="personalApiToken"]') as HTMLAnchorElement).target).toBe('_blank');
    await act(async () => (el.querySelector('input[name="garmin-exp"]:not(:checked)') as HTMLInputElement).click());
    await click('Suivant');
    expect(btn('Suivant')).toBeUndefined(); // pas de suite tant que la clé n’est pas testée
    await type(` ${KEY} `);
    await click('Tester la clé');
    expect(h.test).toHaveBeenCalledWith(KEY);
    expect(localStorage.getItem('altyo_garmin_personal_key_u1')).toBe(KEY);
    expect(Date.parse(localStorage.getItem('altyo_garmin_personal_exp_u1')!)).toBeGreaterThan(Date.now());
    expect(el.textContent).toContain('Clé valide');
    expect(el.textContent).not.toContain(KEY);
    await click('Suivant');
    await act(async () => (el.querySelector('input[name="garmin-period"][type=radio]:not(:checked)') as HTMLInputElement).click());
    await click('Lancer l’import');
    expect(h.sync.mock.calls[0][0]).toMatchObject({ key: KEY, userId: 'u1' });
    expect(imported).toHaveBeenCalledWith(expect.any(Array), { history: true, auto: true });
    expect(localStorage.getItem('altyo_garmin_personal_last_u1')).toBeTruthy();
    await click('Suivant');
    expect(el.textContent).toContain('2 séances ajoutées');
    await click('Terminer');
    expect(el.textContent).toContain('Clé enregistrée sur ce téléphone');
  });

  it('clé refusée : message clair, rien n’est enregistré, pas d’étape suivante', async () => {
    h.test.mockRejectedValue(new Error('Garmin a refusé la clé (expirée ou supprimée). Crées-en une nouvelle sur Garmin Connect.'));
    await mount();
    await click('Ouvrir l’assistant'); await click('Commencer'); await click('Suivant');
    await type(KEY);
    await click('Tester la clé');
    expect(el.textContent).toContain('refusé la clé');
    expect(localStorage.getItem('altyo_garmin_personal_key_u1')).toBeNull();
    expect(btn('Suivant')).toBeUndefined();
  });

  it('import interrompu : pas d’horodatage de dernière synchro ; « Oublier la clé » efface clé, date et expiration', async () => {
    for (const k of ['key', 'exp']) localStorage.setItem(`altyo_garmin_personal_${k}_u1`, k === 'key' ? KEY : new Date(Date.now() + 86400000).toISOString());
    h.sync.mockResolvedValue({ activities: [], listed: 0, skippedKnown: 0, failed: 0, stopped: 'Garmin demande de patienter' });
    await mount();
    await click('Synchroniser maintenant');
    expect(localStorage.getItem('altyo_garmin_personal_last_u1')).toBeNull();
    expect(el.textContent).toContain('Interrompu');
    expect(el.textContent).toContain('expire'); // alerte : expiration dans moins de 7 jours
    localStorage.setItem('altyo_garmin_personal_last_u1', 'x');
    await click('Oublier la clé');
    for (const k of ['key', 'last', 'exp']) expect(localStorage.getItem(`altyo_garmin_personal_${k}_u1`)).toBeNull();
  });
});
