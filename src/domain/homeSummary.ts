// Accueil : une phrase d'encouragement qui dépend de la charge d'entraînement, en deux versions à comparer.
//  - « neutre » (version B) : phrases sobres, deux variantes par situation, tournées selon le jour.
//  - « coach » (version C) : même situation, mais le ton suit le style de coaching choisi dans le profil.
// Déterministe, sans IA : la situation vient des seuils du moteur de charge (ACWR 1,3 / 1,5, voir loadEngine.ts) et de l'objectif
// d'heures du profil. Sans historique suffisant, la phrase le dit au lieu d'inventer un état de forme.
// Testé par src/tests/homeSummary.test.ts.
import { pluriel } from '../lib/pluriel';
import type { CoachStyle, SportId } from '../types/altyo';
import type { AdviceKind } from './coachAdvice';
import { formatDuration, formatNumber } from '../lib/format';

export type HomeVersion = 'neutre' | 'coach';
type Alerte = 'sync' | 'douleur' | 'reprise' | 'denivele';
export type HomeSituation = 'peu' | 'surcharge' | 'objectif' | 'prudence' | 'frais' | 'basse' | 'regulier' | Alerte;
// Quand le conseil du jour demande de lever le pied, c'est lui qui décide : la phrase du haut ne peut pas dire l'inverse
const CONSEIL_PRIME: readonly AdviceKind[] = ['sync', 'douleur', 'surcharge', 'reprise', 'denivele', 'prudence'];

export interface HomeFacts {
  historyDays: number;        // jours depuis la première séance chargée
  acwr: number | null;
  tsb: number | null;         // fraîcheur : forme de fond moins fatigue récente
  readiness: 'normal' | 'prudence' | 'recuperation' | 'indisponible';
  weekHours: number;          // depuis lundi
  recentHours: number;        // 7 derniers jours : le lundi matin, une semaine à zéro ne veut pas dire que le rythme a baissé
  targetHours: number;        // objectif hebdomadaire du profil
  advice?: AdviceKind;        // conseil du jour (coachAdvice.ts)
}

export function situationOf(f: HomeFacts): HomeSituation {
  if (f.advice && CONSEIL_PRIME.includes(f.advice)) return f.advice as HomeSituation;
  if (f.historyDays < 14 || (f.acwr == null && f.tsb == null)) return 'peu';
  if (f.readiness === 'recuperation' || (f.acwr != null && f.acwr > 1.5)) return 'surcharge';
  if (f.targetHours > 0 && f.weekHours >= f.targetHours) return 'objectif';
  if (f.readiness === 'prudence' || (f.acwr != null && f.acwr > 1.3)) return 'prudence';
  if (f.tsb != null && f.tsb > 5) return 'frais';
  if (f.recentHours === 0 || (f.acwr != null && f.acwr < 0.8)) return 'basse'; // sans séance en 7 jours, le rythme n'est pas « régulier »
  return 'regulier';
}

type Tone = 'doux' | 'direct' | 'analytique';
export const toneOf = (s: CoachStyle): Tone => (s === 'encourageant' || s === 'bienveillant' ? 'doux' : s === 'analytique' ? 'analytique' : 'direct');

const h1 = (h: number) => formatDuration(h * 3600);

// Mêmes mots pour tous les styles. La douleur n'est pas nommée : cette phrase est la seule partie de l'accueil qui peut partir vers Gemini.
const ALERTE: Record<Alerte, string> = {
  sync: 'Tes chiffres sont incomplets : synchronise ta montre avant de juger ta semaine.',
  douleur: 'Aujourd’hui, pas d’intensité : laisse ton corps récupérer.',
  reprise: 'Tu reprends après une coupure : reste sur du court et du facile cette semaine.',
  denivele: 'Ton dénivelé monte vite : garde des sorties roulantes cette semaine.'
};

const NEUTRE: Record<Exclude<HomeSituation, Alerte>, ((f: HomeFacts) => string)[]> = {
  peu: [
    () => 'Encore quelques sorties et je pourrai te dire où tu en es.',
    () => 'Pas assez d’historique pour juger ta forme : continue, elle apparaîtra d’elle-même.'
  ],
  surcharge: [
    () => 'Grosse période : une séance facile ou du repos aujourd’hui te fera plus progresser qu’une séance de plus.',
    () => 'Ton corps accumule : privilégie la récupération avant de relancer.'
  ],
  objectif: [
    (f) => `Objectif de la semaine atteint : ${h1(f.weekHours)} pour ${h1(f.targetHours)} visées. Bravo.`,
    (f) => `${h1(f.weekHours)} cette semaine, objectif dépassé ou atteint : le reste est du bonus.`
  ],
  prudence: [
    () => 'La charge monte vite : garde des séances faciles pour que le corps suive.',
    () => 'Semaine chargée : écoute les sensations avant d’ajouter de l’intensité.'
  ],
  frais: [
    () => 'Tu es frais : belle journée pour une séance de qualité.',
    () => 'Bon niveau de fraîcheur : le moment d’en profiter.'
  ],
  basse: [
    () => 'Semaine tranquille : le bon moment pour une sortie plaisir ou pour reprendre du volume.',
    () => 'Charge légère en ce moment : tu peux ajouter une séance sans risque particulier.'
  ],
  regulier: [
    () => 'Rythme régulier : c’est comme ça qu’on progresse. Continue.',
    () => 'Charge bien dosée : rien à changer, garde le cap.'
  ]
};

const COACH: Record<Tone, Record<Exclude<HomeSituation, Alerte>, (f: HomeFacts) => string>> = {
  doux: {
    peu: () => 'On fait connaissance : quelques sorties de plus et je te dirai comment tu vas. Pas de pression.',
    surcharge: () => 'Tu as beaucoup donné. Aujourd’hui, offre-toi du repos ou une sortie très tranquille : c’est utile aussi.',
    objectif: (f) => `Bravo, ${h1(f.weekHours)} cette semaine : l’objectif est atteint. Profites-en, tu l’as mérité.`,
    prudence: () => 'Belle semaine, mais ça chauffe un peu. Reste à l’écoute de ton corps et garde du facile.',
    frais: () => 'Tu as de bonnes jambes aujourd’hui. Fais-toi plaisir sur une belle séance.',
    basse: () => 'Semaine calme, c’est bien aussi. Une sortie plaisir ce week-end ?',
    regulier: () => 'Tu es sur un très bon rythme. Je suis content de ta régularité, continue comme ça.'
  },
  direct: {
    peu: () => 'Pas assez de données. Sors, enregistre, et on y verra clair.',
    surcharge: () => 'Trop de charge. Repos ou séance facile aujourd’hui, sans discuter.',
    objectif: (f) => `${h1(f.weekHours)} sur ${h1(f.targetHours)} visées : objectif tenu. N’ajoute rien pour rien.`,
    prudence: () => 'La charge monte trop vite. Séances faciles, on lève le pied sur l’intensité.',
    frais: () => 'Tu es frais : c’est le jour de la séance dure. Va la chercher.',
    basse: () => 'Charge trop basse. Il faut remettre du volume cette semaine.',
    regulier: () => 'Charge correcte. Pas de relâchement : on tient le plan.'
  },
  analytique: {
    peu: (f) => `Historique de ${pluriel(`${f.historyDays} jour(s)`)} : trop court pour calculer l’évolution de ta charge (il en faut au moins 14).`,
    surcharge: (f) => (f.acwr != null && f.acwr > 1.5 ? `Montée de charge à ${formatNumber(f.acwr)} (seuil d’alerte 1,5) : récupération conseillée avant la prochaine séance dure.` : 'Ton ressenti du jour demande de la récupération avant la prochaine séance dure.'),
    objectif: (f) => `Volume de la semaine : ${h1(f.weekHours)} pour un objectif de ${h1(f.targetHours)}, soit ${Math.round((f.weekHours / f.targetHours) * 100)} %.`,
    prudence: (f) => (f.acwr != null && f.acwr > 1.3 ? `Montée de charge à ${formatNumber(f.acwr)} : au-dessus de la zone habituelle (1,3), donc surveille la fatigue.` : 'Ton ressenti du jour appelle à la prudence : surveille la fatigue.'),
    frais: (f) => `Fraîcheur positive${f.tsb != null ? ` (+${Math.round(f.tsb)})` : ''} : la fatigue récente est inférieure à ta forme de fond.`,
    basse: (f) => (f.recentHours === 0 ? 'Aucune séance enregistrée ces 7 derniers jours.' : `Montée de charge à ${formatNumber(f.acwr)} : sous 0,8, la semaine est plus légère que d’habitude.`),
    regulier: (f) => (f.acwr != null ? `Montée de charge à ${formatNumber(f.acwr)} : dans la zone régulière (0,8 à 1,3).` : 'Aucune alerte sur ta charge récente.')
  }
};

/** Jour de l'année : fait tourner les variantes sans hasard (même phrase toute la journée). */
export const dayOfYear = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);

export function homePhrase(f: HomeFacts, version: HomeVersion, style: CoachStyle, day = dayOfYear()): { situation: HomeSituation; text: string } {
  const situation = situationOf(f);
  if (situation === 'sync' || situation === 'douleur' || situation === 'reprise' || situation === 'denivele') return { situation, text: ALERTE[situation] };
  if (version === 'coach') return { situation, text: COACH[toneOf(style)][situation](f) };
  const list = NEUTRE[situation];
  return { situation, text: list[day % list.length](f) };
}

const SANS_MONTEE: readonly SportId[] = ['swimming', 'strength', 'fitness', 'ppg'];
export interface TodaySession { sport?: SportId; title: string; intensityZone: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5'; targetDurationMin: number }

/**
 * Quoi faire de la séance prévue aujourd'hui, dans le même sens que le conseil du jour (coachAdvice.ts).
 * Aucune séance prévue : rien à dire (null), on n'invente pas de séance.
 */
export function sessionAdvice(situation: HomeSituation, s?: TodaySession | null): string | null {
  if (!s) return null;
  const intense = s.intensityZone === 'Z4' || s.intensityZone === 'Z5';
  const plan = `« ${s.title} » (${s.targetDurationMin} min, ${s.intensityZone})`;
  if (situation === 'surcharge' && s.intensityZone !== 'Z1') return `Prévu aujourd’hui : ${plan}. Remplace-la par une sortie très facile en Z1 ou par du repos.`;
  if (situation === 'prudence' && intense) return `Prévu aujourd’hui : ${plan}. Garde-la en zone 2, sans intensité, et arrête-toi si les sensations ne suivent pas.`;
  if (situation === 'douleur') return `Prévu aujourd’hui : ${plan}. Remplace-la par du repos ou une activité douce.`;
  if (situation === 'reprise' && (intense || s.targetDurationMin > 60)) return `Prévu aujourd’hui : ${plan}. Fais-la plus courte et en zone 2.`;
  if (situation === 'denivele' && !SANS_MONTEE.includes(s.sport!)) return `Prévu aujourd’hui : ${plan}. Choisis un parcours avec peu de montée.`;
  if (situation === 'frais' && intense) return `Prévu aujourd’hui : ${plan}. Bon jour pour la faire en entier.`;
  return `Prévu aujourd’hui : ${plan}.`;
}
