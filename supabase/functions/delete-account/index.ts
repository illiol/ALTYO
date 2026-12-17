// Droit à l'effacement (RGPD art. 17) : supprime le compte de l'utilisateur connecté.
// Toutes les tables ALTYO suivent par « on delete cascade » sur auth.users.
// Deploy: supabase functions deploy delete-account
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import { getStravaAccessToken } from '../_shared/stravaToken.ts';
import { GARMIN_API } from '../_shared/garmin.ts';
import { getGarminAccessToken } from '../_shared/garminToken.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    // L'utilisateur vient du jeton de session : on ne peut effacer que son propre compte
    const user = await getUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Révocation de l'accès Strava : au mieux, l'effacement ne doit pas en dépendre
    const { data: conn } = await admin.from('wearable_connections').select('*').eq('user_id', user.id).eq('provider', 'strava').maybeSingle();
    if (conn) {
      try {
        const token = await getStravaAccessToken(admin, conn);
        await fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      } catch (e) {
        console.warn('Révocation Strava impossible', e);
      }
    }

    // Garmin exige de supprimer l'inscription quand le compte est effacé ; même règle : au mieux
    const { data: g } = await admin.from('wearable_connections').select('*').eq('user_id', user.id).eq('provider', 'garmin').maybeSingle();
    if (g) {
      try {
        const token = await getGarminAccessToken(admin, g);
        await fetch(`${GARMIN_API}/user/registration`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      } catch (e) {
        console.warn('Suppression de l’inscription Garmin impossible', e);
      }
    }

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) return json({ error: error.message }, 500);
    return json({ deleted: true });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
