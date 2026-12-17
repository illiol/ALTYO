// Connexion Garmin (OAuth 2.0 PKCE). Seule marque branchée ici ; Strava a ses propres fonctions.
// Une seule URL, déclarée chez Garmin comme adresse de redirection :
//   <projet>.supabase.co/functions/v1/wearables-oauth?provider=garmin
//   POST (appli connectée) {provider:'garmin', action:'start'}      -> {url} à ouvrir dans le navigateur
//   POST (appli connectée) {provider:'garmin', action:'disconnect'} -> supprime l'inscription chez Garmin + les jetons
//   GET  (retour du navigateur, sans jeton de session) ?code&state  -> échange du code, puis retour dans l'appli
// Déploiement : supabase functions deploy wearables-oauth --no-verify-jwt (voir config.toml : le retour de Garmin n'a pas de jeton).
// Secrets : GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET (jamais dans l'appli). Facultatif : GARMIN_REDIRECT_URI.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import {
  GARMIN_API, GARMIN_TOKEN_URL, appRedirect, buildAuthorizeUrl, codeChallenge, garminExpiry, randomToken
} from '../_shared/garmin.ts';
import { getGarminAccessToken } from '../_shared/garminToken.ts';

const STATE_TTL_MS = 10 * 60_000;
const redirect = (result: Parameters<typeof appRedirect>[0]) =>
  new Response(null, { status: 302, headers: { Location: appRedirect(result) } });

const redirectUri = () =>
  Deno.env.get('GARMIN_REDIRECT_URI') ?? `${Deno.env.get('SUPABASE_URL')}/functions/v1/wearables-oauth?provider=garmin`;
const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function start(req: Request) {
  const user = await getUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);
  const clientId = Deno.env.get('GARMIN_CLIENT_ID');
  if (!clientId || !Deno.env.get('GARMIN_CLIENT_SECRET')) return json({ error: 'Secrets GARMIN_CLIENT_ID / GARMIN_CLIENT_SECRET manquants' }, 500);

  const db = admin();
  // Ménage : états abandonnés (plus d'une heure) et ancien essai de cet utilisateur
  await db.from('oauth_states').delete().lt('created_at', new Date(Date.now() - 3_600_000).toISOString());
  await db.from('oauth_states').delete().eq('user_id', user.id).eq('provider', 'garmin');

  const state = randomToken(32);
  const verifier = randomToken(64);
  const { error } = await db.from('oauth_states').insert({ state, user_id: user.id, provider: 'garmin', code_verifier: verifier });
  if (error) return json({ error: error.message }, 500);
  return json({ url: buildAuthorizeUrl({ clientId, redirectUri: redirectUri(), state, challenge: await codeChallenge(verifier) }) });
}

async function disconnect(req: Request) {
  const user = await getUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);
  const db = admin();
  const { data: conn } = await db.from('wearable_connections').select('*').eq('user_id', user.id).eq('provider', 'garmin').maybeSingle();
  if (conn) {
    // Garmin exige de supprimer l'inscription quand l'utilisateur se déconnecte ici ; au mieux, la déconnexion locale ne doit pas en dépendre
    try {
      const token = await getGarminAccessToken(db, conn);
      await fetch(`${GARMIN_API}/user/registration`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    } catch (e) {
      console.warn('Suppression de l’inscription Garmin impossible', e);
    }
    await db.from('wearable_connections').delete().eq('id', conn.id);
    await db.from('garmin_inbox').delete().eq('user_id', user.id);
  }
  return json({ disconnected: true });
}

async function callback(url: URL) {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!state) return redirect('failed');
  const db = admin();

  // État à usage unique : lu puis supprimé, y compris si l'utilisateur a refusé
  const { data: row } = await db.from('oauth_states').select('*').eq('state', state).eq('provider', 'garmin').maybeSingle();
  if (!row) return redirect('failed'); // inconnu ou déjà utilisé : lien forgé ou rejoué
  await db.from('oauth_states').delete().eq('state', state);
  if (Date.now() - Date.parse(row.created_at) > STATE_TTL_MS) return redirect('expired');
  if (!code) return redirect('denied');

  try {
    const res = await fetch(GARMIN_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: Deno.env.get('GARMIN_CLIENT_ID') ?? '',
        client_secret: Deno.env.get('GARMIN_CLIENT_SECRET') ?? '',
        code,
        code_verifier: row.code_verifier,
        redirect_uri: redirectUri()
      })
    });
    const t = await res.json().catch(() => ({}));
    if (!res.ok || !t.access_token) {
      console.warn('Échange Garmin refusé', res.status, t?.error);
      return redirect('failed');
    }

    const auth = { Authorization: `Bearer ${t.access_token}` };
    const idRes = await fetch(`${GARMIN_API}/user/id`, { headers: auth });
    const garminUserId = idRes.ok ? String((await idRes.json()).userId ?? '') : '';
    // Permissions accordées par l'utilisateur (ex. ACTIVITY_EXPORT) : lecture au mieux
    let scopes: string[] = [];
    try {
      const p = await (await fetch(`${GARMIN_API}/user/permissions`, { headers: auth })).json();
      scopes = Array.isArray(p) ? p : Array.isArray(p?.permissions) ? p.permissions : [];
    } catch { /* non bloquant */ }

    const { error } = await db.from('wearable_connections').upsert({
      user_id: row.user_id,
      provider: 'garmin',
      provider_user_id: garminUserId,
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: garminExpiry(t.expires_in ?? 86400),
      scopes,
      status: 'active',
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,provider' });
    if (error) {
      console.warn('Enregistrement Garmin impossible', error.message);
      return redirect('failed');
    }
    return redirect('connected');
  } catch (e) {
    console.warn('Connexion Garmin en échec', e);
    return redirect('failed');
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      return url.searchParams.get('provider') === 'garmin' ? await callback(url) : json({ error: 'Marque non prise en charge' }, 400);
    }
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      if (body.provider !== 'garmin') return json({ error: 'Marque non prise en charge' }, 400);
      if (body.action === 'start') return await start(req);
      if (body.action === 'disconnect') return await disconnect(req);
      return json({ error: 'Action inconnue' }, 400);
    }
    return json({ error: 'Méthode non autorisée' }, 405);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
