// Réception des séances Garmin (Activity API, notifications PUSH « activityDetails »).
// Garmin envoie des POST JSON non signés : la requête doit venir des adresses publiées par Garmin (spécification),
// et la séance n'est rangée que pour un utilisateur déjà connecté (userId = identifiant Garmin enregistré à la connexion).
// Garmin exige une réponse 200 avant tout traitement (délai de 30 s, nouvel essai toutes les heures pendant 7 jours) :
// on répond tout de suite, le rangement continue après la réponse.
// Deploy: supabase functions deploy garmin-webhook --no-verify-jwt   (Garmin n'envoie pas de jeton Supabase)
// Config : adresse à déclarer sur https://apis.garmin.com/tools/endpoints pour « Activity Details », activée.
// Secret facultatif : GARMIN_SKIP_IP_CHECK=1 (dépannage seulement : désactive le contrôle d'adresse).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { json } from '../_shared/http.ts';
import { detailsToInboxRow, parseGarminPush, requestFromGarmin } from '../_shared/garminPush.ts';

const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function store(body: unknown) {
  const items = parseGarminPush(body);
  if (!items.length) return;
  const db = admin();
  for (const { userId, detail } of items) {
    const row = detailsToInboxRow(detail);
    if (!row) continue; // sans GPS, manuelle ou séance parente
    const { data: conn } = await db.from('wearable_connections').select('user_id')
      .eq('provider', 'garmin').eq('provider_user_id', userId).maybeSingle();
    if (!conn) continue; // utilisateur inconnu : ignoré
    const { error } = await db.from('garmin_inbox').upsert({
      user_id: conn.user_id,
      summary_id: row.summaryId,
      start_date: row.startDate,
      payload: row.payload
    }, { onConflict: 'user_id,summary_id' });
    if (error) console.error('garmin-webhook : rangement impossible', error.message);
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  // Refus (403) : Garmin réessaie toutes les heures pendant 7 jours, rien n'est perdu si ce contrôle est trop strict
  if (Deno.env.get('GARMIN_SKIP_IP_CHECK') !== '1' && !requestFromGarmin(req.headers.get('x-forwarded-for'))) {
    console.warn('garmin-webhook : adresse non Garmin', req.headers.get('x-forwarded-for'));
    return json({ error: 'forbidden' }, 403);
  }
  let body: unknown;
  try { body = await req.json(); } catch { return json({ ok: true }); }
  const work = store(body).catch((e) => console.error('garmin-webhook', e));
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else await work;
  return json({ ok: true });
});
