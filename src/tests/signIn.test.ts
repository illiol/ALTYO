// @vitest-environment jsdom
// Connexion Google / Apple / Strava : routage du retour dans l'appli et contrôle anti-falsification du retour Strava
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  urlListener: null as null | ((e: { url: string }) => Promise<void>),
  opened: [] as string[],
  invoke: vi.fn(),
  verifyOtp: vi.fn(),
  exchange: vi.fn(),
  oauth: vi.fn()
}));
vi.mock('@capacitor/app', () => ({
  App: { addListener: (_: string, cb: any) => { h.urlListener = cb; return Promise.resolve({ remove: () => {} }); } }
}));
vi.mock('@capacitor/browser', () => ({ Browser: { open: async ({ url }: { url: string }) => { h.opened.push(url); }, close: async () => {} } }));
vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: {
    functions: { invoke: h.invoke },
    auth: { verifyOtp: h.verifyOtp, exchangeCodeForSession: h.exchange, signInWithOAuth: h.oauth }
  }
}));
vi.stubEnv('VITE_STRAVA_CLIENT_ID', '123');

const { listenSignInCallback, listenStravaCallback, openStravaAuthorization, openProviderSignIn, openGarminAuthorization, listenGarminCallback, OAUTH_REDIRECT } = await import('../lib/cloudServices');

const back = (q: string) => h.urlListener!({ url: `${OAUTH_REDIRECT}?${q}` });

describe('Connexion avec Google, Apple, Strava', () => {
  let result: any[];
  beforeEach(() => {
    localStorage.clear();
    h.opened.length = 0;
    vi.clearAllMocks();
    result = [];
    listenSignInCallback((u, e) => result.push([u?.id ?? null, e]));
  });

  it('Strava : state aléatoire vérifié, jeton échangé contre une session, synchro Strava activée', async () => {
    await openStravaAuthorization('login');
    const state = new URL(h.opened[0]).searchParams.get('state')!;
    expect(state).toMatch(/^strava_login\./);
    h.invoke.mockResolvedValue({ data: { token_hash: 'th' }, error: null });
    h.verifyOtp.mockResolvedValue({ data: { user: { id: 'u9' } }, error: null });
    await back(`code=abc&state=${encodeURIComponent(state)}`);
    expect(h.invoke).toHaveBeenCalledWith('strava-login', { body: { code: 'abc' }, timeout: 160_000 });
    expect(h.verifyOtp).toHaveBeenCalledWith({ token_hash: 'th', type: 'magiclink' });
    expect(result).toEqual([['u9', undefined]]);
    expect(localStorage.getItem('altyo_strava_connected_u9')).toBe('1');
  });

  it('Strava : retour forgé (state inconnu) refusé sans appel au serveur', async () => {
    await openStravaAuthorization('login');
    await back('code=abc&state=strava_login.faux');
    expect(h.invoke).not.toHaveBeenCalled();
    expect(result[0][0]).toBeNull();
  });

  it('retour de la connexion Strava pour la synchro ignoré ici', async () => {
    await back('code=abc&state=strava_connect.x');
    expect(result).toEqual([]);
  });

  it('liaison de Strava : code aléatoire exigé, utilisable une fois ; lien forgé ou ancien code fixe refusés', async () => {
    const got: any[] = [];
    listenStravaCallback((c, e) => got.push([c, e]));
    await back('code=pirate&state=strava'); // code fixe d'avant : plus accepté
    expect(got).toEqual([]);
    result.length = 0;
    await back('code=pirate&state=strava_connect.faux');
    expect(got.pop()).toEqual([null, 'Retour Strava inattendu : recommence la connexion']);
    await openStravaAuthorization();
    const state = encodeURIComponent(new URL(h.opened.pop()!).searchParams.get('state')!);
    await back(`code=abc&state=${state}`);
    expect(got.pop()).toEqual(['abc', undefined]);
    await back(`code=abc&state=${state}`);
    expect(got.pop()[0]).toBeNull();
  });

  it('Garmin : le retour (?garmin=…) n’est jamais pris pour une connexion Google/Apple', async () => {
    await back('garmin=connected');
    await back('garmin=failed');
    expect(result).toEqual([]);
    expect(h.exchange).not.toHaveBeenCalled();
  });

  it('Garmin : démarrage côté serveur, puis résultat transmis ; valeur inconnue = échec', async () => {
    h.invoke.mockResolvedValue({ data: { url: 'https://connect.garmin.com/oauth2Confirm?x=1' }, error: null });
    await openGarminAuthorization();
    expect(h.invoke).toHaveBeenCalledWith('wearables-oauth', { body: { provider: 'garmin', action: 'start' }, timeout: 160_000 });
    expect(h.opened).toEqual(['https://connect.garmin.com/oauth2Confirm?x=1']);

    const got: string[] = [];
    listenGarminCallback((r) => got.push(r));
    await back('garmin=connected');
    await back('garmin=denied');
    await back('garmin=n_importe_quoi');
    await back('code=abc&state=strava'); // pas un retour Garmin
    expect(got).toEqual(['connected', 'denied', 'failed']);
  });

  it('Google et Apple : même retour PKCE', async () => {
    h.oauth.mockResolvedValue({ data: { url: 'https://x.supabase.co/auth/v1/authorize?provider=apple' }, error: null });
    await openProviderSignIn('apple');
    expect(h.oauth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'apple' }));
    h.exchange.mockResolvedValue({ data: { user: { id: 'g1' } }, error: null });
    await back('code=pkce');
    expect(h.exchange).toHaveBeenCalledWith('pkce');
    expect(result).toEqual([['g1', undefined]]);
  });
});
