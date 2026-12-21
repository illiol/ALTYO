// Appel à Gemini commun aux fonctions gemini-chat, gemini-analyze et gemini-coach :
// un seul endroit pour la liste des modèles, l'appel et les messages d'erreur.

export interface GeminiCall {
  prompt?: string; // un seul message (analyse, conseil)
  system?: string; // consigne système (conversation)
  turns?: { role: string; text: string }[]; // historique de conversation
  json?: boolean; // réponse attendue en JSON
  temperature?: number;
}

export type GeminiResult = { text: string } | { status: number; error: string };

/**
 * Modèle choisi (secret GEMINI_MODEL, facultatif) puis les suivants ; Google retire ses modèles sans prévenir.
 * « gemini-flash-latest » est l'alias que Google fait pointer vers son modèle flash le plus récent.
 */
export const geminiModels = (preferred?: string | null) =>
  [preferred, 'gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash'].filter((m, i, all): m is string => !!m && all.indexOf(m) === i);

/**
 * Dernier recours quand tous les noms connus sont retirés : dans la liste des modèles de la clé, le « gemini-X-flash »
 * stable le plus récent qui sait générer du texte (pas d'aperçu, d'expérimental, d'image, de voix ni de « lite »).
 */
export function pickFlashModel(models: { name?: string; supportedGenerationMethods?: string[] }[]): string | null {
  const ok = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, ''))
    .filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n));
  const v = (n: string) => Number(n.match(/^gemini-(\d+(?:\.\d+)?)/)![1]);
  return ok.sort((a, b) => v(b) - v(a))[0] ?? null;
}

/** Message en français, actionnable, à partir de la réponse d'erreur de l'API Gemini. */
export function geminiErrorMessage(status: number, apiMessage = ''): string {
  if (status === 429) return 'Quota Gemini atteint (limite par minute ou par jour de l’offre gratuite). Réessayez dans quelques minutes.';
  if (status === 400 && /api key/i.test(apiMessage)) return 'Clé Gemini invalide : vérifiez le secret GEMINI_API_KEY dans Supabase.';
  if (status === 401 || status === 403) return 'Clé Gemini refusée : l’API « Generative Language » n’est pas activée pour cette clé, ou la clé est restreinte.';
  if (status === 404) return 'Aucun modèle Gemini disponible : vérifiez le secret GEMINI_MODEL dans Supabase, ou supprimez-le.';
  if (status >= 500) return `Gemini est momentanément indisponible (${status}${apiMessage ? ` : ${apiMessage}` : ''}). Réessayez plus tard.`;
  return `Erreur Gemini (${status})${apiMessage ? ` : ${apiMessage}` : ''}`;
}

export async function callGemini(apiKey: string, call: GeminiCall, preferredModel?: string | null): Promise<GeminiResult> {
  const contents = call.turns
    ? call.turns.map((t) => ({ role: t.role === 'coach' ? 'model' : 'user', parts: [{ text: t.text }] }))
    : [{ parts: [{ text: call.prompt ?? '' }] }];
  const generationConfig: Record<string, unknown> = {};
  if (call.json) generationConfig.responseMimeType = 'application/json';
  if (call.temperature != null) generationConfig.temperature = call.temperature;
  let res: Response | undefined, data: any;
  const tried = geminiModels(preferredModel);
  for (let i = 0; i < tried.length; i++) {
    const model = tried[i];
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      // Clé en en-tête plutôt que dans l'URL (les URL finissent dans les journaux)
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ ...(call.system ? { systemInstruction: { parts: [{ text: call.system }] } } : {}), contents, generationConfig })
    });
    data = await res.json().catch(() => ({}));
    // Modèle retiré (404), surchargé (5xx) ou quota du modèle épuisé (429, quota par modèle en gratuit) : on essaie le suivant
    if (res.status !== 404 && res.status !== 429 && res.status < 500) break;
    // Tous les noms connus sont retirés : on demande à Google la liste des modèles de cette clé (une fois)
    if (i === tried.length - 1 && res.status === 404) {
      const list = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': apiKey } })
        .then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      const found = pickFlashModel(list?.models ?? []);
      if (found && !tried.includes(found)) tried.push(found);
    }
  }
  if (!res!.ok) return { status: res!.status, error: geminiErrorMessage(res!.status, data?.error?.message) };
  return { text: (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('').trim() };
}
