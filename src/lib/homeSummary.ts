// Accueil : une phrase d'encouragement qui dépend de la charge d'entraînement, en deux versions à comparer.
//  - « neutre » (version B) : phrases sobres, deux variantes par situation, tournées selon le jour.
//  - « coach » (version C) : même situation, mais le ton suit le style de coaching choisi dans le profil.
// Déterministe, sans IA : la situation vient des seuils du moteur de charge (ACWR 1,3 / 1,5, voir loadEngine.ts) et de l'objectif
// d'heures du profil. Sans historique suffisant, la phrase le dit au lieu d'inventer un état de forme.
// Testé par src/tests/homeSummary.test.ts.
import type { CoachStyle } from '../types/altyo';

export type HomeVersion = 'neutre' | 'coach';
export type HomeSituation = 'peu' | 'surcharge' | 'objectif' | 'prudence' | 'frais' | 'basse' | 'regulier';

export interface HomeFacts {
  historyDays: number;        // jours depuis la première séance chargée
  acwr: number | null;
  tsb: number | null;         // fraîcheur : forme de fond moins fatigue récente
  readiness: 'normal' | 'prudence' | 'recuperation' | 'indisponible';
  weekHours: number;          // 7 derniers jours
  targetHours: number;        // objectif hebdomadaire du profil
}

export function situationOf(f: HomeFacts): HomeSituation {
  if (f.historyDays < 14 || (f.acwr == null && f.tsb == null)) return 'peu';
  if (f.readiness === 'recuperation' || (f.acwr != null && f.acwr > 1.5)) return 'surcharge';
  if (f.targetHours > 0 && f.weekHours >= f.targetHours) return 'objectif';
  if (f.readiness === 'prudence' || (f.acwr != null && f.acwr > 1.3)) return 'prudence';
  if (f.tsb != null && f.tsb > 5) return 'frais';
  if (f.acwr != null && f.acwr < 0.8) return 'basse';
  return 'regulier';
}

type Tone = 'doux' | 'direct' | 'analytique';
export const toneOf = (s: CoachStyle): Tone => (s === 'encourageant' || s === 'bienveillant' ? 'doux' : s === 'analytique' ? 'analytique' : 'direct');

const h1 = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

const NEUTRE: Record<HomeSituation, ((f: HomeFacts) => string)[]> = {
  peu: [
    () => 'Encore quelques sorties et je pourrai vous dire où vous en êtes.',
    () => 'Pas assez d’historique pour juger votre forme : continuez, elle apparaîtra d’elle-même.'
  ],
  surcharge: [
    () => 'Grosse période : une séance facile ou du repos aujourd’hui vous fera plus progresser qu’une séance de plus.',
    () => 'Votre corps accumule : privilégiez la récupération avant de relancer.'
  ],
  objectif: [
    (f) => `Objectif de la semaine atteint : ${h1(f.weekHours)} h pour ${h1(f.targetHours)} h visées. Bravo.`,
    (f) => `${h1(f.weekHours)} h cette semaine, objectif dépassé ou atteint : le reste est du bonus.`
  ],
  prudence: [
    () => 'La charge monte vite : gardez des séances faciles pour que le corps suive.',
    () => 'Semaine chargée : écoutez les sensations avant d’ajouter de l’intensité.'
  ],
  frais: [
    () => 'Vous êtes frais : belle journée pour une séance de qualité.',
    () => 'Bon niveau de fraîcheur : le moment d’en profiter.'
  ],
  basse: [
    () => 'Semaine tranquille : le bon moment pour une sortie plaisir ou pour reprendre du volume.',
    () => 'Charge légère en ce moment : vous pouvez ajouter une séance sans risque particulier.'
  ],
  regulier: [
    () => 'Rythme régulier : c’est comme ça qu’on progresse. Continuez.',
    () => 'Charge bien dosée : rien à changer, gardez le cap.'
  ]
};

const COACH: Record<Tone, Record<HomeSituation, (f: HomeFacts) => string>> = {
  doux: {
    peu: () => 'On fait connaissance : quelques sorties de plus et je vous dirai comment vous allez. Pas de pression.',
    surcharge: () => 'Vous avez beaucoup donné. Aujourd’hui, offrez-vous du repos ou une sortie très tranquille : c’est utile aussi.',
    objectif: (f) => `Bravo, ${h1(f.weekHours)} h cette semaine : l’objectif est atteint. Profitez-en, vous l’avez mérité.`,
    prudence: () => 'Belle semaine, mais ça chauffe un peu. Restez à l’écoute de votre corps et gardez du facile.',
    frais: () => 'Vous avez de bonnes jambes aujourd’hui. Faites-vous plaisir sur une belle séance.',
    basse: () => 'Semaine calme, c’est bien aussi. Une sortie plaisir ce week-end ?',
    regulier: () => 'Vous êtes sur un très bon rythme. Je suis content de votre régularité, continuez comme ça.'
  },
  direct: {
    peu: () => 'Pas assez de données. Sortez, enregistrez, et on y verra clair.',
    surcharge: () => 'Trop de charge. Repos ou séance facile aujourd’hui, sans discuter.',
    objectif: (f) => `${h1(f.weekHours)} h sur ${h1(f.targetHours)} h visées : objectif tenu. Ne rajoutez rien pour rien.`,
    prudence: () => 'La charge monte trop vite. Séances faciles, on lève le pied sur l’intensité.',
    frais: () => 'Vous êtes frais : c’est le jour de la séance dure. Allez la chercher.',
    basse: () => 'Charge trop basse. Il faut remettre du volume cette semaine.',
    regulier: () => 'Charge correcte. Pas de relâchement : on tient le plan.'
  },
  analytique: {
    peu: (f) => `Historique de ${f.historyDays} jour(s) : trop court pour calculer l’évolution de votre charge (il en faut au moins 14).`,
    surcharge: (f) => (f.acwr != null && f.acwr > 1.5 ? `Montée de charge à ${f.acwr} (seuil d’alerte 1,5) : récupération conseillée avant la prochaine séance dure.` : 'Votre ressenti du jour demande de la récupération avant la prochaine séance dure.'),
    objectif: (f) => `Volume de la semaine : ${h1(f.weekHours)} h pour un objectif de ${h1(f.targetHours)} h, soit ${Math.round((f.weekHours / f.targetHours) * 100)} %.`,
    prudence: (f) => (f.acwr != null && f.acwr > 1.3 ? `Montée de charge à ${f.acwr} : au-dessus de la zone habituelle (1,3), donc surveillez la fatigue.` : 'Votre ressenti du jour appelle à la prudence : surveillez la fatigue.'),
    frais: (f) => `Fraîcheur positive${f.tsb != null ? ` (+${Math.round(f.tsb)})` : ''} : la fatigue récente est inférieure à votre forme de fond.`,
    basse: (f) => `Montée de charge à ${f.acwr} : sous 0,8, la semaine est plus légère que d’habitude.`,
    regulier: (f) => (f.acwr != null ? `Montée de charge à ${f.acwr} : dans la zone régulière (0,8 à 1,3).` : 'Aucune alerte sur votre charge récente.')
  }
};

/** Jour de l'année : fait tourner les variantes sans hasard (même phrase toute la journée). */
export const dayOfYear = (d = new Date()) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);

export function homePhrase(f: HomeFacts, version: HomeVersion, style: CoachStyle, day = dayOfYear()): { situation: HomeSituation; text: string } {
  const situation = situationOf(f);
  if (version === 'coach') return { situation, text: COACH[toneOf(style)][situation](f) };
  const list = NEUTRE[situation];
  return { situation, text: list[day % list.length](f) };
}

export interface TodaySession { title: string; intensityZone: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5'; targetDurationMin: number }

/**
 * Conseil du jour sur la séance prévue aujourd'hui, décidé par les mêmes seuils que le moteur d'adaptation
 * (coachingEngine : récupération → séance facile, prudence → volume −20 % sur une séance intense).
 * Aucune séance prévue : rien à dire (null), on n'invente pas de séance.
 */
export function sessionAdvice(situation: HomeSituation, s?: TodaySession | null): string | null {
  if (!s) return null;
  const intense = s.intensityZone === 'Z4' || s.intensityZone === 'Z5';
  const plan = `« ${s.title} » (${s.targetDurationMin} min, ${s.intensityZone})`;
  if (situation === 'surcharge' && s.intensityZone !== 'Z1') return `Prévu aujourd’hui : ${plan}. Remplacez-la par une sortie très facile en Z1 ou par du repos.`;
  if (situation === 'prudence' && intense) return `Prévu aujourd’hui : ${plan}. Réduisez le volume d’environ 20 % et arrêtez-vous si les sensations ne suivent pas.`;
  if (situation === 'frais' && intense) return `Prévu aujourd’hui : ${plan}. Bon jour pour la faire en entier.`;
  return `Prévu aujourd’hui : ${plan}.`;
}
