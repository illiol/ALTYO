import { ActivityRecord } from '../types/altyo';

const START_TOLERANCE_MS = 2 * 60 * 1000;
const DISTANCE_TOLERANCE = 0.05;

export const activityStart = (a: ActivityRecord): string | undefined => a.points[0]?.time ?? a.startTime;

/** Départ à ±2 min et distance à ±5 %. */
export function sameOuting(startA: string, kmA: number, startB: string, kmB: number): boolean {
  if (!(Math.abs(Date.parse(startA) - Date.parse(startB)) <= START_TOLERANCE_MS)) return false;
  const maxDist = Math.max(kmA, kmB);
  return maxDist <= 0.1 || Math.abs(kmA - kmB) / maxDist <= DISTANCE_TOLERANCE;
}

/**
 * Même sortie enregistrée par deux sources (GPX montre + Strava, etc.) :
 * départ à ±2 min et distance à ±5 %. Le sport n'est exigé identique que si l'une des deux n'a pas de trace GPS,
 * car le sport d'un GPX est deviné (sport principal du profil) et peut différer de celui de Strava.
 */
export function isSameActivity(a: ActivityRecord, b: ActivityRecord): boolean {
  const sa = activityStart(a), sb = activityStart(b);
  // Sans heure de départ, seule l'empreinte V4.6 est utilisable. Avec, elle ne suffit pas :
  // elle ignore l'heure (deux boucles identiques le même jour avaient la même empreinte).
  if (!sa || !sb || Number.isNaN(Date.parse(sa)) || Number.isNaN(Date.parse(sb))) return a.hash === b.hash;
  if (!sameOuting(sa, a.distanceKm, sb, b.distanceKm)) return false;
  return a.sport === b.sport || (a.points.length > 1 && b.points.length > 1);
}

export interface MergeResult {
  activities: ActivityRecord[]; // liste complète après fusion, triée du plus récent au plus ancien
  added: ActivityRecord[]; // nouvelles activités
  replaced: { old: ActivityRecord; by: ActivityRecord }[]; // doublon dont la nouvelle trace est plus dense
  duplicates: number; // doublons ignorés + remplacés
}

/** Fusionne `incoming` dans `existing` en gardant, pour chaque doublon, la trace la plus dense (id d'origine conservé). */
export function mergeActivities(existing: ActivityRecord[], incoming: ActivityRecord[]): MergeResult {
  const activities = [...existing];
  const added: ActivityRecord[] = [];
  const replaced: MergeResult['replaced'] = [];
  let duplicates = 0;

  for (const act of incoming) {
    const idx = activities.findIndex((e) => isSameActivity(e, act));
    if (idx === -1) {
      activities.push(act);
      added.push(act);
      continue;
    }
    duplicates++;
    const old = activities[idx];
    if (act.points.length > old.points.length) {
      const by = { ...act, id: old.id };
      activities[idx] = by;
      const addedIdx = added.indexOf(old);
      const prevReplace = replaced.find((r) => r.by === old);
      if (addedIdx >= 0) added[addedIdx] = by;
      else if (prevReplace) prevReplace.by = by;
      else replaced.push({ old, by });
    }
  }

  activities.sort((a, b) => b.date.localeCompare(a.date));
  return { activities, added, replaced, duplicates };
}
