import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Lock, Pause, Play, Square, Minimize2 } from 'lucide-react';
import type { RecordingDraft } from '../../lib/gpsRecorder';
import { formatDuration, formatPace, type LiveTelemetry } from '../../types/altyoMap';
import { keepScreenOn } from '../../lib/keepAwake';
import { AltyoMapCanvas, type AltyoMapHandle } from './AltyoMapCanvas';

type Snap = 'PEEK' | 'SPLIT' | 'EXPANDED';
const RATIO: Record<Snap, number> = { PEEK: 0.2, SPLIT: 0.5, EXPANDED: 0.86 };
const ZONE_COLOR = ['#52677D', '#00D2FF', '#3DDC97', '#FF9500', '#ef4444'];
const fr = (n: number, d = 0) => n.toFixed(d).replace('.', ',');
const btn = 'min-h-[48px] min-w-0 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5';

interface Props {
  draft: RecordingDraft;
  tele: LiveTelemetry;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onClose: () => void;
}

function Stat({ label, value, unit, big }: { label: string; value: string; unit?: string; big?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-900/80 p-2 text-center">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`font-mono font-bold leading-tight ${big ? 'text-3xl' : 'text-xl'}`}>{value}{unit && <span className="text-xs text-slate-400"> {unit}</span>}</div>
    </div>
  );
}

/** Enregistrement en direct : carte sombre plein écran et tiroir à trois hauteurs (aperçu, partagé, déplié), écran verrouillable sous la pluie. */
export function LiveSplitHud({ draft, tele, onPause, onResume, onStop, onClose }: Props) {
  const map = useRef<AltyoMapHandle>(null);
  const [snap, setSnap] = useState<Snap>('SPLIT');
  const [drag, setDrag] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef(0);
  const start = useRef({ y: 0, h: 0, moved: false });
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const height = drag ?? RATIO[snap] * vh;
  const n = draft.points.length;
  const route = useMemo(() => draft.points.map((p) => [p.lon, p.lat] as [number, number]), [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const recording = draft.status === 'recording';

  useEffect(() => { keepScreenOn(true); return () => { keepScreenOn(false); }; }, []);

  // Trace et position : mises à jour directes de la carte (pas de nouveau rendu de la carte)
  useEffect(() => {
    if (!n) return;
    const last = draft.points[n - 1];
    map.current?.setRoute(route);
    map.current?.setCursor(last.lon, last.lat);
    map.current?.easeTo({ center: [last.lon, last.lat], ...(n === 1 ? { zoom: 15 } : {}), padding: { bottom: Math.round(RATIO[snap] * vh), top: 0, left: 0, right: 0 }, duration: n === 1 ? 0 : 800 });
  }, [n, snap]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { y: e.clientY, h: height, moved: false }; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dy = start.current.y - e.clientY;
    if (Math.abs(dy) > 5) start.current.moved = true;
    setDrag(Math.max(0.12 * vh, Math.min(0.92 * vh, start.current.h + dy)));
  };
  const up = () => {
    if (!start.current.moved) { setSnap((s) => (s === 'PEEK' ? 'SPLIT' : s === 'SPLIT' ? 'EXPANDED' : 'PEEK')); setDrag(null); return; }
    const h = drag ?? height;
    setSnap((Object.keys(RATIO) as Snap[]).reduce((b, k) => (Math.abs(RATIO[k] * vh - h) < Math.abs(RATIO[b] * vh - h) ? k : b)));
    setDrag(null);
  };

  const holdStart = () => { setHolding(true); holdTimer.current = window.setTimeout(() => { setLocked(false); setHolding(false); }, 1200); };
  const holdEnd = () => { window.clearTimeout(holdTimer.current); setHolding(false); };
  const zoneBar = tele.heartRateBpm && tele.hrZone ? (
    <div className="space-y-1" aria-label={`Zone cardiaque ${tele.hrZone}`}>
      <div className="flex gap-1">{ZONE_COLOR.map((c, i) => <span key={i} className="flex-1 h-3 rounded" style={{ background: c, opacity: tele.hrZone === i + 1 ? 1 : 0.25 }} />)}</div>
      <div className="text-xs text-slate-300">Zone {tele.hrZone} · {tele.heartRateBpm} bpm</div>
    </div>
  ) : <p className="text-xs text-slate-500">Fréquence cardiaque : aucun capteur relié, la sortie est suivie au GPS seul.</p>;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 text-slate-100" role="dialog" aria-label="Enregistrement en cours">
      <AltyoMapCanvas ref={map} mode="LIVE_SPLIT" variant="TOPO_DARK" route={route} terrain3d={false} fitOnRoute={false} className="absolute inset-0" ariaLabel="Carte de la sortie en cours" />
      {tele.signalLost && <p role="status" className="absolute top-3 inset-x-3 rounded-lg bg-rose-600 text-white text-xs font-semibold p-2 pt-[max(env(safe-area-inset-top),8px)]">Signal GPS perdu depuis plus de 30 s. L’enregistrement continue.</p>}
      {!recording && <p role="status" className="absolute top-3 left-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold px-3 py-1.5">EN PAUSE</p>}

      <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-slate-950/95 backdrop-blur border-t border-slate-700 flex flex-col" style={{ height, transition: drag === null ? 'height 200ms ease-out' : 'none' }}>
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="touch-none py-3 flex justify-center cursor-grab" role="button" tabIndex={0} aria-label="Hauteur du tiroir : toucher ou glisser" onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSnap((s) => (s === 'PEEK' ? 'SPLIT' : s === 'SPLIT' ? 'EXPANDED' : 'PEEK')); }}>
          <span className="w-12 h-1.5 rounded-full bg-slate-600" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-[max(env(safe-area-inset-bottom),12px)] space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <Stat big label="Temps" value={formatDuration(tele.movingSec)} />
            <Stat big label="Distance" value={fr(tele.distanceKm, 2)} unit="km" />
            <Stat big label="VAP /km" value={formatPace(tele.vapSecPerKm)} />
          </div>
          {snap !== 'PEEK' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="D+" value={String(tele.elevationGainM)} unit="m" />
                <Stat label="VAM" value={tele.vamMh !== null ? String(tele.vamMh) : '—'} unit="m/h" />
                <Stat label="Pente" value={fr(tele.gradePct, 1)} unit="%" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Allure mesurée /km" value={formatPace(tele.paceSecPerKm)} />
                <Stat label="Points GPS" value={String(draft.points.length)} />
              </div>
            </>
          )}
          {snap === 'EXPANDED' && (
            <>
              <div className="rounded-xl bg-slate-900/80 p-3 space-y-1">
                <div className="text-[11px] text-slate-400">Montée en cours</div>
                {tele.currentAscentGainM !== null
                  ? <div className="font-mono text-xl font-bold">+{tele.currentAscentGainM} m <span className="text-xs text-slate-400">depuis le bas · {tele.vamMh !== null ? `${tele.vamMh} m/h` : 'VAM —'}</span></div>
                  : <div className="text-sm text-slate-400">Pas de montée en cours.</div>}
              </div>
              <div className="rounded-xl bg-slate-900/80 p-3">{zoneBar}</div>
              <p className="text-[11px] text-slate-500">VAP : allure ramenée à plat d’après la pente des 60 dernières secondes (modèle de Minetti, course à pied).</p>
            </>
          )}
          <div className="flex gap-2 pt-1">
            {recording
              ? <button type="button" onClick={onPause} className={`${btn} flex-1 bg-amber-400 text-slate-950`}><Pause className="w-5 h-5" aria-hidden="true" /> Pause</button>
              : <button type="button" onClick={onResume} className={`${btn} flex-1 bg-emerald-500 text-slate-950`}><Play className="w-5 h-5" aria-hidden="true" /> Reprendre</button>}
            {snap !== 'PEEK' && <button type="button" onClick={onStop} className={`${btn} flex-1 bg-sky-500 text-slate-950`}><Square className="w-5 h-5" aria-hidden="true" /> Terminer</button>}
            <button type="button" onClick={() => setLocked(true)} aria-label="Verrouiller l’écran" className={`${btn} shrink-0 border border-slate-600`}><Lock className="w-5 h-5" aria-hidden="true" /></button>
            <button type="button" onClick={onClose} aria-label="Revenir à la vue classique" className={`${btn} shrink-0 border border-slate-600`}><Minimize2 className="w-5 h-5" aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      {locked && (
        <div className="absolute inset-0 z-[110] bg-black/70 flex flex-col items-center justify-center gap-4 touch-none select-none" role="dialog" aria-label="Écran verrouillé" onPointerDown={(e) => e.stopPropagation()}>
          <Lock className="w-10 h-10 text-slate-300" aria-hidden="true" />
          <div className="font-mono text-4xl font-bold">{formatDuration(tele.movingSec)}</div>
          <div className="font-mono text-xl text-slate-300">{fr(tele.distanceKm, 2)} km</div>
          <button type="button" onPointerDown={holdStart} onPointerUp={holdEnd} onPointerLeave={holdEnd} onPointerCancel={holdEnd} onKeyDown={(e) => { if (e.key === 'Enter') setLocked(false); }} className="relative overflow-hidden min-h-[56px] px-6 rounded-2xl border-2 border-slate-400 text-base font-semibold">
            <span className="relative z-10">Maintenir 1 s pour déverrouiller</span>
            <span className="absolute inset-y-0 left-0 bg-sky-500/50" style={{ width: holding ? '100%' : '0%', transition: holding ? 'width 1200ms linear' : 'none' }} />
          </button>
        </div>
      )}
    </div>
  );
}
