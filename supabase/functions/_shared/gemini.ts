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

/** Modèle choisi (secret GEMINI_MODEL, facultatif) puis les suivants ; Google retire ses modèles sans prévenir. */
export const geminiModels = (preferred?: string | null) =>
  [preferred, 'gemini-3.5-flash', 'gemini-2.5-flash'].filter((m, i, all): m is string => !!m && all.indexOf(m) === i);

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
  for (const model of geminiModels(preferredModel)) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      // Clé en en-tête plutôt que dans l'URL (les URL finissent dans les journaux)
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ ...(call.system ? { systemInstruction: { parts: [{ text: call.system }] } } : {}), contents, generationConfig })
    });
    data = await res.json().catch(() => ({}));
    // Modèle retiré (404), surchargé (5xx) ou quota du modèle épuisé (429, quota par modèle en gratuit) : on essaie le suivant
    if (res.status !== 404 && res.status !== 429 && res.status < 500) break;
  }
  if (!res!.ok) return { status: res!.status, error: geminiErrorMessage(res!.status, data?.error?.message) };
  return { text: (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('').trim() };
}
