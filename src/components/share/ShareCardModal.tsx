import { useBack, useModal } from '../../lib/backStack';
import { pluriel } from '../../lib/pluriel';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AltyoMapCanvas, CLAY_COLOR, type AltyoMapHandle } from '../map/AltyoMapCanvas';
import { inFrance } from '../../lib/basemaps';
import { canvasToPng, downloadBlob } from '../../lib/exportMedia';
import type { PointOfInterest } from '../../lib/mapLayers';
import { SHARE_W, drawShareOverlay, fmtInt, fmtKm, glMaxSide, poiPinColor, poisNearRoute, safePixelRatio, trimEnds, type OverlayModel, type Pin, type ShareSource } from '../../lib/shareCard';
import { chip } from '../../lib/chip';
import { errorText } from '../../lib/errorText';

const RATIO = { '9:16': 16 / 9, '4:5': 5 / 4 } as const;
type Fmt = keyof typeof RATIO;

/** Aperçu vivant de la carte de partage : on règle l'angle, la rotation, le cadrage, puis on partage une image de 1080 px de large. */
export default function ShareCardModal({ source, pois, onClose }: { source: ShareSource; pois: PointOfInterest[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const map = useRef<AltyoMapHandle>(null);
  const [w, setW] = useState(0);
  const [fmt, setFmt] = useState<Fmt>('9:16');
  const [pitch, setPitch] = useState(52);
  const [bearing, setBearing] = useState(0);
  const [mask, setMask] = useState(source.mode === 'COMPLETED');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const trimmed = useMemo(() => (mask ? trimEnds(source.route, 300) : source.route), [mask, source]);
  const route = trimmed ?? source.route;
  const nearPois = useMemo(() => poisNearRoute(pois, route), [pois, route]);
  const fr = inFrance(source.route[0][1], source.route[0][0]);
  const model = useMemo<OverlayModel>(() => ({
    kind: source.mode === 'PLANNED' ? 'PARCOURS' : 'SORTIE', name: source.name, distance: `${fmtKm(source.distanceKm)} km`,
    gain: source.gainM != null ? `D+ ${fmtInt(source.gainM)} m` : 'indisponible', timeLabel: source.mode === 'PLANNED' ? 'DURÉE ESTIMÉE' : 'TEMPS', timeValue: source.timeValue,
    profile: source.profile, maxLabel: source.maxEleM != null ? `${fmtInt(source.maxEleM)} m Max` : null,
    attribution: `${fr ? '© IGN – Géoplateforme · ' : ''}Relief : Mapzen / AWS Terrain Tiles · ALTYO`
  }), [source, fr]);

  const pixelRatio = useMemo(() => safePixelRatio(SHARE_W / (w || 1), w, (w * 16) / 9, glMaxSide()), [w]); // le plus haut format (9:16) fixe la limite
  useLayoutEffect(() => { setW(Math.floor(box.current?.clientWidth ?? 0)); }, []);
  useBack(true, onClose);
  const win = useModal();

  const pinsOf = (): Pin[] => {
    const m = map.current?.getMap(), el = box.current;
    if (!m || !el) return [];
    const bw = el.clientWidth, bh = el.clientHeight;
    const at = (ll: [number, number], rest: Omit<Pin, 'x' | 'y'>): Pin => { const p = m.project(ll); return { x: p.x / bw, y: p.y / bh, ...rest }; };
    const pins: Pin[] = nearPois.map((p) => at([p.lon, p.lat], { color: poiPinColor(p), label: p.name, tri: p.type === 'col' || p.type === 'sommet' }));
    if (!mask) {
      pins.push(at(source.route[source.route.length - 1], { color: '#10B981', label: 'Arrivée' }));
      pins.push(at(source.route[0], { color: '#2563EB', label: `Départ${source.startEleM != null ? ` · ${fmtInt(source.startEleM)} m` : ''}` }));
    }
    if (source.summit && source.maxEleM != null) pins.push(at(source.summit, { color: '#2563EB', tri: true, label: `${fmtInt(source.maxEleM)} m` }));
    return pins;
  };

  const padding = () => { const k = (w || 360) / SHARE_W; return { top: 300 * k, bottom: 440 * k, left: 60 * k, right: 60 * k }; };
  // fitBounds ignore le relief : sur un tracé en altitude le cadre est trop serré. On recule jusqu'à ce que tout le tracé tienne dans la zone libre.
  const refit = () => {
    const m = map.current?.getMap(), el = box.current;
    if (!m || !el) return;
    m.resize();
    const pad = padding();
    map.current?.fit(route, pad, 0);
    const pts = route.filter((_, i) => i % 8 === 0 || i === route.length - 1).map((c) => m.project(c));
    for (let i = 0; i < 12; i++) {
      const out = pts.some((_, j) => { const p = m.project(route[Math.min(route.length - 1, j * 8)]); return p.x < pad.left || p.x > el.clientWidth - pad.right || p.y < pad.top || p.y > el.clientHeight - pad.bottom; });
      if (!out) break;
      m.setZoom(m.getZoom() - 0.2);
    }
  };
  useEffect(() => {
    if (!w) return;
    const t = setTimeout(refit, 100);
    const m = map.current?.getMap();
    m?.once('idle', refit); // le relief est chargé : le cadrage devient exact
    return () => clearTimeout(t);
  }, [w, fmt, route]);

  // L'aperçu se redessine à chaque mouvement de la carte ; la taille du canvas ne change que si le cadre change
  useEffect(() => {
    const m = map.current?.getMap(), c = overlay.current;
    if (!m || !c) return;
    let raf = 0;
    const draw = () => {
      raf = 0;
      const h = Math.round((SHARE_W * c.clientHeight) / Math.max(1, c.clientWidth));
      if (c.width !== SHARE_W || c.height !== h) { c.width = SHARE_W; c.height = h; }
      const ctx = c.getContext('2d');
      if (ctx) { ctx.clearRect(0, 0, c.width, c.height); drawShareOverlay(ctx, c.width, c.height, model, pinsOf()); }
    };
    const sched = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const onData = (e: { sourceId?: string }) => { if (e.sourceId === 'altyo-dem') sched(); }; // le relief arrive : les repères se recalent dessus
    m.on('move', sched); m.on('idle', sched); m.on('resize', sched); m.on('sourcedata', onData); sched();
    return () => { m.off('move', sched); m.off('idle', sched); m.off('resize', sched); m.off('sourcedata', onData); cancelAnimationFrame(raf); };
  }, [w, fmt, model, nearPois, mask, source]);

  const makePng = async (): Promise<Blob> => {
    const m = map.current?.getMap();
    if (!m) throw new Error('Carte indisponible.');
    if (!m.areTilesLoaded()) await new Promise<void>((res) => { const t = setTimeout(res, 8000); m.once('idle', () => { clearTimeout(t); res(); }); });
    m.triggerRepaint();
    const mc = m.getCanvas(), out = document.createElement('canvas');
    // la carte arrondit sa taille au pixel de l'écran (1080 × 1918) : l'image, elle, a le format exact
    out.width = mc.width > SHARE_W - 4 ? SHARE_W : mc.width; out.height = Math.round((out.width * (fmt === '9:16' ? 16 : 11.25)) / 9);
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Image impossible à créer.');
    ctx.drawImage(mc, 0, 0, out.width, out.height);
    drawShareOverlay(ctx, out.width, out.height, model, pinsOf());
    return canvasToPng(out);
  };
  const run = async (share: boolean) => {
    setBusy(true); setMsg('');
    try {
      const blob = await makePng();
      const name = `altyo-${source.mode === 'PLANNED' ? 'parcours' : 'sortie'}-${fmt.replace(':', 'x')}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (share && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `ALTYO · ${source.name}` }); } catch (e: any) { if (e?.name !== 'AbortError') throw e; }
      } else {
        downloadBlob(blob, name);
        setMsg(share ? 'Le partage direct n’est pas disponible ici : l’image a été enregistrée.' : 'Image enregistrée.');
      }
    } catch (e: any) { setMsg(`Export impossible : ${errorText(e)}`); }
    setBusy(false);
  };

  return (
    <div ref={win} role="dialog" aria-modal="true" aria-label="Carte de partage 3D" className="fixed inset-0 z-[110] bg-slate-950/95 overflow-y-auto">
      <div className="max-w-md mx-auto p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">{source.mode === 'PLANNED' ? 'Carte du parcours' : 'Carte de la sortie'}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-11 h-11 rounded-xl border border-slate-700 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
        <div ref={box} className="relative w-full rounded-2xl overflow-hidden bg-[#E9E3D5] mx-auto" style={{ aspectRatio: fmt === '9:16' ? '9 / 16' : '4 / 5' }}>
          {w > 0 && (
            <AltyoMapCanvas ref={map} mode="EXPLORE_CLAY" variant="CLAY_3D" route={route} fitOnRoute={false} terrain3d exaggeration={1.3} contours routeColor={CLAY_COLOR}
              preserveDrawingBuffer attribution={false} pixelRatio={pixelRatio} pitch={pitch} bearing={bearing} onTerrainFallback={setMsg} className="absolute inset-0" ariaLabel="Carte de partage" />
          )}
          <canvas ref={overlay} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />
        </div>
        <div className="flex gap-2" role="group" aria-label="Format de l’image">
          {(Object.keys(RATIO) as Fmt[]).map((f) => <button key={f} type="button" aria-pressed={fmt === f} onClick={() => setFmt(f)} className={chip(fmt === f)}>{f}</button>)}
          <button type="button" onClick={refit} className={chip(false)}>Recadrer</button>
        </div>
        <label className="block text-xs text-slate-300">Inclinaison {pitch}°<input type="range" min={0} max={70} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="w-full accent-sky-500" /></label>
        <label className="block text-xs text-slate-300">Rotation {bearing}°<input type="range" min={-180} max={180} value={bearing} onChange={(e) => setBearing(Number(e.target.value))} className="w-full accent-sky-500" /></label>
        <label className="flex items-center gap-2 min-h-[44px] text-xs text-slate-200"><input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} className="w-4 h-4" /> Masquer 300 m autour du départ et de l’arrivée (vie privée)</label>
        {mask && !trimmed && <p className="text-sm text-amber-300">Tracé trop court pour masquer : il est affiché en entier.</p>}
        <p className="text-sm text-slate-400">Pince ou glisse la carte pour la cadrer. {nearPois.length > 0 ? `${pluriel(`${nearPois.length} point(s) remarquable(s)`)} du tracé sur l’image.` : 'Aucun point remarquable proche du tracé.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={() => run(true)} className="min-h-[48px] rounded-xl bg-sky-500 text-slate-950 font-bold text-sm disabled:opacity-50">{busy ? 'Création…' : 'Partager'}</button>
          <button type="button" disabled={busy} onClick={() => run(false)} className="min-h-[48px] rounded-xl border border-slate-600 text-slate-100 font-semibold text-sm disabled:opacity-50">Enregistrer l’image</button>
        </div>
        {msg && <p role="status" className="text-xs text-amber-300">{msg}</p>}
      </div>
    </div>
  );
}
