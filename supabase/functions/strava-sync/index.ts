// Renvoie les nouvelles activités Strava (avec trace GPS) à l'appli, qui les ajoute
// au journal ALTYO puis les synchronise dans altyo_activities comme un import GPX.
// Deploy: supabase functions deploy strava-sync
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import { processStravaBatch, STREAM_KEYS, withInbox, type StravaStreams } from '../_shared/strava.ts';
import { getStravaAccessToken } from '../_shared/stravaToken.ts';

// shortcut: 10 activités par appel pour rester sous la limite Strava (100 requêtes / 15 min) ; l'appli relance tant que « more » est vrai
const MAX_PER_CALL = 10;
const FIRST_SYNC_DAYS = 90;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: conn, error: connErr } = await admin.from('wearable_connections').select('*')
      .eq('user_id', user.id).eq('provider', 'strava').maybeSingle();
    if (connErr) return json({ error: connErr.message }, 500);
    if (!conn) return json({ error: 'Compte Strava non connecté' }, 400);

    let accessToken: string;
    try {
      accessToken = await getStravaAccessToken(admin, conn);
    } catch (e) {
      if (String(e).includes('STRAVA_TOKEN_EXPIRED')) return json({ error: 'Accès Strava expiré : reconnectez Strava' }, 401);
      throw e;
    }

    const strava = (path: string) =>
      fetch(`https://www.strava.com/api/v3${path}`, { headers: { Authorization: `Bearer ${accessToken}` } });

    // Avec « after », Strava renvoie les activités de la plus ancienne à la plus récente
    const afterSec = conn.last_sync_at
      ? Math.floor(Date.parse(conn.last_sync_at) / 1000)
      : Math.floor(Date.now() / 1000) - FIRST_SYNC_DAYS * 86400;
    const listRes = await strava(`/athlete/activities?after=${afterSec}&per_page=30`);
    if (listRes.status === 429) return json({ error: 'Limite Strava atteinte, réessayez dans 15 minutes' }, 429);
    if (!listRes.ok) return json({ error: `Strava a répondu ${listRes.status}` }, 502);
    const list: any[] = await listRes.json();

    // Flux déjà récupérés en arrière-plan par strava-webhook : pas de nouvel appel Strava pour ceux-là
    const { data: inboxRows, error: inboxErr } = await admin.from('strava_inbox')
      .select('strava_id, payload').eq('user_id', user.id);
    if (inboxErr) return json({ error: inboxErr.message }, 500);
    const inbox = new Map<number, StravaStreams>((inboxRows ?? []).map((r: any) => [Number(r.strava_id), r.payload]));

    const { activities, lastProcessed, processed, rateLimited, unavailable } = await processStravaBatch(
      list,
      withInbox(inbox, async (id) => {
        const r = await strava(`/activities/${id}/streams?keys=${STREAM_KEYS}&key_by_type=true`);
        return { status: r.status, json: () => r.json() };
      }),
      MAX_PER_CALL
    );

    if (lastProcessed) {
      const { error } = await admin.from('wearable_connections')
        .update({ last_sync_at: lastProcessed }).eq('id', conn.id);
      if (error) return json({ error: error.message }, 500);
      // Le curseur a dépassé ces activités : leurs flux en attente ne servent plus
      await admin.from('strava_inbox').delete().eq('user_id', user.id).lte('start_date', lastProcessed);
    }

    return json({ activities, processed, rateLimited, unavailable, more: processed < list.length || list.length === 30 });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
