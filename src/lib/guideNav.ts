import type { ActivityRecord } from '../types/altyo';

/** Index d'un parcours de guidage : distances cumulées (m) le long de la ligne [lon, lat]. */
export interface RouteIndex { line: [number, number][]; cum: number[]; totalM: number }

export const M_LAT = 111195; // mètres par degré, même sphère (R = 6371 km) que haversineKm
export const mLon = (lat: number) => M_LAT * Math.cos((lat * Math.PI) / 180);

export function buildRouteIndex(line: [number, number][]): RouteIndex {
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    const dx = (line[i][0] - line[i - 1][0]) * mLon(line[i][1]);
    const dy = (line[i][1] - line[i - 1][1]) * M_LAT;
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  return { line, cum, totalM: cum[cum.length - 1] ?? 0 };
}

export interface RouteFix {
  /** Distance entre la position et le parcours (m). */
  offRouteM: number;
  /** Distance parcourue le long du parcours jusqu'au point le plus proche (m). */
  alongM: number;
  remainingM: number;
  progress: number; // 0 → 1
  /** Point du parcours le plus proche : où il faut aller pour le rejoindre. */
  nearLat: number;
  nearLon: number;
}

/**
 * Point du parcours le plus proche de la position. Sur un parcours qui repasse au même endroit (boucle, aller-retour),
 * plusieurs points sont presque aussi proches : on garde celui le plus proche de l'avancement précédent (`hintAlongM`).
 */
export function locateOnRoute(idx: RouteIndex, lat: number, lon: number, hintAlongM?: number): RouteFix | null {
  if (idx.line.length < 2) return null;
  const kx = mLon(lat);
  const cands: { d: number; along: number; lat: number; lon: number }[] = [];
  for (let i = 1; i < idx.line.length; i++) {
    const ax = (idx.line[i - 1][0] - lon) * kx, ay = (idx.line[i - 1][1] - lat) * M_LAT;
    const bx = (idx.line[i][0] - lon) * kx, by = (idx.line[i][1] - lat) * M_LAT;
    const vx = bx - ax, vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2));
    cands.push({ d: Math.hypot(ax + t * vx, ay + t * vy), along: idx.cum[i - 1] + t * (idx.cum[i] - idx.cum[i - 1]), lat: lat + (ay + t * vy) / M_LAT, lon: lon + (ax + t * vx) / kx });
  }
  const best = cands.reduce((a, b) => (b.d < a.d ? b : a));
  let pick = best;
  if (hintAlongM !== undefined) {
    const near = cands.filter((c) => c.d <= best.d + 30);
    pick = near.reduce((a, b) => (Math.abs(b.along - hintAlongM) < Math.abs(a.along - hintAlongM) ? b : a));
  }
  return { offRouteM: Math.round(pick.d), alongM: Math.round(pick.along), remainingM: Math.max(0, Math.round(idx.totalM - pick.along)), progress: idx.totalM > 0 ? Math.min(1, pick.along / idx.totalM) : 0, nearLat: pick.lat, nearLon: pick.lon };
}

/** Hors tracé : au-delà de 50 m, ou de 1,5 fois la précision du GPS quand elle est mauvaise. */
export const isOffRoute = (offRouteM: number, accuracyM?: number | null) => offRouteM > Math.max(50, (accuracyM ?? 0) * 1.5);

/** Vitesse habituelle : médiane des 5 dernières sorties du même sport (km/h) ; absente sans historique, jamais inventée. */
export function typicalSpeedKmh(activities: ActivityRecord[], sport: string): number | undefined {
  const v = activities.filter((a) => a.sport === sport && a.distanceKm >= 1 && a.avgSpeedKmh > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((a) => a.avgSpeedKmh).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : undefined;
}

export const etaOf = (remainingM: number, speedKmh: number | undefined, now = Date.now()): Date | undefined =>
  speedKmh && speedKmh > 0 ? new Date(now + (remainingM / 1000 / speedKmh) * 3600000) : undefined;

/** Distance (m) entre deux positions proches. */
export const distM = (lat1: number, lon1: number, lat2: number, lon2: number) => Math.hypot((lon2 - lon1) * mLon((lat1 + lat2) / 2), (lat2 - lat1) * M_LAT);

/** Cap de A vers B en degrés : 0 = nord, 90 = est. */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dx = (lon2 - lon1) * mLon((lat1 + lat2) / 2), dy = (lat2 - lat1) * M_LAT;
  return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
}

const CARDINALS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export const cardinal = (deg: number) => CARDINALS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** « vers l'ouest », « vers le nord » */
export const towards = (deg: number) => { const c = cardinal(deg); return `vers ${/^[eo]/.test(c) ? 'l’' : 'le '}${c}`; };

/** Montée et descente restantes d'après le profil du parcours, à partir du kilomètre `alongKm` ; null sans profil. */
export function remainingElevation(profile: { km: number; ele: number }[] | null | undefined, alongKm: number): { gainM: number; lossM: number } | null {
  if (!profile || profile.length < 2) return null;
  let gain = 0, loss = 0;
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1], b = profile[i];
    if (b.km <= alongKm) continue;
    const share = a.km >= alongKm ? 1 : (b.km - alongKm) / (b.km - a.km); // segment entamé : au prorata
    const d = (b.ele - a.ele) * share;
    if (d > 0) gain += d; else loss -= d;
  }
  return { gainM: Math.round(gain), lossM: Math.round(loss) };
}

export interface NearPoi { id: string; name: string; type: string; lat: number; lon: number }
/**
 * Point d'intérêt à signaler : à moins de `radiusM` de vous, à moins de `routeM` du parcours et pas déjà dépassé.
 * Les points sans rapport avec le parcours (autre vallée, autre versant) ne déclenchent rien.
 */
export function nextPoi<T extends NearPoi>(pois: T[], idx: RouteIndex, lat: number, lon: number, alongM: number, radiusM = 300, routeM = 150): { poi: T; distM: number } | null {
  let best: { poi: T; distM: number } | null = null;
  for (const p of pois) {
    const d = distM(lat, lon, p.lat, p.lon);
    if (d > radiusM || (best && d >= best.distM)) continue;
    const r = locateOnRoute(idx, p.lat, p.lon);
    if (!r || r.offRouteM > routeM || r.alongM < alongM - 50) continue;
    best = { poi: p, distM: Math.round(d) };
  }
  return best;
}
