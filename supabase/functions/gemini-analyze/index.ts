// Analyse structurée d'une séance (rapport du coach). Les faits sont calculés par l'appli ; l'IA ne fait que les expliquer.
// Deploy: supabase functions deploy gemini-analyze   (secret requis : GEMINI_API_KEY, déjà utilisé par gemini-coach)
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import { parseAnalysis, unsupportedNumbers } from '../_shared/analysis.ts';

const clip = (v: unknown, max = 200) => String(v ?? '').slice(0, max);

const buildPrompt = (facts: unknown, style: string, correction?: string) => `Tu es le coach sportif de l'application ALTYO (style : ${style || 'bienveillant'}).
Tu rédiges le rapport d'analyse d'UNE séance, en français, à partir des seuls FAITS ci-dessous (JSON calculé par l'appli).

Règles impératives :
- N'utilise que les données des FAITS. Un champ absent est « indisponible » : ne le devine pas et ne l'invente pas (ni météo, ni terrain, ni ressenti).
- Cite des chiffres uniquement s'ils figurent dans les FAITS ; ne calcule aucun nouveau chiffre.
- Dans « pointsForts » et « axes », commence chaque phrase par le fait mesuré ; une interprétation éventuelle vient après et commence par « Interprétation : ».
- Pas de diagnostic médical. En cas de douleur ou de symptôme, recommande de consulter un professionnel de santé.
- Les recommandations sont des suggestions : tu ne modifies jamais le plan, l'utilisateur décide.
- « comparaison » : une phrase sur la sortie précédente comparable et/ou sur le plan prévu si les FAITS les contiennent, sinon null.
- Sois concis : « resume » 2 phrases maximum ; 0 à 3 éléments par liste.

Réponds UNIQUEMENT par un objet JSON de la forme :
{"resume": string, "pointsForts": string[], "axes": string[], "recommandations": string[], "comparaison": string | null}

FAITS :
${JSON.stringify(facts)}${correction ? `\n\nTa réponse précédente a été refusée : ${correction}\nCorrige-la en respectant les règles.` : ''}`;

async function callGemini(apiKey: string, prompt: string) {
  // Google retire ses modèles : on essaie le modèle choisi (secret GEMINI_MODEL, facultatif) puis les suivants tant que la réponse est « introuvable »
  const models = [Deno.env.get('GEMINI_MODEL'), 'gemini-3.5-flash', 'gemini-2.5-flash'].filter((m, i, all): m is string => !!m && all.indexOf(m) === i);
  let res: Response | undefined, data: any;
  for (const model of models) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } })
    });
    data = await res.json();
    if (res.status !== 404) break;
  }
  if (!res!.ok) return { status: res!.status, error: data?.error?.message || 'Erreur API Gemini' };
  const text = (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  return { text };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'Secret GEMINI_API_KEY non configuré dans Supabase' }, 500);
    if (!(await getUser(req))) return json({ error: 'Connectez-vous avec un compte en ligne pour obtenir l’analyse du coach' }, 401);

    const { facts, coachStyle } = await req.json();
    if (!facts || typeof facts !== 'object' || JSON.stringify(facts).length > 6000) return json({ error: 'Faits de séance absents ou trop volumineux' }, 400);
    const style = clip(coachStyle, 30);

    // Jusqu'à 2 essais : structure invalide ou chiffre absent des faits → on redemande une fois avec le motif
    let correction: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await callGemini(apiKey, buildPrompt(facts, style, correction));
      if ('error' in out) return json({ error: out.error }, out.status);
      const parsed = parseAnalysis(out.text);
      if (!parsed) { correction = 'format JSON invalide ou champs manquants.'; continue; }
      const bad = unsupportedNumbers(parsed, facts);
      if (bad.length) { correction = `ces chiffres ne figurent pas dans les FAITS : ${bad.join(', ')}.`; continue; }
      return json({ analysis: parsed });
    }
    return json({ error: 'L’analyse n’a pas passé le contrôle de qualité (chiffres ou format). Réessayez plus tard.' }, 422);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
