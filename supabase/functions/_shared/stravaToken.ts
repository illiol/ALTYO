// Jeton d'accès Strava valable 6 h : rafraîchi avec 5 min de marge et réenregistré.
// Utilisé par strava-sync et strava-webhook (clé service_role, jamais dans l'appli).
export async function getStravaAccessToken(admin: any, conn: any): Promise<string> {
  if (conn.expires_at && Date.parse(conn.expires_at) >= Date.now() + 5 * 60_000) return conn.access_token;
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: Deno.env.get('STRAVA_CLIENT_ID'),
      client_secret: Deno.env.get('STRAVA_CLIENT_SECRET'),
      grant_type: 'refresh_token',
      refresh_token: conn.refresh_token
    })
  });
  const t = await r.json();
  if (!r.ok) throw new Error('STRAVA_TOKEN_EXPIRED');
  const { error } = await admin.from('wearable_connections').update({
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000).toISOString(),
    updated_at: new Date().toISOString()
  }).eq('id', conn.id);
  if (error) throw new Error(error.message);
  return t.access_token;
}
