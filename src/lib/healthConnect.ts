import { Capacitor, registerPlugin } from '@capacitor/core';
import { ActivityRecord, SportId, TrackPoint } from '../types/altyo';
import { buildActivityFromPoints, estimatedLoad } from './gpxParser';
import type { PhysioReading } from '../domain/loadEngine';
import { toIso } from '../domain/planCalendar';

// Lot B : Health Connect (Android). Le code natif est dans android/app/src/main/java/com/altyo/outdoor/HealthConnectPlugin.kt
export interface HcSession {
  id: string;
  start: string;
  end: string;
  exerciseType: number;
  title?: string | null;
  origin: string; // paquet de l'appli qui a écrit la séance (Samsung Health, Fitbit…)
  distanceM?: number;
  avgHr?: number;
  maxHr?: number;
  routeStatus: 'data' | 'consent_required' | 'none';
  route?: { lat: number; lon: number; ele?: number; time: string }[];
}

interface HealthConnectPlugin {
  availability(): Promise<{ status: 'available' | 'update_required' | 'not_installed' | 'not_supported' }>;
  requestAccess(): Promise<{ granted: string[]; all: boolean }>;
  readSessions(o: { since: string }): Promise<{ sessions: HcSession[] }>;
  requestRoute(o: { id: string }): Promise<{ route: HcSession['route'] | null }>;
  readDailyBiometrics(o: { days: number }): Promise<{ readings: HcBioReading[] }>;
}

/** Une mesure brute de Health Connect ; date = jour local de la mesure. */
export interface HcBioReading { type: 'restingHr' | 'hrv'; date: string; value: number }

/**
 * Une valeur par jour : la FC de repos la plus basse (certaines montres en écrivent plusieurs),
 * la moyenne des HRV de la journée (souvent une seule, mesurée la nuit).
 */
export function hcDailyReadings(raw: HcBioReading[]): PhysioReading[] {
  const days = new Map<string, { rhr: number[]; hrv: number[] }>();
  for (const r of raw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Number.isFinite(r.value)) continue;
    const d = days.get(r.date) ?? { rhr: [], hrv: [] };
    (r.type === 'restingHr' ? d.rhr : d.hrv).push(r.value);
    days.set(r.date, d);
  }
  return [...days].map(([date, d]) => ({
    date,
    ...(d.rhr.length ? { restingHr: Math.min(...d.rhr) } : {}),
    ...(d.hrv.length ? { hrvMs: Math.round(d.hrv.reduce((s, v) => s + v, 0) / d.hrv.length) } : {})
  }));
}

/** FC de repos et HRV des 31 derniers jours (référence de l'état de forme). Vide si non autorisé. */
export async function fetchHealthConnectBiometrics(): Promise<PhysioReading[]> {
  const { readings } = await HealthConnect.readDailyBiometrics({ days: 31 });
  return hcDailyReadings(readings);
}

const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnect');
export const isHealthConnectPlatform = () => Capacitor.getPlatform() === 'android';

/** Types d'exercice Health Connect (constantes EXERCISE_TYPE_* de connect-client 1.1.0) → sport ALTYO. */
const HC_SPORTS: Record<number, SportId> = {
  56: 'running', 57: 'running', // course, tapis
  8: 'road_cycling', 9: 'road_cycling', // vélo, vélo d'appartement
  37: 'hiking', 79: 'hiking', 63: 'hiking', // randonnée, marche, raquettes
  73: 'swimming', 74: 'swimming',
  70: 'strength', 81: 'strength',
  36: 'fitness', 25: 'fitness', 83: 'fitness', 53: 'fitness'
};
export const mapHcExercise = (type: number, fallback: SportId): SportId => HC_SPORTS[type] ?? (type === 0 ? fallback : 'endurance_other');

const ORIGINS: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.huami.watch.hmwatchmanager': 'Zepp',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.google.android.apps.healthdata': 'Health Connect'
};

export function hcSessionToActivity(s: HcSession, userId: string, fallbackSport: SportId): ActivityRecord {
  const sport = mapHcExercise(s.exerciseType, fallbackSport);
  const durationSec = Math.max(0, Math.round((Date.parse(s.end) - Date.parse(s.start)) / 1000));
  const title = s.title?.trim() || `Séance ${ORIGINS[s.origin] ?? 'Health Connect'} du ${new Date(s.start).toLocaleDateString('fr-FR')}`;
  const common = {
    startTime: s.start,
    hcSessionId: s.id,
    avgHr: s.avgHr ? Math.round(s.avgHr) : undefined,
    maxHr: s.maxHr ? Math.round(s.maxHr) : undefined
  };

  if (s.route && s.route.length >= 2) {
    let lastEle = 0;
    const points: TrackPoint[] = s.route.map((p) => ({ lat: p.lat, lon: p.lon, ele: (lastEle = p.ele ?? lastEle), time: p.time }));
    // Altitude d'origine inconnue (souvent GPS) : seuil de D+ de 3 m comme pour l'enregistrement téléphone
    const act = buildActivityFromPoints(points, title, userId, sport, 'health_connect', 3);
    return { ...act, ...common, durationSec: durationSec || act.durationSec, avgHr: common.avgHr ?? act.avgHr, maxHr: common.maxHr ?? act.maxHr };
  }

  // Séance sans trace (salle, natation, ou trace en attente d'accord) : résumé, comme une saisie manuelle
  const distanceKm = Math.round(((s.distanceM ?? 0) / 1000) * 100) / 100;
  return {
    id: `hc_${s.id}`,
    userId,
    title,
    sport,
    date: toIso(new Date(s.start)),
    durationSec,
    distanceKm,
    elevationGainM: 0,
    elevationLossM: 0,
    maxEleM: 0,
    minEleM: 0,
    avgSpeedKmh: durationSec > 0 ? Math.round((distanceKm / (durationSec / 3600)) * 10) / 10 : 0,
    trainingLoad: estimatedLoad(durationSec, 0), // Santé Connect ne donne pas de dénivelé sans trace
    source: 'health_connect',
    hash: `hc_${s.id}`,
    points: [],
    splits: [],
    ...common,
    hcRoutePending: s.routeStatus === 'consent_required'
  };
}

const lastSyncKey = (userId: string) => `altyo_hc_last_sync_${userId}`;
export const hcEnabledKey = (userId: string) => `altyo_hc_enabled_${userId}`;

/** Demande l'accès (clic de l'utilisateur). Renvoie un message d'état, ou null si accès accordé. */
export async function connectHealthConnect(userId: string): Promise<string | null> {
  const { status } = await HealthConnect.availability();
  if (status === 'not_supported') return 'Health Connect nécessite Android 9 ou plus récent.';
  if (status === 'not_installed') return 'Health Connect n’est pas installé : installe « Health Connect » depuis le Play Store (déjà intégré à Android 14 et plus).';
  if (status === 'update_required') return 'Mets à jour Health Connect depuis le Play Store, puis réessaie.';
  const { all } = await HealthConnect.requestAccess();
  if (!all) return 'Autorisations Health Connect refusées : ALTYO ne peut pas lire tes séances.';
  localStorage.setItem(hcEnabledKey(userId), '1');
  return null;
}

/** Séances depuis la dernière synchro (au plus 30 jours avant l'accord : limite Health Connect). */
export async function fetchHealthConnectActivities(userId: string, fallbackSport: SportId): Promise<ActivityRecord[]> {
  const last = localStorage.getItem(lastSyncKey(userId));
  // Marge d'un jour : une séance terminée après la dernière synchro mais commencée avant ; les doublons sont filtrés
  const since = last ? new Date(Date.parse(last) - 86_400_000) : new Date(Date.now() - 30 * 86_400_000);
  const syncStartedAt = new Date().toISOString();
  try {
    const { sessions } = await HealthConnect.readSessions({ since: since.toISOString() });
    localStorage.setItem(lastSyncKey(userId), syncStartedAt);
    return sessions.map((s) => hcSessionToActivity(s, userId, fallbackSport));
  } catch (e: any) {
    if (e?.code === 'NOT_AUTHORIZED') localStorage.removeItem(hcEnabledKey(userId)); // accès retiré dans Health Connect
    throw e;
  }
}

/** Fenêtre Health Connect d'accord pour la trace d'une séance ; renvoie l'activité complète ou null si refusé. */
export async function fetchHealthConnectRoute(activity: ActivityRecord): Promise<ActivityRecord | null> {
  if (!activity.hcSessionId) return null;
  const { route } = await HealthConnect.requestRoute({ id: activity.hcSessionId });
  if (!route || route.length < 2) return null;
  const session: HcSession = {
    id: activity.hcSessionId,
    start: activity.startTime ?? route[0].time,
    end: new Date(Date.parse(activity.startTime ?? route[0].time) + activity.durationSec * 1000).toISOString(),
    exerciseType: -1,
    title: activity.title,
    origin: '',
    avgHr: activity.avgHr,
    maxHr: activity.maxHr,
    routeStatus: 'data',
    route
  };
  return { ...hcSessionToActivity(session, activity.userId, activity.sport), sport: activity.sport, id: activity.id };
}
