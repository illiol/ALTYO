import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityRecord } from '../types/altyo';
import { H, W, canvasToPng, downloadBlob } from '../lib/exportMedia';
import pictogramme from '../assets/brand/pictogramme.png';
import { addDays, toIso, weekStart } from '../domain/planCalendar';
import { READINESS_LABEL, buildWeeklySummary, drawWeekly } from '../domain/weeklySummary';
import { errorText } from '../lib/errorText';

/** Bilan de la semaine en image 9:16 (PNG), créée sur le téléphone ; sans séance, rien n'est proposé. */
export function WeeklySharePanel({ activities, readiness }: { activities: ActivityRecord[]; readiness: string }) {
  const [prev, setPrev] = useState(false);
  const [msg, setMsg] = useState('');
  const preview = useRef<HTMLCanvasElement | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | undefined>();
  useEffect(() => { const i = new Image(); i.onload = () => setLogo(i); i.src = pictogramme; }, []); // sans logo (échec de chargement), le bilan reste dessiné
  const start = useMemo(() => addDays(weekStart(toIso()), prev ? -7 : 0), [prev]);
  const summary = useMemo(() => buildWeeklySummary(activities, start), [activities, start]);

  const paint = (c: HTMLCanvasElement) => { c.width = W; c.height = H; const ctx = c.getContext('2d'); if (!ctx) throw new Error('Dessin impossible sur cet appareil.'); drawWeekly(ctx, summary, READINESS_LABEL[readiness] ?? 'indisponible', logo); };
  useEffect(() => { if (summary.sessions && preview.current) try { paint(preview.current); } catch { /* aperçu indisponible */ } }, [summary, readiness, logo]);

  const save = async () => {
    setMsg('');
    try { const c = document.createElement('canvas'); paint(c); downloadBlob(await canvasToPng(c), `altyo-bilan-${start}-9x16.png`); setMsg('Image enregistrée.'); }
    catch (e: any) { setMsg(errorText(e)); }
  };

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
      <h3 className="text-sm font-semibold">Partager mon bilan de la semaine</h3>
      <div className="flex gap-2">
        {[false, true].map((p) => (
          <button key={String(p)} type="button" onClick={() => setPrev(p)} className={`px-3 py-1 rounded-lg border ${prev === p ? 'bg-sky-500/[0.14] text-sky-400 border-sky-500 font-semibold' : 'border-transparent bg-slate-800 text-slate-300'}`}>{p ? 'Semaine dernière' : 'Cette semaine'}</button>
        ))}
      </div>
      {summary.sessions === 0 ? (
        <p className="text-slate-400">Aucune séance sur cette période : rien à partager.</p>
      ) : (
        <>
          <canvas ref={preview} aria-label="Aperçu du bilan" className="w-32 rounded-lg border border-slate-800" style={{ aspectRatio: '9 / 16' }} />
          <button type="button" onClick={save} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Image 9:16 (PNG)</button>
          <p className="text-slate-500">Chiffres de la semaine seulement, aucune position.</p>
        </>
      )}
      {msg && <p className="text-slate-300" role="status">{msg}</p>}
    </div>
  );
}
