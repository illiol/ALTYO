import type { ThemeChoice } from '../lib/theme';
import type { Blocks } from '../lib/templates';

export type SportId =
  | 'running'
  | 'trail'
  | 'road_cycling'
  | 'mtb'
  | 'gravel'
  | 'swimming'
  | 'triathlon'
  | 'hiking'
  | 'strength'
  | 'fitness'
  | 'ppg'
  | 'ski_touring'
  | 'ski_nordic'
  | 'endurance_other';

export type CoachStyle = 'encourageant' | 'exigeant' | 'analytique' | 'bienveillant' | 'direct';

export type NavTab =
  | 'accueil'
  | 'plan'
  | 'activites'
  | 'carte'
  | 'forme'
  | 'profil';

export interface AthleteProfile {
  id: string;
  email: string;
  fullName: string;
  isDemo: boolean;
  primarySport: SportId;
  level: 'debutant' | 'intermediaire' | 'avance' | 'expert';
  weeklyHoursTarget: number; // compte seulement si weeklyHoursSet : l'ancienne valeur (6 h) était fixée par le code
  weeklyHoursSet?: boolean;
  maxHr?: number;
  restingHr?: number;
  vmaKmh?: number;
  thresholdPaceSecKm?: number; // allure de seuil mesurée (test de 30 min), en secondes par km
  thresholdHr?: number;        // fréquence cardiaque de seuil mesurée
  ftpWatts?: number;
  easyPaceSecKm?: number;      // allure facile sur le plat mesurée sur les sorties (domain/learn.ts), en s/km
  climbMh?: number;            // vitesse de montée en endurance mesurée sur les sorties, en m/h
  refsAt?: string;             // dernier point d'étape décidé (YYYY-MM-DD) : le suivant 28 jours après
  coachStyle: CoachStyle;
  physicalLimitations?: string;
  birthYear?: number; // facultatif ; suit le compte en ligne, jamais envoyé à l'IA
  theme?: ThemeChoice; // thème choisi, pour le retrouver sur un autre téléphone
  blocks?: Blocks;     // présentations choisies écran par écran (templates v6)
  // Plus demandés (aucun calcul ne s'en servait) : gardés pour les comptes qui les ont saisis, effaçables dans le profil
  weightKg?: number;
  heightCm?: number;
  gender?: 'femme' | 'homme' | 'autre';
  bodyAsked?: boolean;
  equipment?: string;
}

export interface TrackPoint {
  lat: number;
  lon: number;
  ele: number;
  hr?: number;
  cad?: number;
  power?: number;
  time?: string;
  pausedMs?: number; // premier point après une pause : durée de la pause, à ne compter ni dans le temps ni dans la distance
  acc?: number;      // position approximative (signal GPS faible) : précision en mètres
}

export type SkiPhaseKind = 'montee' | 'transition' | 'descente' | 'pause';
/** Phase d'une sortie de ski de randonnée : bornes en indices de points ; `manual` = corrigée par l'utilisateur. */
export interface SkiPhase {
  kind: SkiPhaseKind;
  startIdx: number;
  endIdx: number;
  manual?: boolean;
}

export interface KmSplit {
  km: number;
  distanceKm: number;
  durationSec: number;
  paceMinPerKm: number;
  elevDiffM: number;
  effortPaceMinPerKm: number;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  title: string;
  sport: SportId;
  date: string;
  durationSec: number;
  distanceKm: number;
  elevationGainM: number;
  elevationLossM: number;
  maxEleM: number;
  minEleM: number;
  avgPaceMinPerKm?: number;
  avgSpeedKmh: number;
  avgHr?: number;
  maxHr?: number;
  avgPower?: number;
  avgCadence?: number;
  calories?: number;
  trainingEffect?: number; // effet d'entraînement aérobie calculé par la montre (0-5, Garmin)
  anaerobicTrainingEffect?: number;
  watch?: Record<string, number>; // autres chiffres du résumé FIT, tels quels (voir WATCH_FIELDS)
  trainingLoad: number;
  rpe?: number; // effort ressenti (1-10) donné en validant la séance du jour : charge de secours sans FC ; reste sur l'appareil
  source: 'gpx' | 'tcx' | 'fit' | 'gps' | 'manual' | 'demo' | 'garmin' | 'strava' | 'polar' | 'coros' | 'suunto' | 'wahoo' | 'fitbit' | 'health_connect' | 'apple_health';
  hash: string;
  points: TrackPoint[];
  splits: KmSplit[];
  dateGiven?: boolean; // fichier sans heures : date donnée ou confirmée par l'utilisateur
  startTime?: string; // heure de départ ISO pour les activités sans trace (anti-doublons)
  hcSessionId?: string; // séance Health Connect d'origine
  hcRoutePending?: boolean; // trace disponible dans Health Connect, en attente de l'accord de l'utilisateur
  skiPhases?: SkiPhase[]; // phases corrigées à la main (ski de randonnée) ; sinon détectées à l'affichage
  gearId?: string; // matériel choisi pour la séance (sinon le matériel par défaut du sport, voir lib/gear.ts)
}

export interface PlannedSession {
  id: string;
  userId: string;
  programId?: string;
  feedback?: SessionFeedback; // avis donné en validant la séance
  rpe?: number;    // effort ressenti de 1 (très facile) à 10 (maximal), donné en validant la séance
  pain?: boolean;  // douleur signalée en validant la séance
  date: string; // YYYY-MM-DD
  sport: SportId;
  title: string;
  sessionType: string;
  phase: 'developpement' | 'allegee' | 'affutage' | 'recuperation' | 'competition';
  targetDurationMin: number;
  startTime?: string; // HH:MM, début du créneau choisi pour la séance
  targetDistanceKm?: number;
  intensityZone: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
  targetLoad: number;
  description: string;
  exercises?: string[];
  /** Renforcement noté : répétitions (ou secondes) par série et charge, par exercice (`data/exercises.ts`). */
  sets?: Record<string, { reps: number; kg?: number }>;
  status: 'planned' | 'completed' | 'missed' | 'rest';
  completedActivityId?: string;
  /** Remplacée par « 30 min faciles » : la séance d'origine, pour y revenir. */
  replaced?: Partial<Pick<PlannedSession, 'sport'>> & Pick<PlannedSession, 'title' | 'sessionType' | 'targetDurationMin' | 'targetDistanceKm' | 'intensityZone' | 'targetLoad' | 'description' | 'exercises'>;
}

/** Créneau d'entraînement : jour ISO (1 = lundi … 7 = dimanche), début et fin HH:MM. */
export interface DaySlot { day: number; start: string; end: string }

export type Progression = 'prudente' | 'standard' | 'ambitieuse';

export interface TrainingProgram {
  id: string;
  userId: string;
  title: string;
  sport: SportId;
  level?: string;
  experienceYears?: number; // anciens programmes : valeur jamais saisie par l'utilisateur
  raceId?: string; // course préparée (`GoalItem.id`) ; absent : programme sans course, ou créé avant ce lien
  goalDescription: string;
  goalDate: string;
  daysPerWeek: number;
  weeklyHours: number;
  weeklyDistanceKm?: number; // si renseignée, elle pilote les durées (à l'allure de référence du sport)
  availability?: DaySlot[]; // créneaux exacts par jour ; absent : jours choisis par le générateur
  preferences?: string; // idem
  equipment?: string;
  constraints: string;
  limitations: string;
  goalDistanceKm?: number; // distance de l'objectif (saisie ou lue dans un GPX)
  goalElevationGainM?: number; // D+ de l'objectif ; absent si inconnu
  jalons?: boolean; // retitre la répétition générale (avant-dernière semaine) et un test de forme (mi-parcours) ; ne change ni durée ni charge
  strength?: boolean; // ajoute une séance de renforcement par semaine (sauf semaine d'affûtage)
  easyPaceSecKm?: number; // allure facile mesurée au moment de créer le programme ; absente : allure de référence du sport
  progression?: Progression; // absent : standard (comportement historique)
  milestones: { date: string; label: string }[];
  createdAt: string;
}

import type { TargetRace } from '../domain/targetRace';

export interface GoalItem {
  id: string;
  userId: string;
  category: 'distance' | 'temps' | 'progression' | 'volume' | 'regularite' | 'competition';
  sport: SportId;
  title: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline: string;
  completed: boolean;
  race?: TargetRace; // course cible importée depuis un GPX ; suit les objectifs dans le compte en ligne
}

/** Avis de l'athlète sur une séance réalisée (gardé sur l'appareil) */
export type SessionFeedback = 'easy' | 'ok' | 'hard' | 'failed';

export interface CoachRecommendation {
  id: string;
  userId: string;
  createdAt: string;
  style: CoachStyle;
  activityId?: string;
  summary: string;
  rationale: string;
  situation?: string;    // situation initiale (les anciennes propositions n'en ont pas)
  consequences?: string; // ce qui changera exactement si la proposition est acceptée
  proposedAction: {
    type: 'reduce_volume' | 'increase_volume' | 'add_recovery' | 'shift_session' | 'keep_plan';
    label: string;
    targetSessionId?: string;
    deltaDurationMin?: number;
  };
  status: 'pending' | 'accepted' | 'rejected';
  aiExplanation?: string; // reformulation par Gemini de la proposition ci-dessus ; ne modifie jamais proposedAction
}

export interface WearableProviderState {
  id: string;
  name: string;
  oauthSupported: boolean;
  envConfigured: boolean;
  connected: boolean;
  lastSyncAt?: string;
  lastStatus: 'not_configured' | 'disconnected' | 'connected' | 'error';
  message: string;
}

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  provider: string;
  status: 'success' | 'warning' | 'error';
  importedCount: number;
  duplicatesSkipped: number;
  details: string;
}

export interface WellnessEntry {
  date: string;
  // Tout est facultatif : seul ce que l'utilisateur a rempli est enregistré
  fatigueScore?: number; // 1 (frais) - 10 (épuisé)
  sleepHours?: number;
  sleepQuality?: number; // 1-5
  soreness?: number; // 1-5
  hydrationLiters?: number;
  stressLevel?: number; // 1-5
  notes?: string;
  restingHr?: number; // FC de repos du matin (bpm), facultative : jamais estimée
  hrvMs?: number; // HRV nocturne ou du matin, RMSSD en ms (valeur affichée par la montre), facultative
}
