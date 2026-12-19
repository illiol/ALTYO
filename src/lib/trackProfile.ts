import type { TrackPoint } from '../types/altyo';
import { decimateTrackPoints } from './replay3d';
import { haversineKm } from './gpxParser';

export interface TrackProfile {
  path: string; // tracé projeté dans w × h
  xy: [number, number][]; // position de chaque point sur ce dessin
  km: number[]; // distance cumulée
  ele: number[];
  hasEle: boolean; // faux si l'altitude est absente ou constante : on affiche « indisponible », jamais une valeur inventée
  slopePct: (i: number) => number | null;
}

/** Tracé + profil d'altitude alignés point par point, pour relier un curseur à la carte. */
export function trackProfile(points: TrackPoint[], w = 320, h = 200, pad = 12, n = 120): TrackProfile | null {
  const pts = decimateTrackPoints(points, n).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (pts.length < 2) return null;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of pts) { minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat); minLon = Math.min(minLon, p.lon); maxLon = Math.max(maxLon, p.lon); }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const dx = (maxLon - minLon) * k, dy = maxLat - minLat;
  if (dx === 0 && dy === 0) return null;
  const scale = Math.min(dx > 0 ? (w - 2 * pad) / dx : Infinity, dy > 0 ? (h - 2 * pad) / dy : Infinity);
  const ox = (w - dx * scale) / 2, oy = (h - dy * scale) / 2;
  const xy = pts.map((p) => [ox + (p.lon - minLon) * k * scale, oy + (maxLat - p.lat) * scale] as [number, number]);
  const km: number[] = [0];
  for (let i = 1; i < pts.length; i++) km.push(km[i - 1] + haversineKm(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon));
  const ele = pts.map((p) => (Number.isFinite(p.ele) ? p.ele : 0));
  const hasEle = Math.max(...ele) - Math.min(...ele) > 0;
  const slopePct = (i: number) => {
    const a = Math.max(0, i - 2), b = Math.min(pts.length - 1, i + 2);
    const d = (km[b] - km[a]) * 1000;
    return hasEle && d > 0 ? ((ele[b] - ele[a]) / d) * 100 : null;
  };
  return { path: xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), xy, km, ele, hasEle, slopePct };
}
