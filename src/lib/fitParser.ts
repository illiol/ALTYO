import { ActivityRecord, SportId, TrackPoint } from '../types/altyo';
import { applyWatchSummary, buildActivityFromPoints, parseActivityFile, WatchSummary } from './gpxParser';
import { getSportById } from '../data/sportsCatalog';
import { watchFields } from './outingStats';
import { toIso } from '../domain/planCalendar';

/** sport / sub_sport FIT (noms fit-file-parser) → sport ALTYO ; sinon sport principal du profil. */
export function mapFitSport(sport: string | undefined, subSport: string | undefined, fallback: SportId): SportId {
  switch (sport) {
    case 'running':
      return subSport === 'trail' ? 'trail' : 'running';
    case 'cycling':
      if (subSport === 'mountain' || subSport === 'downhill') return 'mtb';
      if (subSport === 'gravel_cycling' || subSport === 'cyclocross') return 'gravel';
      return 'road_cycling';
    case 'cross_country_skiing': // classique, skating, ski-roues : tous « ski de fond »
      return 'ski_nordic';
    case 'alpine_skiing':
      return subSport === 'backcountry' ? 'ski_touring' : fallback;
    case 'swimming':
      return 'swimming';
    case 'hiking':
    case 'walking':
      return 'hiking';
    case 'training':
      return subSport === 'strength_training' ? 'strength' : 'fitness';
    default:
      return fallback;
  }
}

/** Décodage par fit-file-parser (licence MIT), chargé à la demande pour ne pas alourdir le démarrage. */
async function decodeFit(bytes: ArrayBuffer): Promise<any> {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 14) {
    throw new Error('Fichier FIT illisible, incomplet ou corrompu.');
  }
  const view = new Uint8Array(bytes);
  // Vérification minimale de l'en-tête FIT (.FIT a ".FIT" aux octets 8..11)
  const headerSize = view[0];
  if (headerSize < 12 || bytes.byteLength < headerSize + 2) {
    throw new Error('Fichier FIT illisible, incomplet ou corrompu.');
  }
  const sig = String.fromCharCode(view[8], view[9], view[10], view[11]);
  if (sig !== '.FIT') {
    throw new Error('Fichier FIT illisible, incomplet ou corrompu.');
  }
  const { default: FitParser } = await import('fit-file-parser');
  try {
    return await new FitParser({ force: false }).parseAsync(bytes);
  } catch {
    try {
      return await new FitParser({ force: true }).parseAsync(bytes);
    } catch {
      throw new Error('Fichier FIT illisible, incomplet ou corrompu.');
    }
  }
}

function fitPoints(data: any): TrackPoint[] {
  return (data.records ?? [])
    .filter((r: any) => r.position_lat != null && r.position_long != null)
    .map((r: any) => ({
      lat: r.position_lat,
      lon: r.position_long,
      ele: r.enhanced_altitude ?? r.altitude ?? 0,
      hr: r.heart_rate ?? undefined,
      cad: r.cadence ?? undefined,
      power: r.power ?? undefined,
      time: r.timestamp instanceof Date ? r.timestamp.toISOString() : undefined
    }));
}

// Les chiffres de la montre font foi (ce sont ceux affichés dans Garmin Connect, Coros…)
function fitSummary(session: any): WatchSummary {
  return {
    distanceKm: session.total_distance / 1000,
    durationSec: session.total_timer_time,
    elevationGainM: session.total_ascent,
    elevationLossM: session.total_descent,
    avgHr: session.avg_heart_rate,
    maxHr: session.max_heart_rate,
    avgCadence: session.avg_cadence,
    avgPower: session.avg_power,
    calories: session.total_calories,
    trainingEffect: session.total_training_effect,
    anaerobicTrainingEffect: session.total_anaerobic_training_effect
  };
}

/**
 * Fichier .fit (Garmin, Coros, Wahoo, Suunto…). Les enregistrements sans position GPS (tapis, home-trainer) sont ignorés.
 */
export async function parseFitFile(
  bytes: ArrayBuffer,
  fileName: string,
  userId: string,
  fallbackSport: SportId
): Promise<ActivityRecord> {
  const data = await decodeFit(bytes);
  const session: any = data.sessions?.[0] ?? {};
  const sport = mapFitSport(session.sport, session.sub_sport, fallbackSport);
  const act = buildActivityFromPoints(fitPoints(data), fileName.replace(/\.fit$/i, ''), userId, sport, 'fit');
  return { ...applyWatchSummary(act, fitSummary(session)), watch: watchFields(session) };
}

/**
 * Une séance d'un export complet de compte (Garmin, COROS, Suunto). Différences avec parseFitFile :
 * - null si le fichier n'est pas une séance (suivi quotidien, réglages… : pas de « session ») ;
 * - séance sans GPS (salle, tapis, natation en bassin) gardée sous forme de résumé ;
 * - titre « Sport du jj/mm/aaaa » (les noms de fichiers des exports peuvent contenir l'adresse e-mail du compte).
 */
export async function parseFitHistoryEntry(
  bytes: ArrayBuffer,
  userId: string,
  fallbackSport: SportId
): Promise<ActivityRecord | null> {
  const data = await decodeFit(bytes);
  const session: any = data.sessions?.[0];
  if (!session || !(session.total_timer_time > 0)) return null;
  const sport = mapFitSport(session.sport, session.sub_sport, fallbackSport);
  const points = fitPoints(data);
  const start: string | undefined =
    session.start_time instanceof Date ? session.start_time.toISOString() : points[0]?.time;
  if (!start) return null;
  const title = `${getSportById(sport).label} du ${new Date(start).toLocaleDateString('fr-FR')}`;

  if (points.length >= 2) {
    return { ...applyWatchSummary(buildActivityFromPoints(points, title, userId, sport, 'fit'), fitSummary(session)), watch: watchFields(session) };
  }

  const base: ActivityRecord = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId,
    title,
    sport,
    date: toIso(new Date(start)),
    durationSec: 0,
    distanceKm: 0,
    elevationGainM: 0,
    elevationLossM: 0,
    maxEleM: 0,
    minEleM: 0,
    avgSpeedKmh: 0,
    trainingLoad: 0,
    source: 'fit',
    hash: `fit_${start}_${sport}`,
    points: [],
    splits: [],
    startTime: start
  };
  return { ...applyWatchSummary(base, fitSummary(session)), watch: watchFields(session) };
}

/** Point d'entrée unique des imports de fichiers : .fit (binaire) ou GPX/TCX (texte). null si illisible ou sans GPS. */
export async function parseActivityUpload(file: File, userId: string, sport: SportId): Promise<ActivityRecord | null> {
  if (/\.fit$/i.test(file.name)) {
    return parseFitFile(await file.arrayBuffer(), file.name, userId, sport).catch(() => null);
  }
  return parseActivityFile(await file.text(), file.name, userId, sport);
}
