import { memo, useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { SportIconBadge } from '../../components/SportIconBadge';
import { HR_ZONES, hrZoneOf, hrZoneSeconds, type HrRef } from '../../domain/loadEngine';
import { ZONE_COLOR } from '../../domain/planCalendar';
import { hasAltitude, gainText, knownGain } from '../../lib/elevation';
import { formatDuration, formatNumber } from '../../lib/format';
import { activityTitle, fullDate, kmText, shortDate, thumbPath } from '../../lib/journal';
import { decimateTrackPoints } from '../../lib/replay3d';
import { trackProfile } from '../../lib/trackProfile';
import type { ActivityRecord } from '../../types/altyo';
import { LINE, Stat, TRACE, TXT } from './dessin';

type Open = (id: string) => void;
const facts = (a: ActivityRecord) => [shortDate(a.date), kmText(a.distanceKm), a.elevationGainM ? `+${formatNumber(a.elevationGainM, 0)} m` : null].filter(Boolean).join(' · ');

const Trace = memo(function Trace({ a, w, h }: { a: ActivityRecord; w: number; h: number }) {
  const d = useMemo(() => thumbPath(a.points, w, h, 14), [a.points, w, h]);
  return d
    ? <svg viewBox={`0 0 ${w} ${h}`} className="block w-full h-auto" aria-hidden="true"><path d={d} fill="none" stroke={TRACE} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    : <span className="flex items-center justify-center" style={{ aspectRatio: `${w}/${h}` }}><SportIconBadge sport={a.sport} /></span>;
});

/** Les sorties d'un mois en tracés : la plus récente en grand, les autres deux par deux. */
export function Galerie({ rows, onOpen, onReplay }: { rows: ActivityRecord[]; onOpen: Open; onReplay: Open }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5">
      {rows.map((a, i) => (
        <li key={a.id} className={`relative rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden ${i ? '' : 'col-span-2'}`}>
          <button type="button" onClick={() => onOpen(a.id)} aria-label={`${activityTitle(a)}, ${facts(a)}`} className="w-full h-full text-left flex flex-col">
            <span className="flex-1 block"><Trace a={a} w={i ? 170 : 350} h={i ? 104 : 190} /></span>
            <span className="block px-3 pb-3">
              <span className={`block font-semibold leading-tight nom ${i ? 'text-sm' : 'text-base'}`}>{activityTitle(a)}</span>
              <span className="flex items-baseline justify-between gap-2"><span className="text-sm text-slate-400">{shortDate(a.date)}</span><span className={`font-bold tabular-nums ${i ? 'text-base' : 'text-xl'}`}>{kmText(a.distanceKm) ?? formatDuration(a.durationSec)}</span></span>
            </span>
          </button>
          {a.points.length >= 2 && <button type="button" onClick={() => onReplay(a.id)} aria-label={`Replay 3D : ${activityTitle(a)}, ${shortDate(a.date)}`} className="absolute top-1 right-1 w-12 h-12 flex items-center justify-center"><span aria-hidden="true" className="px-2 py-1 rounded-md bg-slate-950/85 text-xs font-semibold text-sky-400">3D</span></button>}
        </li>
      ))}
    </ul>
  );
}

const Crete = memo(function Crete({ a, top }: { a: ActivityRecord; top: number }) {
  const d = useMemo(() => {
    if (!hasAltitude(a) || a.points.length < 2) return null;
    const e = decimateTrackPoints(a.points, 80).map((p) => p.ele), lo = Math.min(...e);
    return e.map((v, i) => `${i ? 'L' : 'M'}${((i / (e.length - 1)) * 220).toFixed(1)} ${(54 - ((v - lo) / top) * 50).toFixed(1)}`).join('');
  }, [a, top]);
  return d
    ? <svg viewBox="0 0 220 56" preserveAspectRatio="none" className="w-full h-14" aria-hidden="true"><path d={`${d}V56H0Z`} fill={TRACE} opacity="0.35" /><path d={d} fill="none" stroke={TRACE} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
    : <span className="block h-14 border-b border-slate-700" aria-hidden="true" />;
});

/** Les sorties d'un mois en profils d'altitude, tous à la même échelle : une grande sortie se voit d'un coup d'œil. */
export function Cretes({ rows, onOpen, onReplay }: { rows: ActivityRecord[]; onOpen: Open; onReplay: Open }) {
  const top = Math.max(100, ...rows.filter(hasAltitude).map((a) => a.maxEleM - a.minEleM));
  return (
    <ul className="divide-y divide-slate-800">
      {rows.map((a) => (
        <li key={a.id} className="flex items-center gap-1">
          <button type="button" onClick={() => onOpen(a.id)} aria-label={`${activityTitle(a)}, ${facts(a)}`} className="flex-1 min-w-0 min-h-[76px] py-2 grid grid-cols-[minmax(0,9fr)_minmax(0,11fr)] items-end gap-3 text-left">
            <span className="min-w-0"><span className="block text-lg font-bold leading-tight tabular-nums">{kmText(a.distanceKm) ?? formatDuration(a.durationSec)}</span><span className="block text-sm nom">{activityTitle(a)}</span><span className="block text-sm text-slate-400">{shortDate(a.date)}{knownGain(a) ? `, ${gainText(a)}` : ''}</span></span>
            <Crete a={a} top={top} />
          </button>
          {a.points.length >= 2 && <button type="button" onClick={() => onReplay(a.id)} aria-label={`Replay 3D : ${activityTitle(a)}, ${shortDate(a.date)}`} className="w-12 min-h-[48px] text-xs font-semibold text-sky-400">3D</button>}
        </li>
      ))}
    </ul>
  );
}

/** Profil d'altitude coloré par zone cardiaque, et temps passé dans chaque zone. */
export function ProfilZones({ a, hrRef }: { a: ActivityRecord; hrRef?: HrRef }) {
  const prof = useMemo(() => (hasAltitude(a) ? trackProfile(a.points, 360, 100, 0, 160) : null), [a]);
  const hr = useMemo(() => decimateTrackPoints(a.points, 160).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => p.hr), [a]);
  const zones = useMemo(() => hrZoneSeconds(a, hrRef), [a, hrRef]);
  const total = zones ? HR_ZONES.reduce((t, z) => t + zones[z], 0) : 0;
  const W = 360, H = 120;
  let sommet: number | null = null, forme = null;
  if (prof?.hasEle) {
    const lo = Math.min(...prof.ele), hi = Math.max(...prof.ele), last = prof.km.length - 1, x = (i: number) => (prof.km[i] / (prof.km[last] || 1)) * W, y = (e: number) => H - 8 - ((e - lo) / (hi - lo || 1)) * (H - 24);
    sommet = prof.ele.indexOf(hi);
    // Un aplat par zone : des points voisins de même zone partagent la même surface
    const runs: { from: number; to: number; c: string }[] = [];
    for (let i = 0; i < last; i++) {
      const h = hr[i], c = h && hrRef ? ZONE_COLOR[hrZoneOf(h, hrRef)] : TRACE, r = runs[runs.length - 1];
      if (r?.c === c) r.to = i + 1; else runs.push({ from: i, to: i + 1, c });
    }
    forme = (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Profil d’altitude, de ${formatNumber(lo, 0)} à ${formatNumber(hi, 0)} m${total ? ', coloré par zone cardiaque' : ''}`}>
        {runs.map((r, k) => <path key={k} d={`M${x(r.from).toFixed(1)} ${H}${Array.from({ length: r.to - r.from + 1 }, (_, i) => `L${x(r.from + i).toFixed(1)} ${y(prof.ele[r.from + i]).toFixed(1)}`).join('')}V${H}Z`} fill={r.c} />)}
        <path d={`M${x(sommet)} ${y(hi)}V${H}`} stroke={TXT} strokeWidth="1.5" /><circle cx={x(sommet)} cy={y(hi)} r="5" fill="rgb(var(--slate-950))" stroke={TXT} strokeWidth="2" />
        <path d={`M0 ${H - 0.5}H${W}`} stroke={LINE} />
      </svg>
    );
  }
  if (!forme && !total) return null;
  return (
    <section aria-label="Profil et zones" className="space-y-2.5">
      {forme}
      {zones && total > 0 && (
        <>
          <div className="flex gap-1 h-5" aria-hidden="true">{HR_ZONES.filter((z) => zones[z] > 0).map((z) => <span key={z} className="rounded-sm" style={{ flex: zones[z], minWidth: 3, background: ZONE_COLOR[z] }} />)}</div>
          <dl className="grid grid-cols-5 gap-1 text-sm">{HR_ZONES.map((z) => <div key={z}><dt className="text-xs text-slate-400">Zone {z[1]}</dt><dd className="font-semibold">{Math.round(zones[z] / 60)} min</dd></div>)}</dl>
        </>
      )}
      {sommet !== null && prof && <p className="text-sm text-slate-400">Au sommet : {formatNumber(prof.ele[sommet], 0)} m, km {formatNumber(prof.km[sommet], 1, 1)}{hr[sommet] ? `, ${hr[sommet]} bpm` : ''}.</p>}
    </section>
  );
}

/** Fiche de sortie, présentation « affiche » : la distance en très grand. */
export function Affiche({ a }: { a: ActivityRecord }) {
  return (
    <div className="space-y-3">
      <p className="font-display font-bold leading-[0.9] tracking-tight tabular-nums text-[clamp(64px,24vw,112px)]">{a.distanceKm ? formatNumber(a.distanceKm, 1) : formatDuration(a.durationSec)}{a.distanceKm ? <span className="text-3xl"> km</span> : null}</p>
      <h2 className="text-lg font-bold nom">{activityTitle(a)}, {fullDate(a.date)}</h2>
      <div className="grid grid-cols-3 gap-2"><Stat v={a.durationSec ? formatDuration(a.durationSec) : '—'} l="durée" /><Stat v={knownGain(a) !== null ? `${formatNumber(a.elevationGainM, 0)} m` : '—'} l="dénivelé" /><Stat v={a.avgHr ?? '—'} l="bpm moy." /></div>
    </div>
  );
}
