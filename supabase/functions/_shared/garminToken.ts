// Jeton d'accès Garmin (24 h) : rafraîchi avec la marge de 600 s et réenregistré.
// Garmin renvoie un NOUVEAU refresh_token à chaque rafraîchissement : on le garde.
import { GARMIN_TOKEN_URL, garminExpiry } from './garmin.ts';

export async function getGarminAccessToken(admin: any, conn: any): Promise<string> {
  if (conn.expires_at && Date.parse(conn.expires_at) > Date.now()) return conn.access_token;
  const r = await fetch(GARMIN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: Deno.env.get('GARMIN_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('GARMIN_CLIENT_SECRET') ?? '',
      refresh_token: conn.refresh_token
    })
  });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.access_token) throw new Error('GARMIN_TOKEN_EXPIRED');
  const { error } = await admin.from('wearable_connections').update({
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? conn.refresh_token,
    expires_at: garminExpiry(t.expires_in ?? 86400),
    updated_at: new Date().toISOString()
  }).eq('id', conn.id);
  if (error) throw new Error(error.message);
  return t.access_token;
}
