import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { TrackPoint } from '../types/altyo';
import { trackProfile } from '../lib/trackProfile';
import { formatNumber } from '../lib/format';

const W = 320, H = 200, PH = 48;

/** Carte héros de la fiche : tracé, profil d'altitude relié à un curseur, accès au replay 3D. */
export function TrackHero({ points, onReplay }: { points: TrackPoint[]; onReplay: () => void }) {
  const prof = useMemo(() => trackProfile(points, W, H), [points]);
  const [i, setI] = useState(0);
  if (!prof) return null;
  const last = prof.km.length - 1;
  const idx = Math.min(i, last);
  const [cx, cy] = prof.xy[idx];
  const minE = Math.min(...prof.ele), maxE = Math.max(...prof.ele);
  const ex = (k: number) => (prof.km[last] > 0 ? (prof.km[k] / prof.km[last]) * W : 0);
  const ey = (k: number) => PH - 4 - ((prof.ele[k] - minE) / (maxE - minE || 1)) * (PH - 10);
  const area = prof.hasEle ? prof.ele.map((_, k) => `${k ? 'L' : 'M'}${ex(k).toFixed(1)} ${ey(k).toFixed(1)}`).join(' ') : '';
  const slope = prof.slopePct(idx);
  return (
    <div className="relative rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[220px] bg-slate-950" role="img" aria-label="Tracé de la sortie">
        <path d={prof.path} fill="none" stroke="rgb(var(--trace, var(--sky-500)))" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={prof.xy[0][0]} cy={prof.xy[0][1]} r={5} fill="#3DDC97" />
        <circle cx={prof.xy[last][0]} cy={prof.xy[last][1]} r={5} fill="#EF4444" />
        <circle cx={cx} cy={cy} r={7} fill="#fff" stroke="rgb(var(--trace, var(--sky-500)))" strokeWidth={3} />
      </svg>
      <button type="button" onClick={onReplay} className="absolute left-3 top-3 px-3 min-h-[44px] rounded-full bg-[var(--bg-map-btn)] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5">
        <Play className="w-3.5 h-3.5" /> Replay 3D
      </button>
      <div className="p-3 space-y-1.5">
        <div className="flex justify-between text-xs text-slate-400">
          <span>Profil d’altitude</span>
          <span aria-live="polite">
            km {formatNumber(prof.km[idx], 1, 1)} · {prof.hasEle ? `${formatNumber(prof.ele[idx], 0)} m` : 'altitude indisponible'}
            {slope !== null ? ` · ${slope > 0 ? '+' : ''}${slope.toFixed(0)} %` : ''}
          </span>
        </div>
        {prof.hasEle && (
          <svg viewBox={`0 0 ${W} ${PH}`} className="w-full h-12" preserveAspectRatio="none" aria-hidden="true">
            <path d={`${area} L${W} ${PH} L0 ${PH} Z`} fill="rgb(var(--trace, var(--sky-500)) / 0.15)" />
            <path d={area} fill="none" stroke="rgb(var(--trace, var(--sky-500)))" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            <line x1={ex(idx)} x2={ex(idx)} y1={0} y2={PH} stroke="rgb(var(--slate-50))" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        <input type="range" min={0} max={last} value={idx} onChange={(e) => setI(Number(e.target.value))} aria-label="Position sur la trace" className="w-full accent-sky-500 h-8" />
      </div>
    </div>
  );
}
