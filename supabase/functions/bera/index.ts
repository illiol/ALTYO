// Bulletin avalanche (BRA) de Météo-France pour le massif de la position envoyée par l'appli (arrondie à 0,1°).
// Deploy: supabase functions deploy bera   (secret requis : METEOFRANCE_API_KEY, clé « API Key » du portail Météo-France)
import { BRA_API, findMassif, parseBera } from '../_shared/bera.ts';
import { corsHeaders, json } from '../_shared/http.ts';

// Contours des massifs : changent au plus une fois par saison, gardés 24 h par instance
let massifs: { at: number; geo: unknown } | null = null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const key = Deno.env.get('METEOFRANCE_API_KEY');
  if (!key) return json({ error: 'Bulletin avalanche non configuré sur le serveur (clé Météo-France absente).' }, 503);
  const { lat, lon } = await req.json().catch(() => ({}));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return json({ error: 'Position manquante.' }, 400);
  const headers = { apikey: key, accept: '*/*' };

  if (!massifs || Date.now() - massifs.at > 86_400_000) {
    const r = await fetch(`${BRA_API}/liste-massifs`, { headers });
    if (!r.ok) return json({ error: `Météo-France a répondu ${r.status} (liste des massifs).` }, 502);
    massifs = { at: Date.now(), geo: await r.json() };
  }
  const massif = findMassif(massifs.geo, Math.round(lat * 10) / 10, Math.round(lon * 10) / 10);
  if (!massif) return json({ massif: null });

  const r = await fetch(`${BRA_API}/massif/BRA?id-massif=${massif.id}&format=xml`, { headers });
  if (r.status === 404) return json({ massif, offSeason: true }); // bulletin saisonnier : rien hors saison
  if (!r.ok) return json({ error: `Météo-France a répondu ${r.status} (bulletin).` }, 502);
  return json({ massif, bulletin: parseBera(await r.text()) });
});
