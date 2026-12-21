import { describe, it, expect } from 'vitest';
import { zipSync } from 'fflate';
import { fetchToken, garminSinceDay, knownStarts, syncGarminPersonal, type Http, type HttpRequest } from '../sync/garminPersonal';
import { makeFit } from '../../tests-e2e/fixtures/make-fit.mjs';

const KEY = 'CLE-SECRETE-DE-TEST';
const zipOf = (start: string) => zipSync({ 'a.fit': makeFit({ start: new Date(start) }) });
const ACTS = [
  { activityId: 3, activityName: 'Sortie du matin', startTimeGMT: '2026-12-10 07:00:00' },
  { activityId: 2, activityName: 'Footing', startTimeGMT: '2026-12-05 07:00:00' },
  { activityId: 1, activityName: 'Vieille sortie', startTimeGMT: '2025-01-05 07:00:00' }
];
const fake = (opts: { tooMany?: number; tokenText?: string } = {}) => {
  const calls: HttpRequest[] = [];
  const http: Http = async (r) => {
    calls.push(r);
    if (r.url.includes('/personal-api-key/token')) return { status: 200, text: opts.tokenText ?? 'TOKEN123' };
    if (r.url.includes('/search/activities')) {
      const u = new URL(r.url), s = Number(u.searchParams.get('start')), l = Number(u.searchParams.get('limit'));
      return { status: 200, text: JSON.stringify(ACTS.slice(s, s + l)) };
    }
    const id = Number(r.url.split('/').pop());
    if (id === opts.tooMany) return { status: 429 };
    return { status: 200, bytes: zipOf(ACTS.find((a) => a.activityId === id)!.startTimeGMT.replace(' ', 'T') + 'Z') };
  };
  return { http, calls };
};

describe('Historique Garmin par clé personnelle', () => {
  it('jeton : texte brut ou JSON ; clé refusée = message clair sans la clé', async () => {
    expect(await fetchToken(KEY, fake().http)).toBe('TOKEN123');
    expect(await fetchToken(KEY, fake({ tokenText: '{"access_token":"T2"}' }).http)).toBe('T2');
    const refuse: Http = async () => ({ status: 401 });
    await expect(fetchToken(KEY, refuse)).rejects.toThrow(/refusé la clé/);
    await fetchToken(KEY, refuse).catch((e) => expect(String(e.message)).not.toContain(KEY));
  });

  it('parcourt toutes les pages, convertit, reprend le nom de la séance ; la clé n’est envoyée qu’au point d’échange du jeton', async () => {
    const { http, calls } = fake();
    const progress: string[] = [];
    const r = await syncGarminPersonal({ key: KEY, userId: 'u', fallbackSport: 'running', http, pageSize: 2, delayMs: 0, onProgress: (m) => progress.push(m) });
    expect(r.listed).toBe(3);
    expect(r.activities).toHaveLength(3);
    expect(r.activities.map((a) => a.title).sort()).toEqual(['Footing', 'Sortie du matin', 'Vieille sortie']);
    expect(calls.filter((c) => c.url.includes('/search/activities'))).toHaveLength(2); // 2 + 1
    expect(calls.filter((c) => c.headers.Authorization?.includes(KEY)).map((c) => c.url)).toEqual([expect.stringContaining('/personal-api-key/token')]);
    expect(calls.some((c) => c.url.includes(KEY))).toBe(false);
    expect(progress.length).toBeGreaterThan(0);
  });

  it('séances déjà présentes (départ à ±2 min) non retéléchargées', async () => {
    const { http, calls } = fake();
    const known = knownStarts([{ startTime: '2026-12-10T07:01:00.000Z' } as any]);
    const r = await syncGarminPersonal({ key: KEY, userId: 'u', fallbackSport: 'running', http, delayMs: 0, isKnown: known });
    expect(r.skippedKnown).toBe(1);
    expect(r.activities).toHaveLength(2);
    expect(calls.filter((c) => c.url.includes('/download-service/')).map((c) => c.url.split('/').pop())).toEqual(['2', '1']);
  });

  it('« trop de requêtes » : on garde ce qui est converti et on le dit', async () => {
    const r = await syncGarminPersonal({ key: KEY, userId: 'u', fallbackSport: 'running', http: fake({ tooMany: 2 }).http, delayMs: 0 });
    expect(r.activities).toHaveLength(1);
    expect(r.stopped).toMatch(/patienter/);
  });

  it('synchro courante : filtre de date envoyé, 3 jours de marge', async () => {
    expect(garminSinceDay('2026-12-10T12:00:00.000Z')).toBe('2026-12-07');
    expect(garminSinceDay(null)).toBeUndefined();
    const { http, calls } = fake();
    await syncGarminPersonal({ key: KEY, userId: 'u', fallbackSport: 'running', http, delayMs: 0, sinceDay: '2026-12-07' });
    expect(calls.find((c) => c.url.includes('/search/activities'))!.url).toContain('startDate=2026-12-07');
  });
});

import { expiryWarning, testGarminKey } from '../sync/garminPersonal';
describe('Expiration, test de clé et arrêt', () => {
  it('rappel : seulement dans les 7 derniers jours ou après expiration', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    expect(expiryWarning(null, now)).toBeNull();
    expect(expiryWarning('pas une date', now)).toBeNull();
    expect(expiryWarning('2027-03-01T00:00:00Z', now)).toBeNull();
    expect(expiryWarning('2026-12-20T00:00:00Z', now)).toMatch(/expire vers le 20 décembre 2026/);
    expect(expiryWarning('2026-12-01T00:00:00Z', now)).toMatch(/a expiré/);
  });
  it('test de clé : accepte ou refuse sans rien importer', async () => {
    const { http, calls } = fake();
    await testGarminKey(KEY, http);
    expect(calls).toHaveLength(1);
    await expect(testGarminKey(KEY, async () => ({ status: 403 }))).rejects.toThrow(/refusé la clé/);
  });
  it('bouton « Arrêter » : on garde ce qui est converti', async () => {
    const { http } = fake();
    const signal = { stopped: false };
    const r = await syncGarminPersonal({ key: KEY, userId: 'u', fallbackSport: 'running', http, delayMs: 0, signal, onProgress: () => { signal.stopped = true; } });
    expect(r.stopped).toBe('Import arrêté.');
    expect(r.activities).toHaveLength(1);
  });
});
