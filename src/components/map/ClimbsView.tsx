import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { climbHistory, HISTORY_MAX, type RepeatedClimb } from '../../lib/climbHistory';
import { formatClock, formatNumber } from '../../lib/format';
import { distM } from '../../lib/guideNav';
import { fullDate, shortDate } from '../../lib/journal';
import { pluriel } from '../../lib/pluriel';
import type { ActivityRecord } from '../../types/altyo';
import { AltyoMapCanvas } from './AltyoMapCanvas';

const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-4';
const nameOf = (c: RepeatedClimb) => `${formatNumber(c.gainM, 0)}\u00a0m à ${formatNumber(c.slopePct, 0)}\u00a0%`;

/** Temps de chaque passage au fil des dates : plus haut = plus vite. */
function Times({ passes }: { passes: RepeatedClimb['passes'] }) {
  const v = [...passes].reverse(), t = v.map((p) => Date.parse(p.date.slice(0, 10))), sec = v.map((p) => p.sec), fast = Math.min(...sec), slow = Math.max(...sec);
  const x = (i: number) => 8 + ((t[i] - t[0]) / (t[t.length - 1] - t[0] || 1)) * 304, y = (n: number) => 8 + ((n - fast) / (slow - fast || 1)) * 64;
  return (
    <figure className="m-0" role="img" aria-label={`Temps de tes passages, du ${fullDate(v[0].date)} au ${fullDate(v[v.length - 1].date)} : de ${formatClock(slow)} à ${formatClock(fast)}`}>
      <svg viewBox="0 0 320 80" className="block w-full h-auto" aria-hidden="true">
        <path d={v.map((_, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(sec[i]).toFixed(1)}`).join('')} fill="none" stroke="rgb(var(--slate-600))" strokeWidth="2" strokeLinejoin="round" />
        {v.map((_, i) => <circle key={i} cx={x(i)} cy={y(sec[i])} r="5" fill={sec[i] === fast ? 'rgb(var(--emerald-500))' : 'rgb(var(--sky-500))'} />)}
      </svg>
      <figcaption className="flex justify-between text-sm text-slate-400"><span>{shortDate(v[0].date)}</span><span>plus haut = plus vite</span><span>{shortDate(v[v.length - 1].date)}</span></figcaption>
    </figure>
  );
}

/** Carte › Mes traces › Montées : chaque montée refaite, sur la carte, avec tous ses passages. */
export function ClimbsView({ activities, views, onOpenActivity }: { activities: ActivityRecord[]; views?: ReactNode; onOpenActivity: (id: string) => void }) {
  const [climbs, setClimbs] = useState<RepeatedClimb[] | null>(null), [done, setDone] = useState(''), [id, setId] = useState('');
  useEffect(() => {
    let off = false;
    setClimbs(null);
    climbHistory(activities, (n, of) => { if (!off) setDone(`${n} sorties lues sur ${of}`); }, () => off).then((r) => { if (!off) setClimbs(r); });
    return () => { off = true; };
  }, [activities]);
  const sel = climbs?.find((c) => c.id === id) ?? climbs?.[0], best = sel ? Math.min(...sel.passes.map((p) => p.sec)) : 0;
  const others = useMemo(() => (climbs ?? []).filter((c) => c !== sel).map((c) => c.line), [climbs, sel]);
  const pick = (lng: number, lat: number) => {
    const near = (climbs ?? []).map((c) => ({ c, d: Math.min(...c.line.map(([x, y]) => distM(lat, lng, y, x))) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 300) setId(near.c.id);
  };
  if (!climbs || !sel) return (
    <div className="space-y-3">
      <div className={`${card} text-sm text-slate-300`} role="status">{climbs ? 'Aucune montée refaite pour l’instant. Il faut deux passages sur le même chemin : 80 m de D+ et 5 minutes au moins, avec les heures GPS et sans longue pause.' : `Recherche de tes montées… ${done}`}</div>
      {views}
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="rounded-2xl overflow-hidden border border-slate-800">
        <AltyoMapCanvas mode="ANALYSIS_COCKPIT" variant="IGN_SCAN25" route={sel.line} others={others} fitKey={sel.id} routeColor="#E5484D" terrain3d={false} onMapClick={pick} className="relative h-[48vh] min-h-[300px] bg-slate-950" ariaLabel="Carte de tes montées refaites" />
      </div>
      {views}
      <section aria-label="Montée choisie" className={`${card} space-y-2`}>
        <h2 className="text-xl font-bold leading-tight tabular-nums">{nameOf(sel)}</h2>
        <p className="text-sm text-slate-400">{formatNumber(sel.km, 1, 1)} km, {sel.passes.length} passages, meilleur temps {formatClock(best)}.</p>
        <Times passes={sel.passes} />
        <ol className="divide-y divide-slate-800">
          {sel.passes.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => onOpenActivity(p.activityId)} className="w-full min-h-[56px] py-2 text-left text-sm tabular-nums">
                <span className="flex items-baseline justify-between gap-3"><span className="text-slate-300">{fullDate(p.date)}</span><span className="text-base font-semibold">{formatClock(p.sec)}</span></span>
                <span className="flex items-baseline justify-between gap-3 text-slate-400"><span>{formatNumber((sel.gainM / p.sec) * 3600, 0)} m/h{p.hr ? `, ${p.hr} bpm` : ', sans fréquence cardiaque'}</span><span className={p.sec === best ? 'text-altyo-ok' : ''}>{p.sec === best ? 'meilleur temps' : `+ ${formatClock(p.sec - best)}`}</span></span>
              </button>
            </li>
          ))}
        </ol>
        <p className="text-sm text-slate-400">Neige, chaleur, sac et fatigue comptent autant que la forme.</p>
      </section>
      {climbs.length > 1 && (
        <section aria-label="Tes autres montées" className={`${card} space-y-1`}>
          <h2 className="text-lg font-bold">Tes montées refaites</h2>
          <ul className="divide-y divide-slate-800">
            {climbs.slice(0, 30).map((c) => <li key={c.id}><button type="button" aria-pressed={c === sel} onClick={() => { setId(c.id); window.scrollTo({ top: 0 }); }} className={`w-full min-h-[52px] flex items-center justify-between gap-3 text-left text-sm tabular-nums ${c === sel ? 'text-sky-400' : ''}`}><span className="font-semibold">{nameOf(c)}<span className="font-normal text-slate-400">, {formatNumber(c.km, 1, 1)} km</span></span><span className="shrink-0 text-slate-400">{c.passes.length} passages</span></button></li>)}
          </ul>
        </section>
      )}
      {activities.length > HISTORY_MAX && <p className="text-sm text-slate-400">{pluriel(`Seules tes ${HISTORY_MAX} dernières sorties comptent.`)}</p>}
    </div>
  );
}
