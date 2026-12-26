import { useMemo, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { ZONE_COLOR, ZONE_TEXT, addDays, weekDays, weekStart } from '../../domain/planCalendar';
import type { Step } from '../../domain/sessionSteps';
import { ridgePoints } from '../../domain/weekRidge';
import { fmtDateFr, phaseLabel } from '../../lib/agenda';
import { formatDuration } from '../../lib/format';
import { activityTitle, shortDate } from '../../lib/journal';
import { pluriel } from '../../lib/pluriel';
import type { ActivityRecord, PlannedSession } from '../../types/altyo';
import { ACC, BG, LINE, MUT, TXT, Titre, smooth } from './dessin';
import { imageSommet } from './images';

// ---------- Agenda : la semaine ----------
export interface Jour { date: string; sessions: PlannedSession[]; extra?: ActivityRecord; title: string; min: number; zone?: PlannedSession['intensityZone']; done: boolean }

/** Les 7 jours de la semaine : la séance prévue, sinon la sortie faite, sinon rien. */
export function joursDeLaSemaine(sessions: PlannedSession[], activities: ActivityRecord[], today: string): Jour[] {
  return weekDays(today).map((date) => {
    const list = sessions.filter((s) => s.date === date && s.status !== 'rest');
    const main = [...list].sort((a, b) => b.targetDurationMin - a.targetDurationMin)[0];
    const extra = main ? undefined : activities.find((a) => a.date.slice(0, 10) === date);
    return {
      date, sessions: list, extra, zone: main?.intensityZone,
      title: main ? `${main.title}${list.length > 1 ? ` et ${list.length - 1} autre${list.length > 2 ? 's' : ''}` : ''}` : extra ? activityTitle(extra) : 'Repos',
      min: main ? list.reduce((t, s) => t + s.targetDurationMin, 0) : Math.round((extra?.durationSec ?? 0) / 60),
      done: main ? list.every((s) => s.status === 'completed') : !!extra
    };
  });
}

const H = 78, NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const XS: Record<string, number[]> = { sentier: [84, 112, 132, 112, 80, 72, 100], ligne: [78, 78, 112, 112, 78, 78, 112], axe: [84, 84, 84, 84, 84, 84, 84] };
// Repères de la semaine le long du tracé de l'image (en % de sa largeur et de sa hauteur), du bas vers le sommet
const SOMMET = [[80.8, 67], [59.7, 57.7], [44.7, 51.7], [41.5, 42.8], [32.6, 37.4], [31.2, 29.9], [36.5, 22]];

export function Semaine({ kind, theme, sessions, activities, today, target, detail }: { kind: string; theme: string; sessions: PlannedSession[]; activities: ActivityRecord[]; today: string; target: number; detail: (s: PlannedSession) => ReactNode }) {
  const days = useMemo(() => joursDeLaSemaine(sessions, activities, today), [sessions, activities, today]);
  const t = days.findIndex((d) => d.date === today);
  const [sel, setSel] = useState<number | null>(null);
  const doneMin = activities.filter((a) => weekStart(a.date.slice(0, 10)) === weekStart(today)).reduce((n, a) => n + a.durationSec / 60, 0);
  const planned = days.reduce((n, d) => n + d.sessions.reduce((x, s) => x + s.targetDurationMin, 0), 0);
  const of = target > 0 ? target * 60 : planned;
  const label = (d: Jour, i: number) => `${fmtDateFr(d.date)} : ${d.title}${d.min ? `, ${formatDuration(d.min * 60)}` : ''}${d.done ? ', fait' : ''}${i === t ? ', aujourd’hui' : ''}`;
  const color = (d: Jour) => (d.zone ? ZONE_COLOR[d.zone] : d.extra ? ACC : BG);
  const xs = XS[kind] ?? XS.axe, pts = xs.map((x, i) => [x, H / 2 + i * H] as [number, number]);
  const path = kind === 'sentier' ? smooth(pts) : `M${pts.map((p) => p.join(' ')).join('L')}`;
  const longest = Math.max(1, ...days.map((d) => d.min));

  return (
    <section aria-label="Ma semaine" className="space-y-3">
      <Titre note={`${formatDuration(doneMin * 60)}${of ? ` sur ${formatDuration(of * 60)}` : ''}`}>Semaine du {shortDate(weekStart(today))}</Titre>
      {kind === 'sommet' ? (
        <div className="relative -mx-4 sm:mx-0 overflow-hidden sm:rounded-2xl aspect-[390/500]">
          <img src={imageSommet(theme)} alt="" aria-hidden="true" className="absolute inset-x-0 top-0 w-full" />
          <div aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(rgb(var(--slate-950)), rgb(var(--slate-950) / 0) 16%, rgb(var(--slate-950) / 0) 82%, rgb(var(--slate-950)))' }} />
          {days.map((d, i) => (
            <button key={d.date} type="button" aria-label={label(d, i)} aria-pressed={sel === i} onClick={() => setSel(sel === i ? null : i)}
              className="absolute w-12 h-12 -ml-6 -mt-6 flex items-center justify-center" style={{ left: `${SOMMET[i][0]}%`, top: `${SOMMET[i][1] * 1.312}%` }}>
              <span aria-hidden="true" className={`rounded-full flex items-center justify-center text-sm font-bold ${i === t || sel === i ? 'w-9 h-9' : 'w-7 h-7'}`}
                style={{ background: color(d), color: d.zone ? ZONE_TEXT[d.zone] : d.extra ? BG : TXT, border: `3px ${d.done || d.date < today ? 'solid' : 'dashed'} ${i === t || sel === i ? TXT : BG}` }}>{'LMMJVSD'[i]}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="relative" style={{ height: 7 * H }}>
          <svg width="150" height={7 * H} viewBox={`0 0 150 ${7 * H}`} className="absolute left-0 top-0" aria-hidden="true">
            {kind !== 'axe' && <path d={path} fill="none" stroke="rgb(var(--slate-800))" strokeWidth={kind === 'sentier' ? 18 : 12} strokeLinecap="round" strokeLinejoin="round" />}
            <path d={path} fill="none" stroke={kind === 'axe' ? ACC : MUT} strokeWidth={kind === 'axe' ? 1.5 : 2} strokeDasharray={kind === 'axe' ? undefined : '3 6'} opacity="0.7" />
            {t > 0 && kind !== 'axe' && <path d={kind === 'sentier' ? smooth(pts.slice(0, t + 1)) : `M${pts.slice(0, t + 1).map((p) => p.join(' ')).join('L')}`} fill="none" stroke={ACC} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
            {days.map((d, i) => {
              const [x, y] = pts[i], rest = !d.min, r = rest ? 5 : kind === 'axe' ? 7 + (d.min / longest) * 9 : i === t ? 15 : 12;
              const p = { fill: rest || (!d.done && d.date >= today && i !== t) ? BG : color(d), stroke: rest ? MUT : i === t ? TXT : color(d), strokeWidth: 3, strokeDasharray: !rest && !d.done && d.date > today && kind !== 'axe' ? '4 3' : undefined };
              return kind === 'ligne' ? <rect key={i} x={x - r + 2} y={y - r + 2} width={2 * r - 4} height={2 * r - 4} {...p} /> : <circle key={i} cx={x} cy={y} r={r} {...p} />;
            })}
          </svg>
          {days.map((d, i) => (
            <button key={d.date} type="button" aria-label={label(d, i)} aria-pressed={sel === i} disabled={!d.min} onClick={() => setSel(sel === i ? null : i)}
              className="absolute inset-x-0 flex items-center text-left" style={{ top: i * H, height: H }}>
              <span className={`w-10 shrink-0 text-sm ${i === t ? 'font-bold' : 'text-slate-400'}`}>{NAMES[i]}</span>
              <span className="min-w-0 flex-1 pr-1" style={{ paddingLeft: kind === 'axe' ? 76 : Math.max(...xs.slice(Math.max(0, i - 1), i + 2)) - 10 }}>
                <span className={`text-base leading-tight ${d.min ? 'font-semibold' : 'text-slate-400'}`}>{d.title}</span>
                {d.min > 0 && <span className="flex items-center gap-1 text-sm text-slate-400">{formatDuration(d.min * 60)}{d.zone && `, zone ${d.zone.slice(1)}`}{d.done && <Check className="w-4 h-4 text-altyo-ok" aria-hidden="true" />}</span>}
                {kind === 'ligne' && d.min > 0 && <span aria-hidden="true" className="block h-1 mt-1" style={{ width: `${(d.min / longest) * 100}%`, background: color(d) }} />}
              </span>
            </button>
          ))}
        </div>
      )}
      {kind === 'sommet' && sel === null && <ul className="divide-y divide-slate-800">{[t, t + 1].filter((i) => days[i]).map((i) => <li key={i} className="py-2.5 flex justify-between gap-3"><span><span className="block text-sm text-slate-400">{i === t ? 'Aujourd’hui' : 'Demain'}{days[i].done && ', fait'}</span><span className="font-semibold nom">{days[i].title}</span></span><span className="self-center tabular-nums">{days[i].min ? formatDuration(days[i].min * 60) : ''}</span></li>)}</ul>}
      {sel !== null && (
        <div role="region" aria-label={`Détail, ${fmtDateFr(days[sel].date)}`} className="rounded-2xl bg-slate-900 border border-slate-700 p-4 space-y-3">
          <p className="text-sm text-slate-400 first-letter:capitalize">{fmtDateFr(days[sel].date)}</p>
          {days[sel].sessions.map((s) => <div key={s.id} className="space-y-2"><h3 className="text-base font-bold nom">{s.title}</h3>{detail(s)}</div>)}
          {!days[sel].sessions.length && <p className="text-sm">{days[sel].title}{days[sel].min ? `, ${formatDuration(days[sel].min * 60)}` : ''}</p>}
        </div>
      )}
      {sel === null && kind !== 'sommet' && <p className="text-sm text-slate-400">Touche un jour pour voir sa séance.</p>}
    </section>
  );
}

// ---------- Programme : le volume, semaine par semaine ----------
export interface SemaineProg { start: string; hours: number; phase: PlannedSession['phase'] }

/** Heures prévues par semaine et phase dominante, de la première à la dernière séance du programme. */
export function semainesDuProgramme(sessions: PlannedSession[]): SemaineProg[] {
  const list = sessions.filter((s) => s.status !== 'rest').sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return [];
  const out: SemaineProg[] = [];
  for (let start = weekStart(list[0].date); start <= list[list.length - 1].date; start = addDays(start, 7)) {
    const w = list.filter((s) => weekStart(s.date) === start), count = new Map<PlannedSession['phase'], number>();
    for (const s of w) count.set(s.phase, (count.get(s.phase) ?? 0) + 1);
    out.push({ start, hours: w.reduce((t, s) => t + s.targetDurationMin / 60, 0), phase: [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? out[out.length - 1]?.phase ?? 'developpement' });
  }
  return out;
}
const PHASE_OP: Record<PlannedSession['phase'], number> = { recuperation: 0.3, allegee: 0.42, developpement: 0.68, affutage: 0.85, competition: 1 };

export function Programme({ kind, sessions, today, goalDate }: { kind: string; sessions: PlannedSession[]; today: string; goalDate?: string }) {
  const weeks = useMemo(() => semainesDuProgramme(sessions), [sessions]);
  if (weeks.length < 2) return null;
  const W = 360, HH = 170, w = W / weeks.length, max = Math.max(...weeks.map((x) => x.hours)), now = weeks.findIndex((x) => x.start === weekStart(today));
  const ridge = kind === 'massif' ? ridgePoints(weeks.map((x) => x.hours), W, HH) : [];
  const runs: { from: number; to: number; phase: PlannedSession['phase'] }[] = [];
  weeks.forEach((x, i) => { const r = runs[runs.length - 1]; if (r?.phase === x.phase) r.to = i + 1; else runs.push({ from: i, to: i + 1, phase: x.phase }); });
  const phases = [...new Set(weeks.map((x) => x.phase))], nx = (now + 0.5) * w, ny = now < 0 ? 0 : HH - Math.max(0.08, weeks[now].hours / max) * HH * 0.92;
  const days = goalDate && goalDate >= today ? Math.round((Date.parse(goalDate) - Date.parse(today)) / 86400000) : null;
  return (
    <section aria-label="Volume du programme" className="space-y-2">
      <Titre note={days !== null ? `J-${days}` : undefined}>{kind === 'massif' || !goalDate ? `${weeks.length} semaines à gravir` : `Vers le ${shortDate(goalDate)}`}</Titre>
      <p className="text-sm text-slate-400">La hauteur donne le volume prévu de la semaine.</p>
      <svg viewBox={`0 -34 ${W} ${HH + 56}`} className="w-full h-auto" role="img" aria-label={`Heures prévues par semaine, ${weeks.length} semaines, de ${formatDuration(Math.min(...weeks.map((x) => x.hours)) * 3600)} à ${formatDuration(max * 3600)}`}>
        {kind === 'massif' && <clipPath id="massif"><path d={`M${ridge.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}V${HH}H0Z`} /></clipPath>}
        <g clipPath={kind === 'massif' ? 'url(#massif)' : undefined}>
          {kind === 'massif' && runs.map((r) => <rect key={r.from} x={r.from * w} y="0" width={(r.to - r.from) * w} height={HH} fill={ACC} opacity={PHASE_OP[r.phase]} />)}
          {kind !== 'massif' && weeks.map((x, i) => (
            <rect key={i} x={i * w + w * 0.15} y={HH - Math.max(2, (x.hours / max) * HH * 0.92)} width={w * 0.7} height={Math.max(2, (x.hours / max) * HH * 0.92)} rx={Math.min(4, w * 0.2)} fill={ACC} opacity={PHASE_OP[x.phase]} />))}
        </g>
        <path d={`M0 ${HH}H${W}`} stroke={LINE} />
        {now >= 0 && <g><path d={`M${nx} -14V${ny}`} stroke={TXT} strokeWidth="1.5" /><circle cx={nx} cy={ny} r="4.5" fill={BG} stroke={TXT} strokeWidth="2" /><text x={Math.min(W - 40, Math.max(40, nx))} y="-20" fontSize="13" fontWeight="600" textAnchor="middle" fill={TXT}>Tu es ici</text></g>}
        <text x="0" y={HH + 18} fontSize="13" fill={MUT}>{shortDate(weeks[0].start)}</text><text x={W} y={HH + 18} fontSize="13" textAnchor="end" fill={MUT}>{shortDate(goalDate ?? weeks[weeks.length - 1].start)}</text>
      </svg>
      <ul className="divide-y divide-slate-800">
        {phases.map((p) => <li key={p} className="flex items-center gap-3 py-2.5"><span aria-hidden="true" className="w-3 h-6 rounded" style={{ background: ACC, opacity: PHASE_OP[p] }} /><span className="flex-1 font-semibold">{phaseLabel(p)}</span><span className="tabular-nums">{pluriel(`${weeks.filter((x) => x.phase === p).length} semaine(s)`)}</span></li>)}
      </ul>
    </section>
  );
}

// ---------- Séance : le déroulé par zones ----------
interface Bloc { min: number; zone: Step['zone'] }
/** Répétitions et récupérations séparées ; un bloc sans répétition reste entier. La récupération est dessinée en zone 1. */
export function blocsDe(steps: Step[]): Bloc[] {
  return steps.flatMap<Bloc>((s) => (s.reps ? Array.from({ length: s.reps.n * 2 - 1 }, (_, i) => (i % 2 ? { min: s.reps!.rest, zone: 'Z1' as const } : { min: s.reps!.effort, zone: s.zone })) : [{ min: s.min, zone: s.zone }]));
}

export function Seance({ kind, steps }: { kind: string; steps: Step[] }) {
  const b = blocsDe(steps).filter((x) => x.min > 0), total = b.reduce((t, x) => t + x.min, 0);
  if (!total) return null;
  const W = 360, L = 26, SH = kind === 'blocs' ? 120 : 130, x = (m: number) => L + (m / total) * (W - L), y = (z: string) => SH - 14 - (Number(z[1]) - 1) * ((SH - 28) / 4);
  let m = 0;
  const at = b.map((k) => { const from = m; m += k.min; return { ...k, x0: x(from), x1: x(m), y: y(k.zone) }; });
  const h = kind === 'colonnes' ? 13 : 15;
  return (
    <svg viewBox={`0 0 ${W} ${SH + 20}`} className="w-full h-auto" role="img" aria-label={`Déroulé par zones : ${steps.map((s) => `${s.label}, ${s.min} min en zone ${s.zone[1]}`).join(' ; ')}`}>
      {[1, 2, 3, 4, 5].map((z) => <g key={z}>{kind !== 'blocs' && <path d={`M${L} ${y(`Z${z}`)}H${W}`} stroke={LINE} />}<text x="0" y={y(`Z${z}`) + 4} fontSize="12" fill={MUT}>Z{z}</text></g>)}
      {kind === 'partition' && <path d={at.map((k, i) => `${i ? 'L' : 'M'}${k.x0 + 2} ${k.y}L${k.x1 - 2} ${k.y}`).join('')} fill="none" stroke={MUT} strokeWidth="1.5" />}
      {kind === 'courbe' && <path d={at.map((k, i) => `${i ? 'L' : 'M'}${k.x0} ${k.y}H${k.x1}`).join('')} fill="none" stroke={TXT} strokeWidth="1.2" />}
      {at.map((k, i) => {
        const wd = Math.max(1.5, k.x1 - k.x0 - 1.5), c = ZONE_COLOR[k.zone];
        if (kind === 'blocs') return <rect key={i} x={k.x0} y={k.y - 10} width={wd} height={SH - k.y + 6} fill={c} />;
        if (kind === 'courbe') return <path key={i} d={`M${k.x0} ${k.y}H${k.x1}`} stroke={c} strokeWidth="3.5" />;
        return <g key={i}>{kind === 'colonnes' && <rect x={k.x0} y={k.y} width={wd} height={SH - 4 - k.y} fill={c} opacity="0.3" />}<rect x={k.x0} y={k.y - h / 2} width={wd} height={h} rx={Math.min(h / 2, wd / 2)} fill={c} /></g>;
      })}
      <path d={`M${L} ${SH - 3}H${W}`} stroke={LINE} />
      <text x={L} y={SH + 14} fontSize="12" fill={MUT}>0 min</text><text x={W} y={SH + 14} fontSize="12" textAnchor="end" fill={MUT}>{Math.round(total)} min</text>
    </svg>
  );
}
