// Webhook Strava : Strava prévient dès qu'une activité est créée ; on récupère sa trace en arrière-plan
// pour que la synchro à l'ouverture de l'appli soit immédiate et économise le quota Strava.
// Gère aussi la révocation de l'accès depuis Strava (suppression des jetons).
// Deploy: supabase functions deploy strava-webhook --no-verify-jwt   (Strava n'envoie pas de jeton Supabase)
// Secrets: STRAVA_VERIFY_TOKEN (chaîne aléatoire choisie à l'abonnement), STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { json } from '../_shared/http.ts';
import { parseStravaEvent, STREAM_KEYS } from '../_shared/strava.ts';
import { getStravaAccessToken } from '../_shared/stravaToken.ts';

const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function handleEvent(body: unknown) {
  const ev = parseStravaEvent(body);
  if (!ev) return;
  const db = admin();
  const { data: conn } = await db.from('wearable_connections').select('*')
    .eq('provider', 'strava').eq('provider_user_id', ev.athleteId).maybeSingle();
  if (!conn) return;

  // Les POST ne sont pas signés par Strava : chaque événement est vérifié auprès de Strava avant d'agir
  if (ev.kind === 'deauthorize') {
    const r = await fetch('https://www.strava.com/api/v3/athlete', { headers: { Authorization: `Bearer ${conn.access_token}` } });
    if (r.status === 401) {
      await db.from('wearable_connections').delete().eq('id', conn.id);
      await db.from('strava_inbox').delete().eq('user_id', conn.user_id);
    }
    return;
  }

  const token = await getStravaAccessToken(db, conn);
  const get = (path: string) => fetch(`https://www.strava.com/api/v3${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const actRes = await get(`/activities/${ev.activityId}`);
  if (!actRes.ok) return;
  const act = await actRes.json();
  if (String(act.athlete?.id) !== ev.athleteId || !act.start_latlng?.length) return; // pas à lui, ou sans GPS
  const sRes = await get(`/activities/${ev.activityId}/streams?keys=${STREAM_KEYS}&key_by_type=true`);
  if (!sRes.ok) return; // la synchro à l'ouverture réessaiera
  await db.from('strava_inbox').upsert({
    user_id: conn.user_id,
    strava_id: ev.activityId,
    start_date: act.start_date,
    payload: await sRes.json()
  }, { onConflict: 'user_id,strava_id' });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // Validation de l'abonnement (une seule fois, lors de la création)
  if (req.method === 'GET') {
    const expected = Deno.env.get('STRAVA_VERIFY_TOKEN');
    if (!expected || url.searchParams.get('hub.verify_token') !== expected) return json({ error: 'forbidden' }, 403);
    return json({ 'hub.challenge': url.searchParams.get('hub.challenge') });
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  let body: unknown;
  try { body = await req.json(); } catch { return json({ ok: true }); }
  // Strava attend une réponse 200 en moins de 2 s : le travail continue après la réponse quand c'est possible
  const work = handleEvent(body).catch((e) => console.error('strava-webhook', e));
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else await work;
  return json({ ok: true });
});
