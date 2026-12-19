// Échange le code OAuth Strava contre des jetons, stockés côté serveur uniquement.
// Deploy: supabase functions deploy strava-oauth
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, getUser, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    // L'utilisateur vient du jeton de session, jamais du corps de la requête
    const user = await getUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const { code } = await req.json();
    if (!code) return json({ error: 'code manquant' }, 400);

    const clientId = Deno.env.get('STRAVA_CLIENT_ID');
    const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET');
    if (!clientId || !clientSecret) return json({ error: 'Secrets STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET manquants' }, 500);

    const tokenRes = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, grant_type: 'authorization_code' })
    });
    const t = await tokenRes.json();
    if (!tokenRes.ok) return json({ error: t?.message ?? 'Échange Strava refusé' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { error } = await admin.from('wearable_connections').upsert({
      user_id: user.id,
      provider: 'strava',
      provider_user_id: String(t.athlete?.id ?? ''),
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(),
      status: 'active',
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,provider' });
    if (error) return json({ error: error.message }, 500);

    return json({ connected: true, athlete: t.athlete?.firstname ?? null });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
