import { fillAltitudeGaps } from './elevation';
import { ActivityRecord, KmSplit, SportId, TrackPoint } from '../types/altyo';
import { toIso } from '../domain/planCalendar';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Charge estimée d'une sortie, faute de mieux : minutes × 0,85 + D+ × 0,04. Durée inconnue : pas de charge. */
export const estimatedLoad = (durationSec: number, gainM: number) => (durationSec > 0 ? Math.round((durationSec / 60) * 0.85 + gainM * 0.04) : 0);

export function computeTrackHash(points: TrackPoint[], dateStr: string): string {
  if (!points.length) return `empty-${dateStr}`;
  const first = points[0];
  const last = points[points.length - 1];
  return `${dateStr}_${points.length}_${first.lat.toFixed(4)}_${first.lon.toFixed(4)}_${last.lat.toFixed(4)}_${last.lon.toFixed(4)}`;
}

/** Sport écrit dans un GPX (<type>) ou un TCX (Sport="…") → sport ALTYO ; absent ou inconnu : le sport principal du profil. 1 et 9 : vélo et course dans les anciens exports Strava. */
export function sportFromName(name: string | null | undefined, fallback: SportId): SportId {
  const s = (name ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (/trail_?run|^trail$/.test(s)) return 'trail';
  if (/mountain_?bik|mtb/.test(s)) return 'mtb';
  if (/gravel|cyclocross/.test(s)) return 'gravel';
  if (/backcountry|ski_?tour/.test(s)) return 'ski_touring';
  if (/hik|walk|mountaineer/.test(s)) return 'hiking';
  if (/cross_country_ski|nordic/.test(s)) return 'ski_nordic';
  if (/swim/.test(s)) return 'swimming';
  if (/run|^9$/.test(s)) return 'running';
  if (/cycl|bik|ride|^1$/.test(s)) return 'road_cycling';
  return fallback;
}

export function parseActivityXml(
  xmlText: string,
  fallbackTitle: string,
  userId: string,
  sport: SportId = 'trail'
): ActivityRecord {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Fichier XML invalide ou corrompu.');
  }

  const isTcx = Boolean(doc.querySelector('TrainingCenterDatabase'));
  sport = sportFromName(isTcx ? doc.querySelector('Activity')?.getAttribute('Sport') : doc.querySelector('trk > type')?.textContent, sport);
  let title = fallbackTitle;
  let points: TrackPoint[] = [];

  if (isTcx) {
    const idEl = doc.querySelector('Activity > Id');
    if (idEl?.textContent) title = `${fallbackTitle} (${idEl.textContent.slice(0, 10)})`;
    const tps = Array.from(doc.querySelectorAll('Trackpoint'));
    points = tps
      .map((tp) => {
        const lat = parseFloat(tp.querySelector('Position > LatitudeDegrees')?.textContent || 'NaN');
        const lon = parseFloat(tp.querySelector('Position > LongitudeDegrees')?.textContent || 'NaN');
        if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
        const ele = parseFloat(tp.querySelector('AltitudeMeters')?.textContent || '0');
        const hr = parseFloat(tp.querySelector('HeartRateBpm > Value')?.textContent || 'NaN');
        const cad = parseFloat(tp.querySelector('Cadence')?.textContent || 'NaN');
        const time = tp.querySelector('Time')?.textContent || undefined;
        return {
          lat,
          lon,
          ele: Number.isNaN(ele) ? 0 : ele,
          hr: Number.isNaN(hr) ? undefined : hr,
          cad: Number.isNaN(cad) ? undefined : cad,
          time
        };
      })
      .filter(Boolean) as TrackPoint[];
  } else {
    const nameEl = doc.querySelector('trk > name') || doc.querySelector('metadata > name');
    if (nameEl?.textContent?.trim()) title = nameEl.textContent.trim();
    const trkpts = Array.from(doc.querySelectorAll('trkpt'));
    points = trkpts
      .map((pt) => {
        const lat = parseFloat(pt.getAttribute('lat') || 'NaN');
        const lon = parseFloat(pt.getAttribute('lon') || 'NaN');
        if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
        const ele = parseFloat(pt.querySelector('ele')?.textContent || '0');
        const hrText = pt.getElementsByTagNameNS('*', 'hr')[0]?.textContent;
        const cadText = pt.getElementsByTagNameNS('*', 'cad')[0]?.textContent;
        const time = pt.querySelector('time')?.textContent || undefined;
        return {
          lat,
          lon,
          ele: Number.isNaN(ele) ? 0 : ele,
          hr: hrText ? parseFloat(hrText) : undefined,
          cad: cadText ? parseFloat(cadText) : undefined,
          time
        };
      })
      .filter(Boolean) as TrackPoint[];
  }

  const act = buildActivityFromPoints(points, title, userId, sport, isTcx ? 'tcx' : 'gpx');
  // TCX : calories comptées par la montre, tour par tour
  const kcal = Array.from(doc.querySelectorAll('Lap > Calories')).reduce((t, el) => t + (parseFloat(el.textContent || '') || 0), 0);
  return kcal > 0 ? { ...act, calories: Math.round(kcal) } : act;
}

/** Calculs communs à tous les formats (GPX, TCX, FIT, Strava) : distance, D+/D-, FC, splits, empreinte. */
export function buildActivityFromPoints(
  points: TrackPoint[],
  title: string,
  userId: string,
  sport: SportId,
  source: ActivityRecord['source'],
  eleThresholdM = 0.5 // altimètre/DEM : 0,5 m ; altitude GPS de téléphone, plus bruitée : davantage
): ActivityRecord {
  if (points.length < 2) {
    throw new Error('La trace ne contient pas assez de points GPS exploitables (minimum 2).');
  }

  points = fillAltitudeGaps(points);
  let distanceKm = 0;
  let elevationGainM = 0;
  let elevationLossM = 0;
  let maxEleM = points[0].ele;
  let minEleM = points[0].ele;
  let hrSum = 0;
  let hrCount = 0;
  let maxHr = 0;
  let cadSum = 0;
  let cadCount = 0;
  let powSum = 0;
  let powCount = 0;

  const splits: KmSplit[] = [];
  let splitDist = 0;
  let splitStartTime = points[0].time ? Date.parse(points[0].time) : 0;
  let splitStartEle = points[0].ele;
  let refEle = points[0].ele;
  let pausedMs = 0, splitPausedMs = 0; // pauses de l'enregistreur ALTYO

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (curr.pausedMs) { pausedMs += curr.pausedMs; splitPausedMs += curr.pausedMs; refEle += curr.ele - prev.ele; }
    const segDist = curr.pausedMs ? 0 : haversineKm(prev.lat, prev.lon, curr.lat, curr.lon);
    distanceKm += segDist;
    splitDist += segDist;

    // Seuil cumulé depuis la dernière altitude retenue : un seuil point à point ignorait toute montée
    // régulière enregistrée à 1 point/s (montres) — D+ nul sur un fichier FIT/GPX dense.
    const diff = curr.ele - refEle;
    if (diff > eleThresholdM) {
      elevationGainM += diff;
      refEle = curr.ele;
    } else if (diff < -eleThresholdM) {
      elevationLossM -= diff;
      refEle = curr.ele;
    }

    if (curr.ele > maxEleM) maxEleM = curr.ele;
    if (curr.ele < minEleM) minEleM = curr.ele;

    if (curr.hr) {
      hrSum += curr.hr;
      hrCount++;
      if (curr.hr > maxHr) maxHr = curr.hr;
    }
    if (curr.cad) {
      cadSum += curr.cad;
      cadCount++;
    }
    if (curr.power) {
      powSum += curr.power;
      powCount++;
    }

    if (splitDist >= 1.0 || i === points.length - 1) {
      const currTime = curr.time ? Date.parse(curr.time) : 0;
      const durationSec = splitStartTime && currTime > splitStartTime ? Math.max(0, Math.round((currTime - splitStartTime - splitPausedMs) / 1000)) : 0; // 0 : inconnue
      const paceMinPerKm = splitDist > 0 ? durationSec / 60 / splitDist : 0;
      const elevDiffM = Math.round(curr.ele - splitStartEle);
      // Kilomètre-effort (ITRA/trail: +100m D+ équivaut à +1 km plat)
      const effortDist = splitDist + Math.max(0, elevDiffM) / 100;
      const effortPaceMinPerKm = effortDist > 0 ? durationSec / 60 / effortDist : paceMinPerKm;

      splits.push({
        km: splits.length + 1,
        distanceKm: Math.round(splitDist * 100) / 100,
        durationSec,
        paceMinPerKm: Math.round(paceMinPerKm * 100) / 100,
        elevDiffM,
        effortPaceMinPerKm: Math.round(effortPaceMinPerKm * 100) / 100
      });

      splitDist = 0;
      splitPausedMs = 0;
      splitStartTime = currTime;
      splitStartEle = curr.ele;
    }
  }

  const startTs = points[0].time ? Date.parse(points[0].time) : NaN;
  const endTs = points[points.length - 1].time ? Date.parse(points[points.length - 1].time) : NaN;
  // Fichier sans heures (parcours exporté, tracé dessiné) : 0 = durée inconnue, affichée « indisponible ». Jamais d'allure supposée.
  const durationSec = !Number.isNaN(startTs) && !Number.isNaN(endTs) && endTs > startTs ? Math.max(0, Math.round((endTs - startTs - pausedMs) / 1000)) : 0;

  const date = !Number.isNaN(startTs)
    ? toIso(new Date(startTs)) // jour local : une course partie à minuit n'est pas datée de la veille
    : toIso();

  const avgSpeedKmh = durationSec > 0 ? (distanceKm / (durationSec / 3600)) : 0;
  const avgPaceMinPerKm = durationSec > 0 && distanceKm > 0 ? (durationSec / 60) / distanceKm : undefined;
  const trainingLoad = estimatedLoad(durationSec, elevationGainM);

  return {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId,
    title,
    sport,
    date,
    durationSec,
    distanceKm: Math.round(distanceKm * 100) / 100,
    elevationGainM: Math.round(elevationGainM),
    elevationLossM: Math.round(elevationLossM),
    maxEleM: Math.round(maxEleM),
    minEleM: Math.round(minEleM),
    avgPaceMinPerKm: avgPaceMinPerKm ? Math.round(avgPaceMinPerKm * 100) / 100 : undefined,
    avgSpeedKmh: Math.round(avgSpeedKmh * 10) / 10,
    avgHr: hrCount ? Math.round(hrSum / hrCount) : undefined,
    maxHr: maxHr || undefined,
    avgCadence: cadCount ? Math.round(cadSum / cadCount) : undefined,
    avgPower: powCount ? Math.round(powSum / powCount) : undefined,
    trainingLoad,
    source,
    hash: computeTrackHash(points, Number.isNaN(startTs) ? date : new Date(startTs).toISOString().slice(0, 10)), // jour universel, comme les empreintes déjà enregistrées
    points,
    splits: durationSec > 0 ? splits : [] // temps de passage : rien à montrer sans heures
  };
}

const noClock = (a: ActivityRecord) => !a.startTime && a.points.length >= 2 && !a.points.some((p) => p.time);

/** Fichier sans heures dont personne n'a donné la date : celle qu'il porte est le jour de l'import, pas celui de la sortie. */
export const hasNoDate = (a: ActivityRecord): boolean => a.source !== 'demo' && !a.dateGiven && noClock(a);
export const withDate = (a: ActivityRecord, day: string): ActivityRecord => ({ ...a, date: day, dateGiven: true, hash: computeTrackHash(a.points, day) });
/** Même trace sans heures, quelle que soit la date de l'empreinte. */
export const sameUndatedTrack = (a: ActivityRecord, b: ActivityRecord): boolean => noClock(a) && noClock(b) && a.hash.slice(a.hash.indexOf('_')) === b.hash.slice(b.hash.indexOf('_'));

/**
 * Durée posée par une ancienne version sur un fichier sans heures : 330 s par km, à chaque kilomètre. La trace n'a aucune heure
 * et tous les kilomètres tombent sur cette valeur : une vraie sortie ne peut pas donner ça.
 */
export const hasInventedDuration = (a: ActivityRecord): boolean =>
  a.durationSec > 0 && noClock(a) &&
  a.splits.length > 0 && a.splits.every((s) => Math.abs(s.durationSec - s.distanceKm * 330) <= 3) &&
  Math.abs(a.durationSec - a.splits.reduce((t, s) => t + s.durationSec, 0)) <= 1;

/** La même sortie, durée inconnue : tout ce qui en découlait (allure, vitesse, charge, temps de passage) part avec elle. */
export const withoutDuration = (a: ActivityRecord): ActivityRecord => ({ ...a, durationSec: 0, avgSpeedKmh: 0, avgPaceMinPerKm: undefined, trainingLoad: 0, splits: [] });


/**
 * Calories de la montre, ou rien. Une ancienne version en calculait (62 par km et 0,4 par m de montée) et les montrait comme mesurées :
 * on les reconnaît à la formule, sur les chiffres de la sortie ou sur ceux de sa trace (remplacés depuis par ceux de la montre).
 */
export function measuredCalories(a: ActivityRecord): number | undefined {
  if (!a.calories) return undefined;
  const invented = (t: { distanceKm: number; elevationGainM: number }) => Math.abs(a.calories! - (t.distanceKm * 62 + t.elevationGainM * 0.4)) <= 1.1;
  return invented(a) || (a.points.length >= 2 && invented(buildActivityFromPoints(a.points, '', a.userId, a.sport, a.source))) ? undefined : a.calories;
}

/** Chiffres calculés par la montre (ou Strava) pour la séance : ils remplacent ceux recalculés depuis la trace. */
export interface WatchSummary {
  distanceKm?: number;
  durationSec?: number; // temps chrono, pauses exclues
  elevationGainM?: number;
  elevationLossM?: number;
  avgHr?: number;
  maxHr?: number;
  avgCadence?: number;
  avgPower?: number;
  calories?: number;
  trainingEffect?: number;
  anaerobicTrainingEffect?: number;
}

export function applyWatchSummary(act: ActivityRecord, s: WatchSummary): ActivityRecord {
  const r: any = { ...act };
  for (const [k, v] of Object.entries(s)) if (typeof v === 'number' && Number.isFinite(v) && v > 0) r[k] = v;
  r.distanceKm = Math.round(r.distanceKm * 100) / 100;
  r.durationSec = Math.round(r.durationSec);
  r.elevationGainM = Math.round(r.elevationGainM);
  r.elevationLossM = Math.round(r.elevationLossM);
  for (const k of ['avgHr', 'maxHr', 'avgCadence', 'avgPower', 'calories']) if (r[k] != null) r[k] = Math.round(r[k]);
  r.avgSpeedKmh = r.durationSec > 0 ? Math.round((r.distanceKm / (r.durationSec / 3600)) * 10) / 10 : 0;
  r.avgPaceMinPerKm = r.distanceKm > 0 ? Math.round((r.durationSec / 60 / r.distanceKm) * 100) / 100 : undefined;
  r.trainingLoad = estimatedLoad(r.durationSec, r.elevationGainM);
  return r;
}

export async function parseActivityFile(
  content: string,
  fileName: string,
  userId: string,
  sport: SportId = 'trail'
): Promise<ActivityRecord | null> {
  try {
    const cleanTitle = fileName.replace(/\.(gpx|tcx|xml)$/i, '');
    return parseActivityXml(content, cleanTitle, userId, sport);
  } catch {
    return null;
  }
}
