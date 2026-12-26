// Coach IA Gemini : analyse d'une activité + conseils d'adaptation selon le ressenti du sportif.
// Deploy: supabase functions deploy gemini-coach   (secret requis : GEMINI_API_KEY)
import { callGemini } from '../_shared/gemini.ts';
import { corsHeaders, getUser, json } from '../_shared/http.ts';
import { coachLimit } from '../_shared/coachLimit.ts';

const clip = (v: unknown, max = 300) => String(v ?? '').slice(0, max);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : 0);
/** Ligne « libellé : valeur » seulement si la valeur est connue */
const opt = (label: string, v: unknown, unit = '') => (num(v) ? `\n- ${label} : ${num(v)}${unit}` : '');
const zonesLine = (z: any, unit: string) =>
  z && typeof z === 'object' ? ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'].map((k) => `${k} ${num(z[k])}${unit}`).join(', ') : '';

/**
 * Explication d'une proposition d'adaptation déjà décidée par les règles d'ALTYO (moteur déterministe) :
 * Gemini reformule et explique, il ne décide rien et ne change aucun chiffre.
 */
const proposalPrompt = (p: any, coachStyle: unknown, memoryBlock: string) => `Tu es le coach sportif de l'application ALTYO (style : ${clip(coachStyle, 30) || 'bienveillant'}).
Le moteur de règles d'ALTYO a proposé la modification de plan ci-dessous. Explique-la au sportif en français, en 3 phrases au maximum, en le tutoyant :
pourquoi elle est proposée (en t'appuyant uniquement sur les données citées) et l'effet recherché.
Règles strictes : ne propose aucune autre modification, ne change et n'invente aucun chiffre, ne cite aucune donnée absente ci-dessous,
ne pose aucun diagnostic médical. Si une douleur ou un symptôme est mentionné, conseille de consulter un professionnel de santé.
${memoryBlock}
- Situation : ${clip(p?.situation, 500)}
- Modification proposée : ${clip(p?.label, 200)}
- Justification et données : ${clip(p?.rationale, 800)}
- Conséquences exactes si elle est acceptée : ${clip(p?.consequences, 500)}`;

/** Mot du jour : le conseil vient des règles d'ALTYO ; Gemini le redit avec le ton du coach, sans rien ajouter. */
const dailyPrompt = (text: unknown, coachStyle: unknown, memoryBlock: string) => `Tu es le coach sportif de l'application ALTYO (style : ${clip(coachStyle, 30) || 'bienveillant'}).
Redis au sportif le conseil du jour ci-dessous, en français, en 2 phrases au maximum, en le tutoyant, avec un ton naturel et motivant.
Règles strictes : garde exactement la même consigne, n'ajoute aucun chiffre, aucune séance ni aucun conseil, ne change aucun chiffre cité,
ne pose aucun diagnostic médical.
${memoryBlock}
Conseil du jour : ${clip(text, 600)}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'Secret GEMINI_API_KEY non configuré dans Supabase' }, 500);

    // Sans ce contrôle, n'importe qui possédant la clé anon (lisible dans l'APK) consommerait votre quota
    const user = await getUser(req);
    if (!user) return json({ error: 'Connecte-toi avec un compte en ligne pour utiliser le Coach Gemini' }, 401);
    const refused = await coachLimit(user.id);
    if (refused) return json({ error: refused }, 429);

    const { activity, difficulty, upcomingSessions, coachStyle, athleteMaxHr, week, memory, proposal, daily, ping } = await req.json();
    // « Tester le coach IA » (Paramètres) : vérifie clé, modèle et quota avec un appel minimal
    if (ping) {
      const t0 = Date.now();
      const out = await callGemini(apiKey, { prompt: 'Réponds uniquement par le mot OK.' }, Deno.env.get('GEMINI_MODEL'));
      return 'error' in out ? json({ error: out.error }, out.status) : json({ analysis: out.text, ms: Date.now() - t0 });
    }
    const a = activity ?? {};
    const sessions = Array.isArray(upcomingSessions) ? upcomingSessions.slice(0, 5) : [];
    // Mémoire du coach : éléments que le sportif a choisi de partager (actifs), plafonnés ; absente avec une ancienne version de l'appli
    const memoryLines = (Array.isArray(memory) ? memory.slice(0, 20) : [])
      .map((m: any) => `- ${clip(m?.kind, 30)} : ${clip(m?.text, 200)}`)
      .join('\n');
    const memoryBlock = memoryLines
      ? `\nMémoire du sportif (informations qu'il a choisi de partager ; à respecter, sans les contredire) :\n${memoryLines}\n`
      : '';

    const prompt = daily ? dailyPrompt(daily, coachStyle, memoryBlock) : proposal ? proposalPrompt(proposal, coachStyle, memoryBlock) : `Tu es le coach sportif de l'application ALTYO (style : ${clip(coachStyle, 30) || 'bienveillant'}).
Réponds en français, en tutoyant le sportif, en 5 puces maximum, concrètement et avec prudence.
${memoryBlock}
Dernière activité :
- Titre : ${clip(a.title)} — Sport : ${clip(a.sport, 40)}
- Distance : ${Number(a.distanceKm) || 0} km — Durée : ${Math.round((Number(a.durationSec) || 0) / 60)} min
- Dénivelé : +${Number(a.elevationGainM) || 0} m / -${Number(a.elevationLossM) || 0} m — Altitude ${Number(a.minEleM) || 0} à ${Number(a.maxEleM) || 0} m
- FC moyenne : ${a.avgHr ? Number(a.avgHr) + ' bpm' : 'inconnue'} — Charge : ${Number(a.trainingLoad) || 0}${opt('FC max de la séance', a.maxHr, ' bpm')}${opt('Cadence moyenne', a.avgCadence)}${opt('Puissance moyenne', a.avgPower, ' W')}${opt('Calories', a.calories, ' kcal')}${opt("Effet d'entraînement aérobie (montre, 0-5)", a.trainingEffect)}${opt("Effet d'entraînement anaérobie (montre, 0-5)", a.anaerobicTrainingEffect)}${a.hrZonesMin ? `\n- Temps par zone de FC : ${zonesLine(a.hrZonesMin, ' min')}` : ''}
${opt('FC max du sportif', athleteMaxHr, ' bpm') ? `Zones en % de FC max (Z1 < 60, Z2 60-70, Z3 70-80, Z4 80-90, Z5 ≥ 90).${opt('FC max du sportif', athleteMaxHr, ' bpm')}` : ''}

7 derniers jours :${week ? `
- ${num(week.distanceKm)} km, ${num(week.hours)} h, +${num(week.elevGainM)} m — CTL ${num(week.ctl)}, ATL ${num(week.atl)}, TSB ${num(week.tsb)}, ACWR ${num(week.acwr)}${week.zonePct ? `\n- Répartition des intensités : ${zonesLine(week.zonePct, ' %')}` : ''}` : ' inconnus'}

Prochaines séances prévues :
${sessions.map((s: any) => `- ${clip(s.date, 10)} : ${clip(s.title, 80)} (${Number(s.targetDurationMin) || 0} min, ${clip(s.intensityZone, 3)})`).join('\n') || '- aucune'}

${difficulty ? `Le sportif signale : « ${clip(difficulty, 500)} ».
Propose comment adapter les prochaines séances (réduire, décaler, remplacer). Ne jamais augmenter la charge de plus de 10 %.
En cas de douleur, de blessure ou de symptôme inquiétant, recommande de consulter un professionnel de santé avant de reprendre.` : `Analyse l'effort à partir des données de la montre (zones de FC, effet d'entraînement, dénivelé, charge de la semaine) et donne un conseil concret pour la prochaine séance.`}`;

    const out = await callGemini(apiKey, { prompt }, Deno.env.get('GEMINI_MODEL'));
    if ('error' in out) return json({ error: out.error }, out.status);
    return json({ analysis: out.text || 'Analyse indisponible.' });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
