// Logique pure (sans dépendance Deno) : testée par strava.test.mjs

/** Flux demandés à Strava pour chaque activité */
export const STREAM_KEYS = 'latlng,altitude,time,heartrate,cadence,watts';

export interface StravaStreams {
  latlng?: { data: [number, number][] };
  cadence?: { data: number[] };
  watts?: { data: number[] };
  altitude?: { data: number[] };
  time?: { data: number[] };      // secondes depuis le départ
  heartrate?: { data: number[] };
}

export interface StreamPoint { lat: number; lon: number; ele: number; time: string; hr?: number; cad?: number; power?: number }

/** Flux Strava → points datés, allégés à maxPoints (le replay 3D en décime de toute façon à 900). */
export function streamsToPoints(streams: StravaStreams, startDate: string, maxPoints = 1500): StreamPoint[] {
  const latlng = streams.latlng?.data ?? [];
  const startMs = Date.parse(startDate);
  const step = Math.max(1, Math.ceil(latlng.length / maxPoints));
  const idx: number[] = [];
  for (let i = 0; i < latlng.length; i += step) idx.push(i);
  if (latlng.length > 1 && idx[idx.length - 1] !== latlng.length - 1) idx.push(latlng.length - 1); // garder l'arrivée
  return idx.map(i => {
    const hr = streams.heartrate?.data[i];
    const cad = streams.cadence?.data[i];
    const power = streams.watts?.data[i];
    return {
      lat: latlng[i][0],
      lon: latlng[i][1],
      ele: streams.altitude?.data[i] ?? 0,
      time: new Date(startMs + (streams.time?.data[i] ?? i) * 1000).toISOString(),
      ...(hr ? { hr } : {}),
      ...(cad ? { cad } : {}),
      ...(power ? { power } : {})
    };
  });
}

/** sport_type Strava → identifiant de sport ALTYO */
export function mapStravaSport(sportType: string): string {
  const map: Record<string, string> = {
    Run: 'running', VirtualRun: 'running', TrailRun: 'trail',
    Ride: 'road_cycling', VirtualRide: 'road_cycling', EBikeRide: 'road_cycling',
    MountainBikeRide: 'mtb', EMountainBikeRide: 'mtb', GravelRide: 'gravel',
    Swim: 'swimming', Hike: 'hiking', Walk: 'hiking',
    WeightTraining: 'strength', Workout: 'fitness', Crossfit: 'fitness'
  };
  return map[sportType] ?? 'endurance_other';
}

export interface StravaSummary {
  id: number; name: string; start_date: string; sport_type?: string; type?: string; start_latlng?: number[];
  distance?: number; moving_time?: number; total_elevation_gain?: number;
  average_heartrate?: number; max_heartrate?: number; average_cadence?: number; average_watts?: number; calories?: number;
}

/** Chiffres de la séance calculés par la montre / Strava (mêmes noms que WatchSummary côté appli) */
export function stravaSummary(a: StravaSummary) {
  return {
    distanceKm: a.distance != null ? a.distance / 1000 : undefined,
    durationSec: a.moving_time,
    elevationGainM: a.total_elevation_gain,
    avgHr: a.average_heartrate,
    maxHr: a.max_heartrate,
    avgCadence: a.average_cadence,
    avgPower: a.average_watts,
    calories: a.calories
  };
}
export interface BatchResult {
  activities: { name: string; sport: string; points: StreamPoint[]; summary: ReturnType<typeof stravaSummary> }[];
  lastProcessed: string | null; // start_date de la dernière activité traitée : nouveau curseur
  processed: number;            // activités de la liste traitées (importées ou passées)
  rateLimited: boolean;         // limite de requêtes Strava atteinte : reprendre plus tard au même curseur
  unavailable: boolean;         // Strava en erreur serveur : reprendre plus tard au même curseur
}

/**
 * Traite une page d'activités (ordre chronologique) : flux GPS de chacune, au plus `max` importées.
 * 429 ou erreur 5xx : arrêt sans avancer le curseur. Autre erreur 4xx (activité supprimée, privée) : activité passée,
 * sinon la synchronisation resterait bloquée pour toujours sur elle.
 */
export async function processStravaBatch(
  list: StravaSummary[],
  fetchStreams: (id: number) => Promise<{ status: number; json: () => Promise<StravaStreams> }>,
  max: number
): Promise<BatchResult> {
  const res: BatchResult = { activities: [], lastProcessed: null, processed: 0, rateLimited: false, unavailable: false };
  for (const a of list) {
    if (res.activities.length >= max) break;
    if (a.start_latlng?.length) {
      const s = await fetchStreams(a.id);
      if (s.status === 429) { res.rateLimited = true; break; }
      if (s.status >= 500) { res.unavailable = true; break; }
      if (s.status >= 200 && s.status < 300) {
        const points = streamsToPoints(await s.json(), a.start_date);
        if (points.length >= 2) res.activities.push({ name: a.name, sport: mapStravaSport(a.sport_type ?? a.type ?? ''), points, summary: stravaSummary(a) });
      }
    }
    res.lastProcessed = a.start_date; // sans GPS (tapis, salle) ou 4xx : passée
    res.processed++;
  }
  return res;
}

/** Événement webhook Strava → action à mener (null : rien à faire). */
export function parseStravaEvent(e: any):
  | { kind: 'activity'; athleteId: string; activityId: number }
  | { kind: 'deauthorize'; athleteId: string }
  | null {
  if (!e || e.owner_id == null) return null;
  const athleteId = String(e.owner_id);
  if (e.object_type === 'activity' && e.aspect_type === 'create') return { kind: 'activity', athleteId, activityId: Number(e.object_id) };
  if (e.object_type === 'athlete' && String(e.updates?.authorized) === 'false') return { kind: 'deauthorize', athleteId };
  return null;
}

/** Flux déjà récupérés par le webhook servis depuis la boîte de réception, sinon demandés à Strava. */
export function withInbox(
  inbox: Map<number, StravaStreams>,
  fetchStreams: (id: number) => Promise<{ status: number; json: () => Promise<StravaStreams> }>
) {
  return (id: number) => {
    const s = inbox.get(id);
    return s ? Promise.resolve({ status: 200, json: async () => s }) : fetchStreams(id);
  };
}
