// Conversation avec le coach : l'appli envoie l'historique récent + le contexte chiffré ; l'IA répond sans rien modifier au plan.
// Deploy: supabase functions deploy gemini-chat   (secret requis : GEMINI_API_KEY, déjà utilisé par gemini-coach)
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import { unsupportedInText } from '../_shared/analysis.ts';

const clip = (v: unknown, max: number) => String(v ?? '').slice(0, max);

const system = (context: unknown, style: string) => `Tu es le coach sportif de l'application ALTYO (style : ${style || 'bienveillant'}). Tu discutes en français avec le sportif.

Règles impératives :
- Appuie-toi uniquement sur le CONTEXTE ci-dessous (JSON calculé par l'appli) et sur ce que le sportif écrit. Une donnée absente est « indisponible » : ne la devine pas et n'invente rien (ni météo, ni terrain, ni ressenti).
- Cite des chiffres uniquement s'ils figurent dans le CONTEXTE ou dans les messages du sportif ; ne calcule aucun nouveau chiffre.
- Distingue ce qui est mesuré (« Les données montrent… ») de ton interprétation (« Mon interprétation : … »).
- Pas de diagnostic médical. Si le sportif décrit une douleur, une blessure ou un symptôme inquiétant, recommande de consulter un professionnel de santé avant de reprendre.
- Tu ne modifies jamais le plan : tu peux proposer une adaptation (réduire, décaler, remplacer), jamais l'augmenter de plus de 10 %. Précise que le plan ne change que si le sportif valide une recommandation dans l'appli.
- Réponse courte : 6 lignes maximum, concrète. Respecte la mémoire du sportif (« memoire ») sans la contredire.

CONTEXTE :
${JSON.stringify(context)}`;

async function callGemini(apiKey: string, systemText: string, turns: { role: string; text: string }[]) {
  // Google retire ses modèles : on essaie le modèle choisi (secret GEMINI_MODEL, facultatif) puis les suivants tant que la réponse est « introuvable »
  const models = [Deno.env.get('GEMINI_MODEL'), 'gemini-3.5-flash', 'gemini-2.5-flash'].filter((m, i, all): m is string => !!m && all.indexOf(m) === i);
  let res: Response | undefined, data: any;
  for (const model of models) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents: turns.map((t) => ({ role: t.role === 'coach' ? 'model' : 'user', parts: [{ text: t.text }] })),
        generationConfig: { temperature: 0.4 }
      })
    });
    data = await res.json();
    if (res.status !== 404) break;
  }
  if (!res!.ok) return { status: res!.status, error: data?.error?.message || 'Erreur API Gemini' };
  return { text: (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('').trim() };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'Secret GEMINI_API_KEY non configuré dans Supabase' }, 500);
    if (!(await getUser(req))) return json({ error: 'Connectez-vous avec un compte en ligne pour discuter avec le coach' }, 401);

    const { context, messages, coachStyle } = await req.json();
    if (!context || typeof context !== 'object' || JSON.stringify(context).length > 12000) return json({ error: 'Contexte absent ou trop volumineux' }, 400);
    const turns = (Array.isArray(messages) ? messages : []).slice(-12)
      .map((m: any) => ({ role: m?.role === 'coach' ? 'coach' : 'user', text: clip(m?.text, 1000) }))
      .filter((m) => m.text.trim());
    if (!turns.length || turns[turns.length - 1].role !== 'user') return json({ error: 'Message du sportif manquant' }, 400);

    // Un chiffre n'est permis que s'il vient du contexte ou de ce qu'a écrit le sportif
    const known = { context, said: turns.filter((t) => t.role === 'user').map((t) => t.text) };
    const sys = system(context, clip(coachStyle, 30));
    let correction = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await callGemini(apiKey, sys, correction ? [...turns, { role: 'user', text: correction }] : turns);
      if ('error' in out) return json({ error: out.error }, out.status);
      if (!out.text) { correction = 'Ta réponse était vide : réponds au dernier message.'; continue; }
      const bad = unsupportedInText(out.text, known);
      if (bad.length) { correction = `Ta réponse citait des chiffres absents du contexte (${bad.join(', ')}). Reformule sans ces chiffres.`; continue; }
      return json({ reply: out.text });
    }
    return json({ error: 'La réponse n’a pas passé le contrôle de qualité. Reformulez votre question ou réessayez.' }, 422);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
