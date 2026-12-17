// Connexion à ALTYO avec un compte Strava (Supabase ne propose pas Strava parmi ses fournisseurs de connexion).
// Le code Strava prouve l'identité de l'athlète ; on retrouve (ou crée) le compte ALTYO correspondant et on renvoie
// un jeton de connexion à usage unique que l'appli échange contre une session (verifyOtp).
// Strava est connecté au passage : la synchro des activités marche tout de suite.
// Deploy: supabase functions deploy strava-login   (secrets : STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { code } = await req.json().catch(() => ({}));
    if (!code || typeof code !== 'string') return json({ error: 'code manquant' }, 400);

    const clientId = Deno.env.get('STRAVA_CLIENT_ID');
    const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET');
    if (!clientId || !clientSecret) return json({ error: 'Secrets STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET manquants' }, 500);

    const tokenRes = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, grant_type: 'authorization_code' })
    });
    const t = await tokenRes.json();
    if (!tokenRes.ok || !t.athlete?.id) return json({ error: t?.message ?? 'Connexion Strava refusée' }, 400);
    const athleteId = String(t.athlete.id);
    const fullName = [t.athlete.firstname, t.athlete.lastname].filter(Boolean).join(' ') || 'Athlète Strava';

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Compte ALTYO déjà relié à ce Strava (connexion faite depuis Montres & Apps) : on s'y connecte
    const { data: links, error: linkErr } = await admin.from('wearable_connections').select('user_id')
      .eq('provider', 'strava').eq('provider_user_id', athleteId).order('updated_at', { ascending: false }).limit(1);
    if (linkErr) return json({ error: linkErr.message }, 500);
    let email: string;
    if (links?.length) {
      const { data, error } = await admin.auth.admin.getUserById(links[0].user_id);
      if (error || !data.user?.email) return json({ error: 'Compte ALTYO relié à ce Strava introuvable' }, 500);
      email = data.user.email;
    } else {
      // Strava ne fournit pas d'e-mail : adresse technique, jamais utilisée pour écrire (domaine réservé .invalid)
      email = `strava-${athleteId}@strava.altyo.invalid`;
    }

    // Crée le compte s'il n'existe pas ; n'envoie aucun e-mail (lien généré côté serveur)
    const { data: link, error: genErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { data: { full_name: fullName } }
    });
    if (genErr || !link?.user || !link.properties?.hashed_token) return json({ error: genErr?.message ?? 'Connexion impossible' }, 500);

    const { error: upErr } = await admin.from('wearable_connections').upsert({
      user_id: link.user.id,
      provider: 'strava',
      provider_user_id: athleteId,
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(),
      status: 'active',
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,provider' });
    if (upErr) return json({ error: upErr.message }, 500);

    return json({ token_hash: link.properties.hashed_token });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
