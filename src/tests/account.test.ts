// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  LOCAL_PROFILES_KEY, SESSION_USER_KEY, PRIVACY_VERSION,
  loadLocalProfiles, saveLocalProfile, checkLocalPin, hasConsent, recordConsent, deleteLocalUserData
} from '../lib/account';
import { AthleteProfile } from '../types/altyo';
import { readdirSync, readFileSync } from 'node:fs';
import { PERSONAL_KEYS, openLocalFor } from '../lib/localStore';
import { sendChat } from '../lib/coachChat';
import { __setVault } from '../sync/secureStore';

const profile = (id: string, email: string): AthleteProfile => ({
  id, email, fullName: id, isDemo: false, primarySport: 'trail', level: 'intermediaire', weeklyHoursTarget: 6, coachStyle: 'bienveillant'
});

describe('Compte local et RGPD', () => {
  beforeEach(() => localStorage.clear());

  it('PIN enregistré chiffré, jamais en clair, et vérifié', async () => {
    await saveLocalProfile('A@test.fr', profile('local_a', 'a@test.fr'), '1234');
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY)!;
    expect(raw).not.toContain('1234');
    const e = loadLocalProfiles()['a@test.fr'];
    expect(e.pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await checkLocalPin('a@test.fr', e, '1234')).toBe(true);
    expect(await checkLocalPin('a@test.fr', e, '0000')).toBe(false);
  });

  it('ancien PIN en clair : accepté puis converti, mauvais PIN refusé', async () => {
    localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify({ 'b@test.fr': { profile: profile('local_b', 'b@test.fr'), pin: '4321' } }));
    expect(await checkLocalPin('b@test.fr', loadLocalProfiles()['b@test.fr'], '9999')).toBe(false);
    expect(localStorage.getItem(LOCAL_PROFILES_KEY)).toContain('"pin":"4321"'); // rien changé sur échec
    expect(await checkLocalPin('b@test.fr', loadLocalProfiles()['b@test.fr'], '4321')).toBe(true);
    const e = loadLocalProfiles()['b@test.fr'];
    expect(e.pin).toBeUndefined();
    expect(await checkLocalPin('b@test.fr', e, '4321')).toBe(true);
  });

  it('profil sans PIN : accès libre comme en V4.6', async () => {
    await saveLocalProfile('c@test.fr', profile('local_c', 'c@test.fr'), '');
    expect(await checkLocalPin('c@test.fr', loadLocalProfiles()['c@test.fr'], 'nimporte')).toBe(true);
  });

  it('consentement : absent, enregistré, redemandé si la politique change', () => {
    expect(hasConsent('u1')).toBe(false);
    recordConsent('u1');
    expect(hasConsent('u1')).toBe(true);
    expect(hasConsent('u2')).toBe(false);
    localStorage.setItem('altyo_consent_u1', JSON.stringify({ version: PRIVACY_VERSION - 1, date: '2026-01-01' }));
    expect(hasConsent('u1')).toBe(false);
  });

  it('effacement : toutes les données du compte, aucune d’un autre compte', async () => {
    const a = profile('local_a', 'a@test.fr'), b = profile('local_b', 'b@test.fr');
    await saveLocalProfile('a@test.fr', a, '1');
    await saveLocalProfile('b@test.fr', b, '2');
    for (const id of ['local_a', 'local_b'])
      for (const k of [`altyo_v4_workspace_${id}`, `altyo_secours_${id}`, `altyo_profile_dirty_${id}`, `altyo_hc_enabled_${id}`, `altyo_hc_last_sync_${id}`, `altyo_strava_connected_${id}`]) localStorage.setItem(k, '1');
    recordConsent('local_a'); recordConsent('local_b');
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(a));

    await deleteLocalUserData(a);

    const left = Object.keys(localStorage).filter((k) => k.includes('local_a'));
    expect(left).toEqual([]);
    expect(localStorage.getItem(SESSION_USER_KEY)).toBeNull();
    expect(Object.keys(loadLocalProfiles())).toEqual(['b@test.fr']);
    expect(hasConsent('local_b')).toBe(true);
    expect(localStorage.getItem('altyo_v4_workspace_local_b')).toBe('1');
  });

  it('changement de compte : discussion, analyses et position ne suivent pas ; elles reviennent avec leur compte', () => {
    localStorage.setItem('altyo.coachChat.v1', '"Alice"'); // version précédente : sans propriétaire
    openLocalFor('local_a');
    expect(localStorage.getItem('altyo.coachChat.v1')).toBe('"Alice"');
    openLocalFor('local_b');
    expect(PERSONAL_KEYS.map((k) => localStorage.getItem(k)).filter(Boolean)).toEqual([]);
    localStorage.setItem('altyo.coachChat.v1', '"Bob"');
    openLocalFor('local_a');
    expect(localStorage.getItem('altyo.coachChat.v1')).toBe('"Alice"');
  });

  it('réponse du coach arrivée après un changement de compte : jetée', async () => {
    openLocalFor('local_a');
    await sendChat('douleur au genou', {}, 'bienveillant', async () => { openLocalFor('local_b'); return 'réponse pour Alice'; });
    expect(localStorage.getItem('altyo.coachChat.v1')).toBeNull();
    openLocalFor('local_a');
    expect(localStorage.getItem('altyo.coachChat.v1')).toContain('douleur au genou');
  });

  it.each([['ouvert', 'local_a'], ['de côté', 'local_b']])('effacement (compte %s) : aucune clé du code n’est oubliée', async (_n, opened) => {
    // Toutes les clés écrites dans le code : une nouvelle clé doit être rangée par compte, ou déclarée ici comme réglage du téléphone
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name) && !d.includes('tests') ? [`${d}/${f.name}`] : []));
    const code = files('src').map((f) => readFileSync(f, 'utf8')).join('\n');
    const keys = [...new Set([...code.matchAll(/['"`](altyo[._][\w.-]*(?:\$\{(?:userId|profile\.id)\})?[\w.]*)['"`]/g)].map((m) => m[1]))].filter((k) => !/^altyo_(activities|goals|profiles|sessions|extras)$/.test(k));
    const device = ['altyo.peaks.ok', 'altyo.peaks.v1', 'altyo.nav.awake', 'altyo.nav.record', 'altyo.nav.slots', 'altyo.planCalView', 'altyo.map.base.v1', 'altyo.map.overlays.v1', 'altyo.conditions.ok',
      'altyo.eco.v1', 'altyo.theme', 'altyo.blocs', 'altyo.theme.beforeSun', 'altyo_reminder_v1', 'altyo_strava_login_state', LOCAL_PROFILES_KEY];
    expect(keys.length).toBeGreaterThan(30);
    openLocalFor('local_a');
    for (const k of keys) if (!['altyo.owner', LOCAL_PROFILES_KEY].includes(k)) localStorage.setItem(k.replace(/\$\{.*\}/, 'local_a'), 'SECRET-A');
    openLocalFor(opened);
    await deleteLocalUserData(profile('local_a', 'a@test.fr'));
    expect(Object.keys(localStorage).filter((k) => localStorage.getItem(k) === 'SECRET-A' && !device.includes(k))).toEqual([]);
  });

  it('effacement : la clé Garmin du coffre-fort part aussi', async () => {
    const vault = new Map([['altyo_garmin_personal_key_local_a', 'jeton'], ['altyo_garmin_personal_key_local_b', 'autre']]);
    __setVault({ getItem: async (k) => vault.get(k) ?? null, setItem: async (k, v) => { vault.set(k, v); }, removeItem: async (k) => { vault.delete(k); } });
    await deleteLocalUserData(profile('local_a', 'a@test.fr'));
    __setVault(null);
    expect([...vault.keys()]).toEqual(['altyo_garmin_personal_key_local_b']);
  });
});
