import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { EXERCISES, exerciseOf, splitDose, type Exercise, type Pose, type Props } from '../data/exercises';
import { doseOf, nextDose, type Dose } from '../domain/strengthProgress';
import { formatNumber } from '../lib/format';
import { shortDate } from '../lib/journal';
import type { PlannedSession } from '../types/altyo';

/** Suivi des charges : absent dans les séances types, qui n'ont pas de date. */
export interface StrengthLog { sessions: PlannedSession[]; tired: boolean; onLog: (sessionId: string, exerciseId: string, dose: Dose) => void }

const doseText = (d: Dose, unit: string) => `${d.reps} ${unit}${d.kg ? ` à ${formatNumber(d.kg)} kg` : ''}`;

function Track({ e, line, session, log }: { e: Exercise; line: string; session: PlannedSession; log: StrengthLog }) {
  const dose = doseOf(line), done = session.sets?.[e.id], next = nextDose(line, session, log.sessions, log.tired), first = done ?? next?.aim;
  const [reps, setReps] = useState(String(first?.reps ?? dose?.reps ?? '')), [kg, setKg] = useState(first?.kg ? String(first.kg).replace('.', ',') : ''), [saved, setSaved] = useState(!!done);
  if (!dose) return null;
  const n = Number(reps), k = kg.trim() ? Number(kg.replace(',', '.')) : 0, ok = Number.isInteger(n) && n >= 1 && n <= 600 && k >= 0 && k <= 300;
  const input = 'mt-1 w-full min-h-[44px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-base text-slate-100 tabular-nums';
  return (
    <div className="rounded-xl border border-slate-700 p-3 space-y-2.5 text-sm text-slate-300">
      {next && <><p className="text-base font-semibold text-slate-100">Vise {doseText(next.aim, dose.unit)} par série</p><p>{next.why}</p><p className="text-slate-400">La dernière fois ({shortDate(next.last.date)}) : {doseText(next.last, dose.unit)}.</p></>}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-slate-400">{dose.unit === 's' ? 'Secondes par série' : 'Répétitions par série'}<input inputMode="numeric" value={reps} onChange={(x) => { setReps(x.target.value); setSaved(false); }} className={input} /></label>
        <label className="text-slate-400">Charge en kg<input inputMode="decimal" value={kg} placeholder="Sans" onChange={(x) => { setKg(x.target.value); setSaved(false); }} className={input} /></label>
      </div>
      {!ok && <p role="alert" className="text-amber-300">Répétitions : de 1 à 600. Charge : de 0 à 300 kg.</p>}
      <button type="button" disabled={!ok || saved} onClick={() => { log.onLog(session.id, e.id, { reps: n, ...(k ? { kg: k } : {}) }); setSaved(true); }} className="w-full min-h-[44px] rounded-xl border border-sky-500/50 text-sky-300 font-semibold disabled:opacity-60">{saved ? 'C’est noté' : 'Noter ce que j’ai fait'}</button>
    </div>
  );
}

const H = 100, W = 100, L = { torso: 24, arm: 11, thigh: 16, shank: 16, foot: 5 };
type Pt = [number, number];
const go = ([x, y]: Pt, deg: number, len: number): Pt => [x + Math.cos((deg * Math.PI) / 180) * len, y + Math.sin((deg * Math.PI) / 180) * len];

/** Articulations d'une pose, y vers le haut, sol à 0. */
export function joints({ a: [torso, ua, fa, t1, s1, t2, s2], x = 50, up = 0, arm2, toes = 0 }: Pose) {
  const hip: Pt = [0, 0], sh = go(hip, torso, L.torso), el = go(sh, ua, L.arm), ha = go(el, fa, L.arm);
  const k1 = go(hip, t1, L.thigh), f1 = go(k1, s1, L.shank), k2 = go(hip, t2, L.thigh), f2 = go(k2, s2, L.shank);
  const el2 = arm2 && go(sh, arm2[0], L.arm), ha2 = arm2 && el2 && go(el2, arm2[1], L.arm);
  const all = { hip, sh, el, ha, k1, f1, k2, f2, head: go(sh, torso, 9), t1: go(f1, toes, L.foot), t2: go(f2, toes, L.foot), ...(el2 && ha2 ? { el2, ha2 } : {}) };
  const low = Math.min(...Object.values(all).map((p) => p[1])), dx = x - f1[0], dy = up - low;
  return Object.fromEntries(Object.entries(all).map(([k, p]) => [k, [p[0] + dx, p[1] + dy] as Pt])) as Record<keyof typeof all, Pt>;
}

const at = (p: Pt) => `${p[0].toFixed(1)} ${(H - 5 - p[1]).toFixed(1)}`;
function Figure({ pose, props = {} }: { pose: Pose; props?: Props }) {
  const j = joints(pose), line = (...p: Pt[]) => `M${p.map(at).join('L')}`, mid: Pt = [(j.hip[0] + j.sh[0]) / 2, (j.hip[1] + j.sh[1]) / 2 + (pose.bow ?? 0) * 2];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={`M4 ${H - 2}H${W - 4}`} className="stroke-slate-700" strokeWidth="1.5" />
      {props.box && <rect x={props.box[0]} y={H - 3 - props.box[2]} width={props.box[1]} height={props.box[2]} rx="2" className="fill-slate-700" />}
      {props.ball && <circle cx={props.ball[0]} cy={H - 3 - props.ball[1]} r={props.ball[2]} className="fill-amber-400" />}
      {props.band && <path d={`M${props.band[0]} ${H - 5 - props.band[1]}L${at(j.ha)}`} className="stroke-amber-400" strokeWidth="1.8" strokeDasharray="3 3" />}
      <path d={line(j.hip, j.k2, j.f2, j.t2)} className="stroke-slate-500" strokeWidth="5" />
      {'ha2' in j && <path d={line(j.sh, j.el2, j.ha2)} className="stroke-slate-500" strokeWidth="4" />}
      <path d={line(j.hip, j.k1, j.f1, j.t1)} className="stroke-sky-400" strokeWidth="5" />
      <path d={`M${at(j.hip)}Q${at(mid)} ${at(j.sh)}`} className="stroke-sky-400" strokeWidth="6.5" />
      <path d={line(j.sh, j.el, j.ha)} className="stroke-sky-300" strokeWidth="4" />
      <circle cx={j.head[0]} cy={H - 5 - j.head[1]} r="5" className="fill-sky-300" />
      {props.weight && <circle cx={j.ha[0]} cy={H - 5 - j.ha[1]} r="4" className="fill-amber-400" />}
    </svg>
  );
}

function Sheet({ e }: { e: Exercise }) {
  const [a, b] = e.poses;
  return (
    <div className="py-3 space-y-3 text-sm text-slate-300">
      <div role="img" aria-label={`Dessin du mouvement : ${e.name}`} className="grid grid-cols-2 gap-2">
        {[a, b].map((p, i) => p && <div key={i} className={`rounded-xl bg-slate-950 border border-slate-800 p-2 ${b ? '' : 'col-span-2 mx-auto w-1/2'}`}><Figure pose={p} props={e.props} /><p className="text-sm text-center text-slate-400">{b ? (i ? '2. Mouvement' : '1. Départ') : 'Position à tenir'}</p></div>)}
      </div>
      <p>{e.why}</p>
      <ol className="list-decimal pl-5 space-y-1 text-slate-200">{e.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5">
        {([['À éviter', e.avoid], ['Plus facile', e.easier], ['Plus dur', e.harder], ['Repos', e.rest], ['Muscles', e.muscles]] as const).map(([k, v]) => [<dt key={k} className="text-slate-400">{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}
      </dl>
    </div>
  );
}

const Row = ({ e, name, dose, track }: { e: Exercise; name: string; dose?: string; track?: React.ReactNode }) => (
  <details className="group border-t border-slate-800 first:border-0">
    <summary className="min-h-[52px] py-2 flex items-center gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1 text-sm font-semibold text-slate-100">{name}{dose && <span className="block font-normal text-slate-300">{dose}</span>}</span>
      <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 transition group-open:rotate-90" aria-hidden="true" />
    </summary>
    {track}
    <Sheet e={e} />
  </details>
);

/** Exercices d'une séance : une ligne chacun, la fiche (dessin, consignes, versions) au toucher. */
export function ExerciseList({ exercises, session, log }: { exercises?: string[]; session?: PlannedSession; log?: StrengthLog }) {
  if (!exercises?.length) return null;
  return (
    <div role="group" aria-label="Exercices">
      {exercises.map((line, i) => {
        const e = exerciseOf(line), { name, dose } = splitDose(line);
        return e ? <Row key={i} e={e} name={name} dose={dose} track={session && log && <Track e={e} line={line} session={session} log={log} />} /> : <p key={i} className="py-3 text-sm text-slate-300 border-t border-slate-800 first:border-0">{line}</p>;
      })}
      <p className="pt-2 text-sm text-slate-400">Garde 2 répétitions en réserve à chaque série. Une douleur vive ou dans une articulation : arrête l’exercice.</p>
    </div>
  );
}

/** Toutes les fiches, par zone du corps. */
export const ExerciseGuide = () => (
  <>
    {[...new Set(EXERCISES.map((e) => e.zone))].map((z) => (
      <section key={z} aria-label={z}><h4 className="pt-2 text-sm font-semibold text-amber-300">{z}</h4>{EXERCISES.filter((e) => e.zone === z).map((e) => <Row key={e.id} e={e} name={e.name} />)}</section>
    ))}
  </>
);
