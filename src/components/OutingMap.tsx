import { Play } from 'lucide-react';
import { Suspense, lazy, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { hrAt, hrMax, hrZoneOf, type HrRef } from '../domain/loadEngine';
import { ZONE_COLOR } from '../domain/planCalendar';
import { HR_PCT, paceRange } from '../domain/sessionSteps';
import { buildActivitySummary, indexAtKm } from '../lib/altyoMapData';
import { hasAltitude } from '../lib/elevation';
import { formatNumber, formatPace } from '../lib/format';
import { slopeBandColor } from '../lib/mapLayers';
import type { Refs } from '../lib/performance';
import { binsOf, inTarget, type Bin } from '../lib/outingCurves';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import type { AltyoMapHandle } from './map/AltyoMapCanvas';

const AltyoMapCanvas = lazy(() => import('./map/AltyoMapCanvas').then((m) => ({ default: m.AltyoMapCanvas })));
/** Couleur du thème lue par la carte, qui ne comprend pas les variables CSS. */
const solid = (color: string) => { const e = document.createElement('i'); e.style.color = color; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c || '#2563EB'; };
const W = 320, FOOT = ['running', 'trail', 'hiking'];
type Color = 'coeur' | 'pente' | 'uni';

/** Une courbe sur l'axe des kilomètres ; `band` : la cible de la séance, en fond. */
function Curve({ title, unit, bins, get, km, h, band, fill }: { title: string; unit: string; bins: Bin[]; get: (b: Bin) => number | null; km: number; h: number; band?: [number, number] | null; fill?: boolean }) {
  const v = bins.map(get), known = v.filter((x): x is number => x !== null);
  if (known.length < 5) return null;
  // Les 2 % extrêmes sont des sauts de GPS : ils n'écrasent pas la courbe
  const s = [...known].sort((a, b) => a - b), q = (p: number) => s[Math.round((s.length - 1) * p)];
  const lo = Math.min(q(0.02), band?.[0] ?? Infinity), hi = Math.max(q(0.98), band?.[1] ?? -Infinity), span = hi - lo || 1;
  const x = (b: Bin) => (b.km / km) * W, y = (n: number) => h - 3 - ((Math.min(hi, Math.max(lo, n)) - lo) / span) * (h - 6);
  let d = '', pen = false;
  bins.forEach((b, i) => { const n = v[i]; if (n === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(b).toFixed(1)} ${y(n).toFixed(1)}`; pen = true; });
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm text-slate-400"><span>{title}</span><span>{unit}</span></div>
      <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" className="block w-full" style={{ height: h }} aria-hidden="true">
        {band && <rect x="0" width={W} y={y(band[1])} height={Math.max(2, y(band[0]) - y(band[1]))} fill="rgb(var(--emerald-500) / 0.28)" />}
        {fill && <path d={`${d}L${W} ${h}L0 ${h}Z`} fill="rgb(var(--slate-500) / 0.25)" />}
        <path d={d} fill="none" stroke={fill ? 'rgb(var(--slate-400))' : 'rgb(var(--sky-500))'} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** Fiche d'une sortie : la trace sur la carte et, dessous, allure, battements et altitude. Le doigt sur les courbes montre l'endroit sur la carte. */
export function OutingMap({ activity: a, hrRef, session, refs = {}, onReplay }: { activity: ActivityRecord; hrRef?: HrRef; session?: PlannedSession; refs?: Refs; onReplay: () => void }) {
  const s = useMemo(() => buildActivitySummary(a, hrRef), [a, hrRef && (typeof hrRef === 'number' ? hrRef : hrRef.max), typeof hrRef === 'object' ? hrRef.rest : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const pts = s.points, last = pts.length - 1, km = pts[last]?.distanceKm || 1, alt = hasAltitude(a), foot = FOOT.includes(a.sport);
  const beats = !!hrMax(hrRef) && pts.some((p) => p.heartRateBpm), paced = pts.some((p) => p.paceSecPerKm > 0);
  const [color, setColor] = useState<Color>(beats ? 'coeur' : alt ? 'pente' : 'uni'), [i, setI] = useState(0);
  const map = useRef<AltyoMapHandle>(null), rule = useRef<HTMLSpanElement>(null);
  const line = useMemo(() => pts.map((p) => [p.lng, p.lat] as [number, number]), [pts]);
  const colors = useMemo(() => {
    if (color === 'uni') return undefined;
    if (color === 'pente') return pts.map((p) => slopeBandColor(p.gradePct));
    const zone = Object.fromEntries(Object.entries(ZONE_COLOR).map(([z, c]) => [z, solid(c)]));
    return pts.map((p) => (p.heartRateBpm && hrRef ? zone[hrZoneOf(p.heartRateBpm, hrRef)] : '#94A3B8'));
  }, [pts, color]); // eslint-disable-line react-hooks/exhaustive-deps
  const bins = useMemo(() => binsOf(pts), [pts]);
  const range = session && foot ? paceRange(session.sport, session.intensityZone, refs) : null; // s/km : [rapide, lente]
  const target = range ? inTarget(bins, range, session!.intensityZone) : null;
  if (pts.length < 2) return null;

  const show = (k: number) => {
    const p = pts[k];
    setI(k);
    map.current?.setCursor(p.lng, p.lat);
    if (rule.current) rule.current.style.left = `${(p.distanceKm / km) * 100}%`;
  };
  const touch = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); show(indexAtKm(pts, Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))) * km)); };
  const p = pts[i], speed = (sec: number) => (sec > 0 ? 3600 / sec : null);
  const read: ReactNode[] = [
    `km ${formatNumber(p.distanceKm, 1, 1)}`, alt && `${formatNumber(p.altitudeM, 0)} m`, alt && `${p.gradePct > 0 ? '+' : ''}${formatNumber(p.gradePct, 0)} %`,
    p.paceSecPerKm > 0 && (foot ? `${formatPace(p.paceSecPerKm / 60)} /km` : `${formatNumber(3600 / p.paceSecPerKm, 1, 1)} km/h`), p.heartRateBpm && `${p.heartRateBpm} bpm`
  ].filter(Boolean);
  const choices = ([['coeur', 'Cœur', beats], ['pente', 'Pente', alt], ['uni', 'Tracé', true]] as const).filter((c) => c[2]);
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
      <div className="relative">
        <Suspense fallback={<div role="status" aria-label="Chargement de la carte" className="h-[300px] bg-slate-950" />}>
          <AltyoMapCanvas ref={map} mode="ANALYSIS_COCKPIT" variant="IGN_SCAN25" route={line} colors={colors} fitKey={a.id} terrain3d={false} gestures="page" className="relative h-[300px] bg-slate-950" ariaLabel="Tracé de la sortie" />
        </Suspense>
        <button type="button" onClick={onReplay} className="absolute left-3 top-3 px-3 min-h-[44px] rounded-full bg-[var(--bg-map-btn)] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5"><Play className="w-3.5 h-3.5" aria-hidden="true" /> Replay 3D</button>
      </div>
      <div className="p-3 space-y-3">
        {choices.length > 1 && (
          <div className="flex gap-2" role="group" aria-label="Couleur de la trace">
            {choices.map(([id, label]) => <button key={id} type="button" aria-pressed={color === id} onClick={() => setColor(id)} className={`flex-1 min-h-[44px] rounded-xl border text-sm font-semibold ${color === id ? 'border-sky-500 bg-sky-500/[0.14] text-sky-400' : 'border-slate-700 text-slate-200'}`}>{label}</button>)}
          </div>
        )}
        {color === 'coeur' && <Legend items={(['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((z) => [ZONE_COLOR[z], `Zone ${z[1]}`])} />}
        {color === 'pente' && <Legend items={[['#00D2FF', 'moins de 10 %'], ['#FF9500', '10 à 20 %'], ['#FF6B00', '20 à 30 %'], ['#ef4444', 'plus de 30 %']]} />}
        <p aria-live="polite" className="text-sm font-semibold tabular-nums">{read.join(' · ')}</p>
        <div className="relative space-y-3 cursor-crosshair" style={{ touchAction: 'pan-y' }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); touch(e); }} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') touch(e); }}>
          {paced && <Curve title={foot && alt ? 'Allure ramenée au plat' : foot ? 'Allure' : 'Vitesse'} unit="plus haut = plus vite" bins={bins} get={(b) => speed(b.pace)} km={km} h={64} band={range && [3600 / range[1], 3600 / range[0]]} />}
          {beats && <Curve title="Battements" unit="par minute" bins={bins} get={(b) => b.hr} km={km} h={56} band={session && hrRef ? [hrAt(hrRef, HR_PCT[session.intensityZone][0]), hrAt(hrRef, HR_PCT[session.intensityZone][1])] : null} />}
          {alt && <Curve title="Altitude" unit="mètres" bins={bins} get={(b) => b.ele} km={km} h={48} fill />}
          <span ref={rule} aria-hidden="true" className="absolute inset-y-0 w-0.5 -ml-px bg-slate-50 pointer-events-none" style={{ left: 0 }} />
        </div>
        <input type="range" min={0} max={last} value={i} onChange={(e) => show(Number(e.target.value))} aria-label="Position sur la trace" aria-valuetext={read.join(', ')} className="w-full accent-sky-500 h-8" />
        {session && (range || beats) && <p className="text-sm text-slate-300"><span aria-hidden="true" className="inline-block w-3.5 h-3.5 mr-1.5 -mb-0.5 rounded-sm" style={{ background: 'rgb(var(--emerald-500) / 0.45)' }} />Bande de fond : la cible de « <span className="nom">{session.title}</span> »{['Z1', 'Z2'].includes(session.intensityZone) ? '' : ', pour les parties rapides'}.{target && ` ${target}`}</p>}
        <p className="text-sm text-slate-400">Glisse le doigt sur les courbes : le point rose suit sur la carte.</p>
      </div>
    </div>
  );
}
const Legend = ({ items }: { items: [string, string][] }) => (
  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300">{items.map(([c, t]) => <li key={t} className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block w-3.5 h-1.5 rounded" style={{ background: c }} />{t}</li>)}</ul>
);
