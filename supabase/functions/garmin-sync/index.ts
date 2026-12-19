// Renvoie à l'appli les séances Garmin reçues par garmin-webhook (boîte de réception), par lots de 10.
// Deux temps pour ne rien perdre : l'appli confirme (« ack ») les séances qu'elle a bien enregistrées au tour suivant ;
// ce qui n'est pas confirmé (arrêt de l'appli, réseau) est renvoyé à la synchro suivante.
// Deploy: supabase functions deploy garmin-sync
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, getUser, json } from '../_shared/http.ts';

const MAX_PER_CALL = 10;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: conn } = await admin.from('wearable_connections').select('id')
      .eq('user_id', user.id).eq('provider', 'garmin').maybeSingle();
    if (!conn) return json({ error: 'Compte Garmin non connecté' }, 400);

    // Confirmation des séances déjà enregistrées par l'appli (uniquement celles de cet utilisateur)
    const { ack } = await req.json().catch(() => ({ ack: [] }));
    if (Array.isArray(ack) && ack.length) {
      const { error } = await admin.from('garmin_inbox').delete()
        .eq('user_id', user.id).in('summary_id', ack.filter((x: unknown) => typeof x === 'string').slice(0, 100));
      if (error) return json({ error: error.message }, 500);
    }

    const { data: rows, error } = await admin.from('garmin_inbox').select('summary_id, payload')
      .eq('user_id', user.id).order('start_date', { ascending: true }).limit(MAX_PER_CALL + 1);
    if (error) return json({ error: error.message }, 500);
    const batch = (rows ?? []).slice(0, MAX_PER_CALL);
    return json({
      activities: batch.map((r: any) => r.payload),
      ids: batch.map((r: any) => r.summary_id),
      more: (rows ?? []).length > MAX_PER_CALL
    });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
