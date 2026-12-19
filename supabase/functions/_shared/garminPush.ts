// Garmin Activity API (PUSH) : logique pure, sans dépendance Deno, testée par garminPush.test.mjs.
// Type de notification utilisé : « activityDetails » (JSON avec trace GPS et capteurs, 24 h maximum par séance).
// Les fichiers FIT (activityFiles) ne sont pas utilisés : leur adresse de téléchargement n'est valable qu'une fois (HTTP 410 ensuite).

/** Plages d'adresses d'où Garmin envoie ses notifications (spécification Activity API, section Push Service). */
export const GARMIN_IP_RANGES = [
  '204.77.162.0/23', '204.77.163.0/24', '98.199.124.0/23', '185.132.79.0/24',
  '208.65.206.0/23', '185.207.94.0/23', '198.233.176.0/24'
];

const ipToInt = (ip: string): number | null => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.some((n) => n > 255) ? null : ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
};

export function ipInRanges(ip: string, ranges = GARMIN_IP_RANGES): boolean {
  const n = ipToInt(ip);
  if (n === null) return false;
  return ranges.some((r) => {
    const [base, bits] = r.split('/');
    const b = ipToInt(base)!;
    const mask = bits === '0' ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
    return ((n & mask) >>> 0) === ((b & mask) >>> 0);
  });
}

/** Adresses de la chaîne x-forwarded-for : la requête est admise si l'une d'elles est chez Garmin. */
export const requestFromGarmin = (xForwardedFor: string | null) =>
  (xForwardedFor ?? '').split(',').some((ip) => ipInRanges(ip));

/** activityType Garmin (annexe A) → identifiant de sport ALTYO */
export function mapGarminSport(activityType: string): string {
  const t = (activityType ?? '').toUpperCase();
  const map: Record<string, string> = {
    RUNNING: 'running', STREET_RUNNING: 'running', TRACK_RUNNING: 'running', VIRTUAL_RUN: 'running', OBSTACLE_RUN: 'running',
    TRAIL_RUNNING: 'trail', ULTRA_RUN: 'trail',
    CYCLING: 'road_cycling', ROAD_BIKING: 'road_cycling', E_BIKE_FITNESS: 'road_cycling', VIRTUAL_RIDE: 'road_cycling',
    CYCLOCROSS: 'road_cycling', TRACK_CYCLING: 'road_cycling',
    MOUNTAIN_BIKING: 'mtb', E_BIKE_MOUNTAIN: 'mtb', ENDURO_MTB: 'mtb', E_ENDURO_MTB: 'mtb', DOWNHILL_BIKING: 'mtb',
    GRAVEL_CYCLING: 'gravel',
    SWIMMING: 'swimming', LAP_SWIMMING: 'swimming', OPEN_WATER_SWIMMING: 'swimming',
    HIKING: 'hiking', WALKING: 'hiking', CASUAL_WALKING: 'hiking', SPEED_WALKING: 'hiking', RUCKING: 'hiking',
    STRENGTH_TRAINING: 'strength', HIIT: 'fitness', YOGA: 'fitness', PILATES: 'fitness', MOBILITY: 'fitness'
  };
  return map[t] ?? 'endurance_other';
}

export interface GarminPoint { lat: number; lon: number; ele: number; time: string; hr?: number; cad?: number; power?: number }

export interface GarminInboxRow {
  summaryId: string;
  startDate: string; // ISO
  payload: {
    name: string;
    sport: string;
    points: GarminPoint[];
    summary: {
      distanceKm?: number; durationSec?: number; elevationGainM?: number; elevationLossM?: number;
      avgHr?: number; maxHr?: number; avgCadence?: number; avgPower?: number; calories?: number;
    };
  };
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * Une entrée « activityDetails » → séance prête pour l'appli (même forme que strava-sync).
 * null : ni trace GPS exploitable (tapis, salle, manuelle), ni séance parente d'un multisport (ses enfants arrivent séparément).
 */
export function detailsToInboxRow(d: any, maxPoints = 1500): GarminInboxRow | null {
  const s = d?.summary;
  if (!d || !s || d.summaryId == null || num(s.startTimeInSeconds) === undefined) return null;
  if (s.isParent === true) return null;

  const gps = (Array.isArray(d.samples) ? d.samples : []).filter(
    (p: any) => num(p?.latitudeInDegree) !== undefined && num(p?.longitudeInDegree) !== undefined && num(p?.startTimeInSeconds) !== undefined
  );
  if (gps.length < 2) return null;

  const step = Math.max(1, Math.ceil(gps.length / maxPoints));
  const idx: number[] = [];
  for (let i = 0; i < gps.length; i += step) idx.push(i);
  if (idx[idx.length - 1] !== gps.length - 1) idx.push(gps.length - 1); // garder l'arrivée
  const points: GarminPoint[] = idx.map((i) => {
    const p = gps[i];
    const hr = num(p.heartRate), cad = num(p.stepsPerMinute) ?? num(p.bikeCadenceInRPM), power = num(p.powerInWatts);
    return {
      lat: p.latitudeInDegree,
      lon: p.longitudeInDegree,
      ele: num(p.elevationInMeters) ?? 0,
      time: new Date(p.startTimeInSeconds * 1000).toISOString(),
      ...(hr ? { hr } : {}),
      ...(cad ? { cad } : {}),
      ...(power ? { power } : {})
    };
  });

  // Moyenne de puissance sur tous les échantillons (le résumé Garmin n'en donne pas) ; durée = temps chrono (pauses exclues)
  const watts = gps.map((p: any) => num(p.powerInWatts)).filter((w: number | undefined): w is number => !!w);
  const timer = [...gps].reverse().map((p: any) => num(p.timerDurationInSeconds)).find((t: number | undefined) => t !== undefined);
  const dist = num(s.distanceInMeters);

  return {
    summaryId: String(d.summaryId),
    startDate: new Date(s.startTimeInSeconds * 1000).toISOString(),
    payload: {
      name: typeof s.activityName === 'string' && s.activityName ? s.activityName : 'Activité Garmin',
      sport: mapGarminSport(s.activityType),
      points,
      summary: {
        distanceKm: dist !== undefined ? dist / 1000 : undefined,
        durationSec: timer ?? num(s.durationInSeconds),
        elevationGainM: num(s.totalElevationGainInMeters),
        elevationLossM: num(s.totalElevationLossInMeters),
        avgHr: num(s.averageHeartRateInBeatsPerMinute),
        maxHr: num(s.maxHeartRateInBeatsPerMinute),
        avgCadence: num(s.averageRunCadenceInStepsPerMinute) ?? num(s.averageBikeCadenceInRoundsPerMinute),
        avgPower: watts.length ? watts.reduce((a: number, b: number) => a + b, 0) / watts.length : undefined,
        calories: num(s.activeKilocalories)
      }
    }
  };
}

/** Corps d'une notification PUSH → entrées activityDetails (avec userId) ; tout le reste est ignoré. */
export function parseGarminPush(body: any): { userId: string; detail: any }[] {
  const list = body?.activityDetails;
  if (!Array.isArray(list)) return [];
  return list.filter((d) => d && typeof d.userId === 'string' && d.userId).map((d) => ({ userId: d.userId, detail: d }));
}
