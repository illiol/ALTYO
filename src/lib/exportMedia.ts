// Export média vertical 9:16 : image (PNG) et vidéo animée de la trace, sans fond de carte (légère, sans licence de fonds de
// carte à respecter, et aucun lieu n'apparaît hors du tracé). Option de masquage de la vie privée : tous les points à moins de
// R mètres du départ ou de l'arrivée sont retirés AVANT le dessin, et les bornes du cadrage ne tiennent compte que des points
// conservés. Le calcul (masquage, projection, dessin) est pur et testé ; l'enregistrement vidéo dépend du navigateur de
// l'appareil (MediaRecorder). Testé par src/tests/exportMedia.test.ts.
import { knownGain } from './elevation';
import type { ActivityRecord } from '../types/altyo';
import { haversineKm } from './gpxParser';
import { decimateTrackPoints } from './replay3d';
import { formatDuration, formatNumber } from './format';

export const W = 720;
export const H = 1280; // 9:16
export const MASK_CHOICES_M = [100, 300, 500, 1000];

export interface ProjPoint { x: number; y: number; ele: number; cumKm: number }
export interface ExportModel {
  segments: ProjPoint[][]; // plusieurs segments si le tracé repasse par une zone masquée
  totalKm: number;         // longueur du tracé conservé
  stats: { distanceKm: number; gainM: number | null; durationSec: number };
  sportLabel: string;
  date: string;
  maskRadiusM: number | null;
}

const AREA = { x: 48, y: 180, w: 624, h: 640 };
const PROFILE = { x: 48, y: 1040, w: 624, h: 150 };

/** Retire les points à moins de `radiusM` du départ et de l'arrivée ; coupe le tracé là où des points ont été retirés.
 *  Départ et arrivée sont ceux de la séance d'origine (`first`, `last`), même si `points` a été décimé. */
export function maskTrack<T extends { lat: number; lon: number }>(
  points: T[], radiusM: number | null, first = points[0], last = points[points.length - 1]
): T[][] {
  if (points.length < 2) return [];
  if (!radiusM) return [points];
  const segs: T[][] = [];
  let cur: T[] = [];
  for (const p of points) {
    const hidden = haversineKm(first.lat, first.lon, p.lat, p.lon) * 1000 < radiusM || haversineKm(last.lat, last.lon, p.lat, p.lon) * 1000 < radiusM;
    if (hidden) { if (cur.length) segs.push(cur); cur = []; } else cur.push(p);
  }
  if (cur.length) segs.push(cur);
  return segs.filter((s) => s.length >= 2);
}

export function buildExportModel(a: ActivityRecord, opts: { maskRadiusM: number | null; sportLabel: string }): ExportModel | { error: string } {
  if (a.points.length < 2) return { error: 'Cette séance n’a pas de trace GPS : rien à dessiner.' };
  const first = a.points[0], last = a.points[a.points.length - 1];
  const segs = maskTrack(decimateTrackPoints(a.points, 3000), opts.maskRadiusM, first, last);
  if (!segs.length) return { error: 'Trace trop courte pour masquer le départ et l’arrivée : choisis un rayon plus petit ou désactive le masquage.' };

  // projection plane (équirectangulaire), cadrée sur les seuls points conservés
  const flat = segs.flat();
  const lat0 = flat.reduce((s, p) => s + p.lat, 0) / flat.length, k = Math.cos((lat0 * Math.PI) / 180);
  const xs = flat.map((p) => p.lon * k), ys = flat.map((p) => -p.lat);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const spanX = Math.max(1e-9, Math.max(...xs) - minX), spanY = Math.max(1e-9, Math.max(...ys) - minY);
  const scale = Math.min(AREA.w / spanX, AREA.h / spanY);
  const offX = AREA.x + (AREA.w - spanX * scale) / 2, offY = AREA.y + (AREA.h - spanY * scale) / 2;

  let cum = 0;
  const segments = segs.map((s) =>
    s.map((p, i) => {
      if (i > 0) cum += haversineKm(s[i - 1].lat, s[i - 1].lon, p.lat, p.lon);
      return { x: offX + (p.lon * k - minX) * scale, y: offY + (-p.lat - minY) * scale, ele: p.ele, cumKm: cum };
    })
  );
  return {
    segments, totalKm: cum,
    stats: { distanceKm: a.distanceKm, gainM: knownGain(a), durationSec: a.durationSec },
    sportLabel: opts.sportLabel, date: a.date.slice(0, 10), maskRadiusM: opts.maskRadiusM
  };
}

// --- Dessin ---------------------------------------------------------------------------------------------------------

export type Ctx = Pick<CanvasRenderingContext2D, 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'font' | 'textAlign' | 'fillRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'arc' | 'fill' | 'fillText'>;

export const ACCENT = '#00D2FF'; // cyan de la charte ALTYO

/** Dessine une image : `progress` de 0 à 1 = part du tracé conservé déjà parcourue. */
export function drawFrame(ctx: Ctx, m: ExportModel, progress: number) {
  const p = Math.min(1, Math.max(0, progress));
  ctx.fillStyle = '#0B1120';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('ALTYO', 48, 100);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '26px sans-serif';
  ctx.fillText(`${m.sportLabel} · ${new Date(m.date).toLocaleDateString('fr-FR')}`, 48, 148);

  // tracé : fond gris puis partie parcourue en accent
  const limit = p * m.totalKm;
  const trace = (color: string, width: number, upTo: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const seg of m.segments) {
      ctx.beginPath();
      let drawn = 0;
      for (const pt of seg) {
        if (pt.cumKm > upTo) break;
        if (drawn === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
        drawn++;
      }
      if (drawn > 1) ctx.stroke();
    }
  };
  trace('#334155', 6, Infinity);
  trace(ACCENT, 8, limit);

  // tête de lecture
  let head: ProjPoint | undefined;
  for (const seg of m.segments) for (const pt of seg) if (pt.cumKm <= limit) head = pt;
  if (head && p < 1) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(head.x, head.y, 11, 0, Math.PI * 2); ctx.fill(); }

  // chiffres (totaux de la séance : ils ne révèlent aucun lieu)
  const cols = [[formatNumber(m.stats.distanceKm, 1, 1), 'km'], [m.stats.gainM !== null ? `${Math.round(m.stats.gainM)}` : '—', 'm D+'], [m.stats.durationSec ? formatDuration(m.stats.durationSec) : '—', 'durée']];
  cols.forEach(([v, label], i) => {
    const x = 48 + i * 216;
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 64px sans-serif'; ctx.fillText(v, x, 920);
    ctx.fillStyle = '#94a3b8'; ctx.font = '28px sans-serif'; ctx.fillText(label, x, 964);
  });

  // profil d'altitude des seuls points conservés
  const pts = m.segments.flat();
  const eles = pts.map((q) => q.ele), lo = Math.min(...eles), span = Math.max(10, Math.max(...eles) - lo);
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((q, i) => {
    if (q.cumKm > limit) return;
    const x = PROFILE.x + (q.cumKm / Math.max(1e-9, m.totalKm)) * PROFILE.w, y = PROFILE.y + PROFILE.h - ((q.ele - lo) / span) * PROFILE.h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#64748b'; ctx.font = '24px sans-serif';
  ctx.fillText(m.maskRadiusM ? `Départ et arrivée masqués (${m.maskRadiusM} m)` : 'Tracé complet', 48, 1240);
}

// --- Enregistrement et enregistrement du fichier -----------------------------------------------------------------------

/** Premier format vidéo pris en charge par l'appareil (mp4 de préférence, plus largement lu), ou null. */
export function pickVideoMime(isSupported: (t: string) => boolean): { mime: string; ext: 'mp4' | 'webm' } | null {
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = candidates.find((t) => isSupported(t));
  return mime ? { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
}

export function renderToCanvas(canvas: HTMLCanvasElement, m: ExportModel, progress: number) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Dessin impossible sur cet appareil.');
  drawFrame(ctx, m, progress);
}

export const canvasToPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Image impossible à créer.'))), 'image/png'));

/** Enregistre l'animation en temps réel (≈ `seconds` s) : l'écran doit rester allumé. */
export function recordVideo(m: ExportModel, seconds = 12, onProgress?: (p: number) => void): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const picked = typeof MediaRecorder === 'undefined' ? null : pickVideoMime((t) => MediaRecorder.isTypeSupported(t));
  if (!picked || typeof canvas.captureStream !== 'function') {
    return Promise.reject(new Error('Cet appareil ne permet pas d’enregistrer une vidéo ici : utilise l’image 9:16.'));
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Dessin impossible sur cet appareil.'));
  const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: picked.mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  return new Promise((resolve, reject) => {
    rec.onerror = () => reject(new Error('L’enregistrement vidéo a échoué.'));
    rec.onstop = () => resolve({ blob: new Blob(chunks, { type: picked.mime }), ext: picked.ext });
    const t0 = performance.now();
    drawFrame(ctx, m, 0);
    rec.start();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / (seconds * 1000));
      drawFrame(ctx, m, p);
      onProgress?.(p);
      if (now - t0 < seconds * 1000 + 1000) requestAnimationFrame(tick); // 1 s de plus sur l'image finale
      else rec.stop();
    };
    requestAnimationFrame(tick);
  });
}

/** Nom ASCII : le WebView refuse les accents dans les noms de fichiers téléchargés. */
export function mediaFileName(a: ActivityRecord, ext: string): string {
  return `altyo-${a.date.slice(0, 10)}-${a.sport}-9x16.${ext}`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
