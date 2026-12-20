// Mots et seuils qui traduisent CTL / ATL / TSB / ACWR en langage courant. Une valeur absente n'a pas de verdict (jamais inventé).
export type Tone = 'info' | 'ok' | 'warn' | 'bad';
export interface Verdict { label: string; tone: Tone; advice: string }

/** Fraîcheur (TSB = CTL − ATL). */
export function tsbVerdict(tsb: number | null): Verdict | null {
  if (tsb == null) return null;
  if (tsb > 10) return { label: 'Très frais', tone: 'info', advice: 'Vous êtes reposé : bon moment pour une séance dure ou une course.' };
  if (tsb >= -10) return { label: 'Équilibré', tone: 'ok', advice: 'Ni trop fatigué ni trop reposé : vous pouvez suivre le plan.' };
  if (tsb >= -30) return { label: 'Fatigué', tone: 'warn', advice: 'Fatigue normale en période de charge. Évitez d’enchaîner deux séances dures.' };
  return { label: 'Très fatigué', tone: 'bad', advice: 'Fatigue élevée : privilégiez une séance facile ou du repos.' };
}

/** Montée de charge (ACWR) : mêmes seuils que l'état de forme du moteur (1,3 et 1,5). */
export function acwrVerdict(acwr: number | null): { label: string; tone: Tone } | null {
  if (acwr == null) return null;
  if (acwr < 0.8) return { label: 'Sous-charge', tone: 'info' };
  if (acwr <= 1.3) return { label: 'Zone idéale', tone: 'ok' };
  if (acwr <= 1.5) return { label: 'Prudence', tone: 'warn' };
  return { label: 'Risque de surcharge', tone: 'bad' };
}

export const TONE_TEXT: Record<Tone, string> = { info: 'text-sky-400', ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };

export const GLOSSARY = {
  ctl: ['Forme de fond (CTL)', 'Ce que votre corps a absorbé en moyenne sur environ 6 semaines. Il monte lentement quand vous vous entraînez régulièrement et redescend lentement si vous arrêtez. Plus il est haut, plus votre base est solide.'],
  atl: ['Fatigue récente (ATL)', 'La même moyenne, mais sur environ 7 jours : elle réagit vite. Une grosse semaine la fait monter, quelques jours de repos la font retomber.'],
  tsb: ['Fraîcheur (TSB)', 'Forme moins fatigue (CTL − ATL). Positif : vous êtes reposé. Négatif : vous êtes fatigué par la charge récente. Entre −10 et +10, c’est l’équilibre habituel.'],
  restingHr: ['FC de repos', 'Votre fréquence cardiaque au réveil, couché et au calme (la plupart des montres l’affichent chaque matin). Seule l’évolution compte : plusieurs battements au-dessus de votre valeur habituelle signalent souvent une fatigue, un manque de sommeil ou un début de maladie.'],
  hrv: ['HRV (variabilité de la fréquence cardiaque)', 'Le cœur ne bat pas comme un métronome : l’écart entre deux battements varie de quelques millisecondes. Cette variation (RMSSD, en ms) reflète la capacité de récupération du système nerveux. Mesurée la nuit ou au réveil par la montre, elle baisse quand l’organisme est fatigué, stressé ou malade. Chaque personne a sa propre valeur : ALTYO la compare uniquement à votre référence des 4 dernières semaines, jamais à celle des autres.'],
  acwr: ['Montée de charge (ACWR)', 'Votre charge des 7 derniers jours divisée par votre charge habituelle des 28 derniers jours. Autour de 1, vous faites comme d’habitude. Au-delà de 1,3 vous montez vite, c’est là que les blessures arrivent le plus. Demande 28 jours d’historique avec fréquence cardiaque.']
} as const;
