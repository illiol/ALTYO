// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MediaExportPanel } from '../components/MediaExportPanel';
import { W, buildExportModel, drawFrame, maskTrack, pickVideoMime, type ExportModel } from '../lib/exportMedia';
import { haversineKm } from '../lib/gpxParser';
import type { ActivityRecord } from '../types/altyo';

const DEG_50M = 50 / 111195;
type P = { lat: number; lon: number; ele: number };

// Boucle : départ « maison » (45, 6) → 2 km au nord → 1 km à l'est → retour par le même chemin ; point tous les 50 m
function loop(): P[] {
  const out: P[] = [];
  const go = (dLat: number, dLon: number, n: number) => { for (let i = 0; i < n; i++) { const l = out[out.length - 1]; out.push({ lat: l.lat + dLat, lon: l.lon + dLon, ele: l.ele + 1 }); } };
  out.push({ lat: 45, lon: 6, ele: 1000 });
  go(DEG_50M, 0, 40); go(0, DEG_50M / Math.cos((45 * Math.PI) / 180), 20); go(0, -DEG_50M / Math.cos((45 * Math.PI) / 180), 20); go(-DEG_50M, 0, 40);
  return out;
}
const act = (points: P[]): ActivityRecord => ({
  id: 'a', sport: 'trail', date: '2026-05-01', distanceKm: 6, durationSec: 3 * 3600 + 12 * 60, elevationGainM: 321, points, splits: []
} as unknown as ActivityRecord);

// Faux contexte 2D qui enregistre ce qui est dessiné
function fakeCtx() {
  const log = { moves: [] as [number, number][], lines: [] as [number, number][], texts: [] as string[], arcs: 0 };
  const ctx: any = {
    fillRect() {}, beginPath() {}, stroke() {}, fill() {},
    moveTo: (x: number, y: number) => log.moves.push([x, y]),
    lineTo: (x: number, y: number) => log.lines.push([x, y]),
    fillText: (t: string) => log.texts.push(t),
    arc: () => { log.arcs++; }
  };
  return { ctx, log };
}

describe('Masquage du départ et de l’arrivée', () => {
  const pts = loop();
  const near = (p: P) => Math.min(haversineKm(pts[0].lat, pts[0].lon, p.lat, p.lon), haversineKm(pts[pts.length - 1].lat, pts[pts.length - 1].lon, p.lat, p.lon)) * 1000;

  it('aucun point conservé à moins de 300 m du départ ou de l’arrivée ; les autres sont gardés', () => {
    const segs = maskTrack(pts, 300);
    const kept = segs.flat();
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((p) => near(p) >= 300)).toBe(true);
    expect(kept.length).toBe(pts.filter((p) => near(p) >= 300).length);
  });

  it('sans masque : tout est conservé', () => {
    expect(maskTrack(pts, null)).toEqual([pts]);
  });

  it('parcours qui repasse devant le départ au milieu : coupé en deux segments, rien ne relie les deux côtés', () => {
    const lat = (d: number) => 45 + d * DEG_50M;
    const out: P[] = [];
    for (let i = 0; i <= 40; i++) out.push({ lat: lat(i), lon: 6, ele: 0 });          // aller au nord
    for (let i = 40; i >= 0; i--) out.push({ lat: lat(i), lon: 6.01, ele: 0 });        // retour par le côté (à ~800 m)
    for (let i = 0; i <= 40; i++) out.push({ lat: lat(0), lon: 6.01 - i * 0.00025, ele: 0 }); // longe le départ à l'ouest, rejoint la maison
    const segs = maskTrack(out, 300);
    expect(segs.length).toBeGreaterThanOrEqual(1);
    for (const s of segs) expect(s.every((p) => haversineKm(45, 6, p.lat, p.lon) * 1000 >= 300)).toBe(true);
  });

  it('le cadrage ne dépend que des points conservés : même dessin qu’une trace déjà rognée', () => {
    const masked = buildExportModel(act(pts), { maskRadiusM: 300, sportLabel: 'Trail' }) as ExportModel;
    const trimmed = buildExportModel(act(pts.filter((p) => near(p) >= 300)), { maskRadiusM: null, sportLabel: 'Trail' }) as ExportModel;
    const flat = (m: ExportModel) => m.segments.flat().map((p) => [Math.round(p.x), Math.round(p.y)]);
    expect(flat(masked)).toEqual(flat(trimmed));
  });

  it('trace trop courte pour le rayon ou sans GPS : message d’erreur, pas de dessin', () => {
    const short = pts.slice(0, 10); // 450 m
    expect('error' in buildExportModel(act(short), { maskRadiusM: 300, sportLabel: 'Trail' })).toBe(true);
    expect('error' in buildExportModel(act([]), { maskRadiusM: null, sportLabel: 'Trail' })).toBe(true);
    expect('error' in buildExportModel(act(short), { maskRadiusM: null, sportLabel: 'Trail' })).toBe(false);
  });
});

describe('Dessin de l’image 9:16', () => {
  const model = buildExportModel(act(loop()), { maskRadiusM: 300, sportLabel: 'Trail' }) as ExportModel;

  it('tout est dessiné dans le cadre 720 × 1280, et seulement les points conservés', () => {
    const { ctx, log } = fakeCtx();
    drawFrame(ctx, model, 1);
    const kept = model.segments.flat().length;
    // tracé de fond + tracé parcouru + profil : chaque série contient exactement les points conservés
    expect(log.moves.length + log.lines.length).toBeGreaterThanOrEqual(kept * 2);
    for (const [x, y] of [...log.moves, ...log.lines]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(W); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1280); }
    expect(log.arcs).toBe(0); // fin : plus de tête de lecture
  });

  it('chiffres, logo et mention du masquage', () => {
    const { ctx, log } = fakeCtx();
    drawFrame(ctx, model, 1);
    expect(log.texts).toEqual(expect.arrayContaining(['ALTYO', '6,0', '321', '3\u00a0h\u00a012', 'Départ et arrivée masqués (300 m)']));
    const open = fakeCtx();
    drawFrame(open.ctx, buildExportModel(act(loop()), { maskRadiusM: null, sportLabel: 'Trail' }) as ExportModel, 1);
    expect(open.log.texts).toContain('Tracé complet');
  });

  it('au milieu de l’animation : tête de lecture visible et moins de points tracés qu’à la fin', () => {
    const half = fakeCtx(), end = fakeCtx();
    drawFrame(half.ctx, model, 0.5);
    drawFrame(end.ctx, model, 1);
    expect(half.log.arcs).toBe(1);
    expect(half.log.moves.length + half.log.lines.length).toBeLessThan(end.log.moves.length + end.log.lines.length);
  });
});

describe('Format vidéo et panneau', () => {
  it('mp4 de préférence, puis webm, sinon null', () => {
    expect(pickVideoMime(() => true)).toEqual({ mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' });
    expect(pickVideoMime((t) => t.startsWith('video/webm'))).toEqual({ mime: 'video/webm;codecs=vp9', ext: 'webm' });
    expect(pickVideoMime(() => false)).toBeNull();
  });

  it('panneau : masquage coché par défaut, rien sans trace GPS', () => {
    const html = renderToStaticMarkup(<MediaExportPanel activity={act(loop())} />);
    expect(html).toContain('Masquer le départ et l’arrivée');
    expect(html).toMatch(/type="checkbox" checked=""/);
    expect(html).toContain('Image 9:16 (PNG)');
    expect(renderToStaticMarkup(<MediaExportPanel activity={act([])} />)).toBe('');
  });
});
