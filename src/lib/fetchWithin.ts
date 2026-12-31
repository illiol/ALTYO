/**
 * `fetch` avec un délai maximum : `ms` pour que la réponse commence, puis `bodyMs` pour la recevoir en entier.
 * L'abandon garde le nom « AbortError » : Supabase ne relance pas la requête, et `errorText` le dit en clair. Testé par src/tests/fetchWithin.test.ts.
 */
export async function fetchWithin(ms: number, input: RequestInfo | URL, init: RequestInit = {}, fetchFn: typeof fetch = fetch, bodyMs = ms): Promise<Response> {
  const ctl = new AbortController(), outer = init.signal, stop = () => ctl.abort();
  const release = () => { clearTimeout(timer); outer?.removeEventListener('abort', stop); };
  let timer = setTimeout(stop, ms);
  if (outer?.aborted) stop();
  outer?.addEventListener('abort', stop);
  try {
    const res = await fetchFn(input, { ...init, signal: ctl.signal });
    clearTimeout(timer);
    timer = setTimeout(() => { stop(); release(); }, bodyMs); // sans effet si tout est déjà lu
    return res;
  } catch (e) { release(); throw e; }
}
