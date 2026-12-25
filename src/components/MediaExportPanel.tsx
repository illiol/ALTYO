import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityRecord } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { MASK_CHOICES_M, buildExportModel, canvasToPng, downloadBlob, mediaFileName, recordVideo, renderToCanvas } from '../lib/exportMedia';
import { errorText } from '../lib/errorText';

/** Export 9:16 d'une séance (image ou vidéo de la trace, sans fond de carte), avec masquage du départ et de l'arrivée. */
export function MediaExportPanel({ activity }: { activity: ActivityRecord }) {
  const [mask, setMask] = useState(true); // masqué par défaut : on ne partage un lieu que sur choix explicite
  const [radius, setRadius] = useState(300);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');
  const preview = useRef<HTMLCanvasElement | null>(null);

  const model = useMemo(
    () => buildExportModel(activity, { maskRadiusM: mask ? radius : null, sportLabel: getSportById(activity.sport).label }),
    [activity, mask, radius]
  );
  const ok = !('error' in model);

  useEffect(() => {
    if (!ok || !preview.current) return;
    try { renderToCanvas(preview.current, model, 1); } catch { /* aperçu indisponible : l'export reste possible */ }
  }, [model, ok]);

  if (activity.points.length < 2) return null;

  const exportImage = async () => {
    if (!ok) return;
    setBusy(true); setMsg('');
    try {
      const c = document.createElement('canvas');
      renderToCanvas(c, model, 1);
      downloadBlob(await canvasToPng(c), mediaFileName(activity, 'png'));
      setMsg('Image enregistrée.');
    } catch (e: any) { setMsg(errorText(e)); }
    setBusy(false);
  };
  const exportVideo = async () => {
    if (!ok) return;
    setBusy(true); setMsg(''); setProgress(0);
    try {
      const { blob, ext } = await recordVideo(model, 12, setProgress);
      downloadBlob(blob, mediaFileName(activity, ext));
      setMsg(`Vidéo enregistrée (${ext}).`);
    } catch (e: any) { setMsg(errorText(e)); }
    setBusy(false);
  };

  return (
    <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
      <summary className="cursor-pointer text-sm font-semibold flex items-center">Partager en 9:16 (image ou vidéo)</summary>
      <p className="text-slate-400">Trace animée avec distance, D+ et durée, sans fond de carte. Le fichier est créé sur ton téléphone : rien n’est envoyé.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1"><input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} /> Masquer le départ et l’arrivée</label>
        {mask && (
          <label className="flex items-center gap-1">rayon
            <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1">
              {MASK_CHOICES_M.map((r) => <option key={r} value={r}>{r} m</option>)}
            </select>
          </label>
        )}
      </div>
      {!mask && <p className="text-amber-300">Sans masquage, la forme complète du parcours est visible, y compris le départ et l’arrivée.</p>}
      {ok ? <canvas ref={preview} aria-label="Aperçu 9:16" className="w-32 rounded-lg border border-slate-800" style={{ aspectRatio: '9 / 16' }} /> : <p className="text-rose-400">{model.error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !ok} onClick={exportImage} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold disabled:opacity-40">Image 9:16 (PNG)</button>
        <button type="button" disabled={busy || !ok} onClick={exportVideo} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 disabled:opacity-40">Vidéo 9:16 (≈ 13 s)</button>
        {busy && progress > 0 && <span className="text-slate-400">Enregistrement {Math.round(progress * 100)} % : garde l’écran allumé.</span>}
      </div>
      {msg && <p className="text-slate-300" role="status">{msg}</p>}
    </details>
  );
}
