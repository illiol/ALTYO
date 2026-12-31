// Planificateur de parcours : l'utilisateur pose des points, reliés par les chemins de l'IGN (pathSnap.ts) ou en ligne droite. L'altitude vient du relevé du fond de carte (tuiles Terrarium), le temps de vos propres sorties.
import { fetchWithin } from './fetchWithin';
import type { ActivityRecord } from '../types/altyo';
import { analyseRoute, cumulativeM } from '../domain/targetRace';
import { M_LAT, mLon } from './guideNav';

export type LonLat = [number, number];
export interface PlanSport { id: string; label: string; effort: boolean }
/** `effort` : sports où le dénivelé compte dans le temps (kilomètre-effort = distance + D+/100). Vélo : vitesse sur la distance seule. */
export const PLAN_SPORTS: PlanSport[] = [
  { id: 'trail', label: 'Trail', effort: true },
  { id: 'hiking', label: 'Randonnée', effort: true },
  { id: 'road_cycling', label: 'Vélo', effort: false },
  { id: 'ski_touring', label: 'Ski de rando', effort: true }
];


/** Densifie les segments droits tous les `stepM` mètres (au moins 2 points). */
export function resample(pts: LonLat[], stepM: number): LonLat[] {
  if (pts.length < 2) return pts.slice();
  const out: LonLat[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const len = Math.hypot((x1 - x0) * mLon(y1), (y1 - y0) * M_LAT);
    const n = Math.max(1, Math.round(len / stepM));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}

/** Altitude (m) d'un pixel de tuile Terrarium. */
export const decodeTerrarium = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

/** Tuiles d'altitude (Terrarium), communes au relief 3D, au planificateur et aux zones hors ligne. */
export const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const DEM_ZMAX = 14; // au-delà, la carte agrandit ces tuiles
export const TERRARIUM_Z = 12;
export function tilePixel(lat: number, lon: number, z = TERRARIUM_Z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const tx = Math.floor(x), ty = Math.floor(y);
  return { tx, ty, px: Math.min(255, Math.floor((x - tx) * 256)), py: Math.min(255, Math.floor((y - ty) * 256)) };
}

const tiles = new Map<string, Promise<Uint8ClampedArray | null>>();
async function loadTile(z: number, x: number, y: number): Promise<Uint8ClampedArray | null> {
  const key = `${z}/${x}/${y}`;
  if (!tiles.has(key)) {
    tiles.set(key, (async () => {
      try {
        const res = await fetchWithin(20_000, DEM_URL.replace('{z}/{x}/{y}', key));
        if (!res.ok) return null;
        const bmp = await createImageBitmap(await res.blob());
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, 256, 256).data;
      } catch { tiles.delete(key); return null; } // réseau coupé ou trop lent : redemandée au prochain calcul
    })());
  }
  return tiles.get(key)!;
}

/** Altitudes du relevé du fond de carte ; null si une tuile manque (réseau coupé) : on ne devine pas. */
export async function fetchElevations(pts: LonLat[]): Promise<(number | null)[]> {
  return Promise.all(pts.map(async ([lon, lat]) => {
    const { tx, ty, px, py } = tilePixel(lat, lon);
    const d = await loadTile(TERRARIUM_Z, tx, ty);
    if (!d) return null;
    const i = (py * 256 + px) * 4;
    return Math.round(decodeTerrarium(d[i], d[i + 1], d[i + 2]));
  }));
}

export interface PlanStats { distanceKm: number; gainM: number | null; lossM: number | null }
/** Distance, D+ et D− du tracé ; D+/D− `null` si l'altitude manque. Même calcul que pour un parcours importé (cohérence avec le guidage). */
export function planStats(line: LonLat[], eles: (number | null)[]): PlanStats {
  const pts = line.map(([lon, lat], i) => ({ lat, lon, ele: eles[i] ?? null }));
  if (pts.length < 2) return { distanceKm: 0, gainM: null, lossM: null };
  const r = analyseRoute({ name: 'plan', points: pts, waypoints: [] });
  const dist = cumulativeM(pts)[pts.length - 1] / 1000;
  return { distanceKm: Math.round(dist * 100) / 100, gainM: r.gainM, lossM: r.lossM };
}

/** Allure habituelle sur vos 5 dernières sorties du sport (médiane) ; effort : km-effort/h, sinon km/h. Absente sans historique. */
export function typicalPlanSpeed(activities: ActivityRecord[], sport: PlanSport): number | undefined {
  const v = activities
    .filter((a) => a.sport === sport.id && a.distanceKm >= 1 && a.durationSec > 0)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
    .map((a) => ((a.distanceKm + (sport.effort ? (a.elevationGainM ?? 0) / 100 : 0)) / a.durationSec) * 3600)
    .sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : undefined;
}

/** Durée estimée (s) ; null si l'allure ou (pour les sports d'effort) le dénivelé est inconnu. */
export function estimateDurationSec(stats: PlanStats, sport: PlanSport, speed: number | undefined): number | null {
  if (!speed || stats.distanceKm <= 0) return null;
  if (sport.effort && stats.gainM === null) return null;
  return Math.round(((stats.distanceKm + (sport.effort ? (stats.gainM ?? 0) / 100 : 0)) / speed) * 3600);
}

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
export function toGpx(name: string, line: LonLat[], eles: (number | null)[]): string {
  const pts = line.map(([lon, lat], i) => `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${eles[i] != null ? `<ele>${eles[i]}</ele>` : ''}</trkpt>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ALTYO" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(name)}</name><trkseg>${pts}</trkseg></trk></gpx>`;
}

/** Pas de rééchantillonnage : 50 m, élargi pour rester sous ~700 points (limite de stockage d'un guide : 800). */
export const stepFor = (pts: LonLat[]) => {
  const total = pts.slice(1).reduce((t, p, i) => t + Math.hypot((p[0] - pts[i][0]) * mLon(p[1]), (p[1] - pts[i][1]) * M_LAT), 0);
  return Math.max(50, Math.round(total / 700));
};
