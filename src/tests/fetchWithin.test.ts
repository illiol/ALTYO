import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorText } from '../lib/errorText';
import { fetchWithin } from '../lib/fetchWithin';
import { downloadTiles, tileHandler } from '../lib/offlineTiles';
import { patientFetch } from '../lib/supabase';

/** Serveur muet : ne répond jamais, comme un réseau de montagne ; seul un abandon termine l'attente. */
const silent = vi.fn((_: unknown, init?: RequestInit) => new Promise<Response>((_ok, no) => {
  init?.signal?.addEventListener('abort', () => no(new DOMException('This operation was aborted', 'AbortError')));
}));
const settled = (p: Promise<unknown>) => { const s = { done: false, error: undefined as any }; p.then(() => { s.done = true; }, (e) => { s.done = true; s.error = e; }); return s; };

describe('Délai maximum des appels réseau', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('fetch', silent); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('serveur muet : abandon à l’heure dite, avec un message clair', async () => {
    const s = settled(fetchWithin(1000, 'https://x'));
    await vi.advanceTimersByTimeAsync(999); expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1); expect(errorText(s.error)).toMatch(/^Pas de réponse à temps/);
  });
  it('réponse commencée puis figée : le second délai prend le relais', async () => {
    let signal: AbortSignal | undefined;
    await fetchWithin(1000, 'https://x', {}, async (_, init) => { signal = init!.signal!; return new Response('ok'); }, 5000);
    await vi.advanceTimersByTimeAsync(4999); expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1); expect(signal!.aborted).toBe(true);
  });
  it('annulation par l’utilisateur : immédiate, même demandée avant', async () => {
    const ctl = new AbortController(), s = settled(fetchWithin(1000, 'https://x', { signal: ctl.signal }));
    ctl.abort(); await vi.advanceTimersByTimeAsync(0);
    expect(s.error?.name).toBe('AbortError');
  });
  it('Supabase : un gros envoi a plus de temps, une fonction serveur garde le sien', async () => {
    const small = settled(patientFetch('https://p/rest/v1/t', { method: 'POST', body: '{}' }));
    const big = settled(patientFetch('https://p/rest/v1/t', { method: 'POST', body: 'x'.repeat(3_000_000) })); // 3 Mo
    const fn = settled(patientFetch('https://p/functions/v1/strava-sync', { method: 'POST' }));
    await vi.advanceTimersByTimeAsync(31_000); expect([small.done, big.done]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(300_000); expect([big.done, fn.done]).toEqual([true, false]);
  });
  it('carte : un délai dépassé est une erreur visible, un abandon de MapLibre reste un abandon', async () => {
    const late = settled(tileHandler({ url: 'altyo-tile://https://t/1' }));
    await vi.advanceTimersByTimeAsync(20_000); expect(late.error?.name).toBe('Error');
    const ctl = new AbortController(), gone = settled(tileHandler({ url: 'altyo-tile://https://t/1' }, ctl));
    await vi.advanceTimersByTimeAsync(0); ctl.abort(); await vi.advanceTimersByTimeAsync(0);
    expect(gone.error?.name).toBe('AbortError');
  });
  it('zone hors ligne : les tuiles muettes sont comptées manquantes, le téléchargement se termine', async () => {
    vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put: async () => undefined }) });
    const run = downloadTiles('z', Array.from({ length: 8 }, (_, i) => `https://t/${i}`), () => undefined, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(await run).toMatchObject({ ok: 0, failed: 8, cancelled: false });
  });
});
