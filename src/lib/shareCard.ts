// Carte de partage « maquette » : modèle (pur, testé) et dessin 2D des surimpressions (en-tête, repères, bandeau, profil).
// Le relief 3D vient de la carte MapLibre ; ce fichier ne dessine que par-dessus.
import { knownGain } from './elevation';
import type { ActivityRecord } from '../types/altyo';
import type { GuideRoute } from './guide';
import { POI_COLOR, type PointOfInterest } from './mapLayers';
import { haversineKm } from './gpxParser';
import { decimateTrackPoints } from './replay3d';
import { PLAN_SPORTS, estimateDurationSec, typicalPlanSpeed } from './routePlanner';
import { formatClock, formatDuration, formatNumber } from './format';

export type ShareMode = 'PLANNED' | 'COMPLETED';
type LngLat = [number, number];
export interface ShareSource {
  mode: ShareMode;
  name: string;
  route: LngLat[];
  profile: { km: number; ele: number }[] | null;
  distanceKm: number;
  gainM: number | null;
  maxEleM: number | null;
  summit: LngLat | null;
  startEleM: number | null;
  timeValue: string; // « 02:41:10 », « ≈ 4 h 10 » ou « indisponible »
}
export interface OverlayModel { kind: 'PARCOURS' | 'SORTIE'; name: string; distance: string; gain: string; timeLabel: string; timeValue: string; profile: { km: number; ele: number }[] | null; maxLabel: string | null; attribution: string }
export interface Pin { x: number; y: number; color: string; label?: string; tri?: boolean } // x, y : 0..1 dans le cadre

export const fmtInt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const fmtKm = (n: number) => formatNumber(n, 1, 1);

export const defaultSport = (activities: ActivityRecord[]): string => {
  const c: Record<string, number> = {};
  for (const a of activities.filter((x) => x.points.length >= 2).slice(0, 10)) c[a.sport] = (c[a.sport] ?? 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'trail';
};

/** Retire le départ et l'arrivée sur `radiusM` mètres (vie privée) ; null si le tracé devient trop court. */
export function trimEnds(line: LngLat[], radiusM: number): LngLat[] | null {
  const d = (a: LngLat, b: LngLat) => haversineKm(a[1], a[0], b[1], b[0]) * 1000;
  const s = line[0], e = line[line.length - 1];
  let i = 0; while (i < line.length && d(s, line[i]) < radiusM) i++;
  let j = line.length - 1; while (j >= 0 && d(e, line[j]) < radiusM) j--;
  return j - i >= 1 ? line.slice(i, j + 1) : null;
}

/** Points remarquables à moins de `maxM` mètres du tracé, les plus proches d'abord (la carte reste lisible). */
export function poisNearRoute(pois: PointOfInterest[], line: LngLat[], maxM = 400, limit = 6): PointOfInterest[] {
  const step = Math.max(1, Math.floor(line.length / 400));
  return pois.map((p) => { let m = Infinity; for (let i = 0; i < line.length; i += step) m = Math.min(m, haversineKm(p.lat, p.lon, line[i][1], line[i][0]) * 1000); return { p, m }; })
    .filter((x) => x.m <= maxM).sort((a, b) => a.m - b.m).slice(0, limit).map((x) => x.p);
}

function pointAtFraction(line: LngLat[], f: number): LngLat {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + haversineKm(line[i - 1][1], line[i - 1][0], line[i][1], line[i][0]));
  const t = cum[cum.length - 1] * f;
  return line[Math.max(0, cum.findIndex((c) => c >= t))];
}

export function shareFromActivity(a: ActivityRecord): ShareSource | null {
  if (a.points.length < 2) return null;
  const pts = decimateTrackPoints(a.points, 1200);
  let km = 0;
  const profile = pts.map((p, i) => { if (i) km += haversineKm(pts[i - 1].lat, pts[i - 1].lon, p.lat, p.lon); return { km, ele: p.ele }; });
  const hasEle = a.maxEleM > 0 && a.maxEleM !== a.minEleM;
  const hi = pts.reduce((b, p, i) => (p.ele > pts[b].ele ? i : b), 0);
  return {
    mode: 'COMPLETED', name: a.title, route: pts.map((p) => [p.lon, p.lat] as LngLat), profile: hasEle ? profile : null,
    distanceKm: a.distanceKm, gainM: knownGain(a), maxEleM: hasEle ? a.maxEleM : null,
    summit: hasEle ? [pts[hi].lon, pts[hi].lat] : null, startEleM: hasEle ? pts[0].ele : null, timeValue: a.durationSec > 0 ? formatClock(a.durationSec) : 'indisponible'
  };
}
/** `durSec` : durée déjà estimée par l'écran appelant (undefined : estimée ici d'après votre sport le plus fréquent, même méthode que la fiche Navigation). */
export function shareFromGuide(g: GuideRoute, profile: { km: number; ele: number }[] | null, activities: ActivityRecord[], durSec?: number | null): ShareSource | null {
  if (g.line.length < 2) return null;
  const hi = profile?.length ? profile.reduce((b, p) => (p.ele > b.ele ? p : b), profile[0]) : null;
  const sport = PLAN_SPORTS.find((p) => p.id === defaultSport(activities)) ?? PLAN_SPORTS[0];
  const est = durSec !== undefined ? durSec : estimateDurationSec({ distanceKm: g.distanceKm, gainM: g.gainM, lossM: null }, sport, typicalPlanSpeed(activities, sport));
  return {
    mode: 'PLANNED', name: g.name, route: g.line, profile: profile?.length ? profile : null, distanceKm: g.distanceKm, gainM: g.gainM,
    maxEleM: hi ? hi.ele : null, summit: hi ? pointAtFraction(g.line, hi.km / Math.max(0.001, profile![profile!.length - 1].km)) : null,
    startEleM: profile?.length ? profile[0].ele : null, timeValue: est != null ? `≈ ${formatDuration(est)}` : 'indisponible'
  };
}

export const SHARE_W = 1080;
export const poiPinColor = (p: PointOfInterest) => POI_COLOR[p.type];

// ---- dessin -------------------------------------------------------------------------------------------------------
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const BLUE = [37, 99, 235], CORAL = [249, 115, 22];
const mix = (t: number) => `rgb(${BLUE.map((b, i) => Math.round(b + (CORAL[i] - b) * t)).join(',')})`;
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function fitText(c: CanvasRenderingContext2D, text: string, maxW: number) {
  if (c.measureText(text).width <= maxW) return text;
  let t = text; while (t.length > 1 && c.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}
const spacing = (c: CanvasRenderingContext2D, px: number) => { (c as any).letterSpacing = `${px}px`; };

/** Dessine en-tête, repères, bandeau et profil sur un canvas de `w` × `h` pixels (l'image de la carte est déjà dessous). */
export function drawShareOverlay(c: CanvasRenderingContext2D, w: number, h: number, m: OverlayModel, pins: Pin[]) {
  const k = w / SHARE_W, H = h / k;
  c.save(); c.scale(k, k); c.textBaseline = 'alphabetic';

  const g = c.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, 'rgba(239,236,230,0.95)'); g.addColorStop(1, 'rgba(239,236,230,0)');
  c.fillStyle = g; c.fillRect(0, 0, SHARE_W, 300);
  c.textAlign = 'center'; spacing(c, 6); c.fillStyle = '#2563EB'; c.font = `700 30px ${SANS}`; c.fillText(`ALTYO • ${m.kind}`, 540, 88);
  spacing(c, 1); c.fillStyle = '#1F2937'; c.font = `800 54px ${SANS}`; c.fillText(fitText(c, m.name.toUpperCase(), 960), 540, 158);

  for (const p of pins) {
    const x = p.x * SHARE_W, y = p.y * H;
    if (x < -40 || x > SHARE_W + 40 || y < -40 || y > H + 40) continue;
    c.beginPath(); c.arc(x, y, p.tri ? 19 : 15, 0, Math.PI * 2); c.fillStyle = p.color; c.fill(); c.lineWidth = 5; c.strokeStyle = '#FFFFFF'; c.stroke();
    if (p.tri) { c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 9, y + 7); c.lineTo(x - 9, y + 7); c.closePath(); c.fillStyle = '#FFFFFF'; c.fill(); }
    if (p.label) {
      c.font = `600 26px ${SANS}`; c.textAlign = 'center';
      const t = fitText(c, p.label, 320), tw = c.measureText(t).width + 36;
      const bx = Math.min(Math.max(x - tw / 2, 20), SHARE_W - 20 - tw), by = y - 24 - 46;
      rr(c, bx, by, tw, 46, 23); c.fillStyle = 'rgba(255,255,255,0.93)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(15,23,42,0.14)'; c.stroke();
      c.fillStyle = '#0F172A'; c.fillText(t, bx + tw / 2, by + 32);
    }
  }

  const cx = 40, cw = 1000, ch = 330, cy = H - 70 - ch;
  rr(c, cx, cy, cw, ch, 56); c.fillStyle = 'rgba(18,22,29,0.9)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.15)'; c.stroke();
  c.textAlign = 'left'; spacing(c, 8); c.fillStyle = '#FFFFFF'; c.font = `800 38px ${SANS}`; c.fillText('ALTYO', cx + 44, cy + 72);
  if (m.maxLabel) { c.textAlign = 'right'; spacing(c, 0); c.font = `600 26px ${MONO}`; c.fillStyle = '#CBD5E1'; c.fillText(m.maxLabel, cx + cw - 44, cy + 72); }
  const cols: [string, string][] = [['DISTANCE', m.distance], ['DÉNIVELÉ', m.gain], [m.timeLabel, m.timeValue]];
  cols.forEach(([label, value], i) => {
    const x = cx + 44 + i * 304;
    c.textAlign = 'left'; spacing(c, 2); c.font = `600 22px ${SANS}`; c.fillStyle = '#94A3B8'; c.fillText(label, x, cy + 130);
    spacing(c, 0); let size = 46; c.font = `700 ${size}px ${MONO}`;
    while (size > 26 && c.measureText(value).width > 290) { size -= 2; c.font = `700 ${size}px ${MONO}`; }
    c.fillStyle = '#FFFFFF'; c.fillText(value, x, cy + 186);
  });
  const pr = m.profile;
  if (pr && pr.length > 1) {
    const px = cx + 44, pw = cw - 88, py = cy + 218, ph = 78;
    const lo = Math.min(...pr.map((p) => p.ele)), hiE = Math.max(...pr.map((p) => p.ele)), kmMax = Math.max(0.001, pr[pr.length - 1].km);
    const X = (p: { km: number }) => px + (p.km / kmMax) * pw, Y = (p: { ele: number }) => py + ph - ((p.ele - lo) / Math.max(1, hiE - lo)) * ph;
    const fill = c.createLinearGradient(0, py, 0, py + ph); fill.addColorStop(0, 'rgba(37,99,235,0.35)'); fill.addColorStop(1, 'rgba(37,99,235,0)');
    c.beginPath(); c.moveTo(X(pr[0]), py + ph); pr.forEach((p) => c.lineTo(X(p), Y(p))); c.lineTo(X(pr[pr.length - 1]), py + ph); c.closePath(); c.fillStyle = fill; c.fill();
    c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 1; i < pr.length; i++) {
      c.beginPath(); c.moveTo(X(pr[i - 1]), Y(pr[i - 1])); c.lineTo(X(pr[i]), Y(pr[i]));
      c.strokeStyle = mix(Math.pow(Math.max(0, ((pr[i].ele - lo) / Math.max(1, hiE - lo))), 2)); c.stroke();
    }
  } else {
    c.textAlign = 'left'; c.font = `500 24px ${SANS}`; c.fillStyle = '#94A3B8'; c.fillText('Profil d’altitude indisponible', cx + 44, cy + 262);
  }

  c.textAlign = 'center'; spacing(c, 0); c.font = `500 22px ${SANS}`; c.lineWidth = 5; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,255,255,0.85)'; c.strokeText(m.attribution, 540, H - 26); c.fillStyle = 'rgba(31,41,55,0.85)'; c.fillText(m.attribution, 540, H - 26);
  c.restore();
}

/** Plus grand côté de canvas WebGL que l'appareil accepte (rendu et texture) ; 4096 par prudence si la mesure est impossible. */
export function glMaxSide(): number {
  try {
    const gl = document.createElement('canvas').getContext('webgl') as WebGLRenderingContext | null;
    if (!gl) return 4096;
    const v = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
    return Number.isFinite(v) && v > 0 ? v : 4096;
  } catch { return 4096; }
}
/** Ratio de pixels voulu, réduit si le plus grand côté de l'image dépasserait ce que l'appareil sait dessiner. */
export const safePixelRatio = (wanted: number, cssW: number, cssH: number, maxSide: number) => Math.min(wanted, maxSide / Math.max(cssW, cssH));
