import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { daysUntil } from '../../components/ObjectiveCard';
import { getSportById } from '../../data/sportsCatalog';
import { isRace, shiftedProgram } from '../../domain/goalProgress';
import { NEED_SESSION, raceNeeds, type RaceNeed, type TargetRace } from '../../domain/targetRace';
import { formatNumber } from '../../lib/format';
import { fullDate } from '../../lib/journal';
import type { GoalItem, PlannedSession, TrainingProgram } from '../../types/altyo';

const KIND_LABEL = { montee: 'Montée', descente: 'Descente', plat: 'Plat' } as const;
const dash = (v: number | null, unit = '') => (v == null ? 'indisponible' : `${v}${unit}`);

function Profile({ race }: { race: TargetRace }) {
  if (!race.profile || race.profile.length < 2) return null;
  const eles = race.profile.map((p) => p.ele), lo = Math.min(...eles), span = Math.max(10, Math.max(...eles) - lo), end = race.profile[race.profile.length - 1].km || 1;
  const pts = race.profile.map((p) => `${((p.km / end) * 400).toFixed(1)},${(70 - ((p.ele - lo) / span) * 58).toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 400 76" className="w-full h-20 rounded-lg bg-slate-950" role="img" aria-label="Profil altimétrique de la course">
      <polyline points={pts} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="1.5" />
    </svg>
  );
}

function NeedRow({ need, race, onAccept, onDismiss }: { need: RaceNeed; race: TargetRace; onAccept: (date: string) => void; onDismiss: () => void }) {
  const [date, setDate] = useState('');
  if (race.dismissedNeeds.includes(need.id)) return null;
  const done = race.acceptedNeeds.includes(need.id);
  return (
    <li className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1">
      <div className="font-semibold text-slate-100">{need.label}</div>
      <div className="text-slate-400">Pourquoi : {need.reason}</div>
      {done ? (
        <div className="text-emerald-400">Séance ajoutée au plan.</div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={`Date de la séance ${need.label}`} className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
          <button type="button" disabled={!date} onClick={() => onAccept(date)} className="px-3 py-1 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold disabled:opacity-40">Accepter</button>
          <button type="button" onClick={onDismiss} className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300">Refuser</button>
        </div>
      )}
    </li>
  );
}

/** Tout ce que le GPX dit de la course, et les séances qu'elle demande. */
function RaceDetails({ goal, race, onUpdate, onAddSession }: { goal: GoalItem; race: TargetRace; onUpdate: (g: GoalItem) => void; onAddSession: (s: PlannedSession) => void }) {
  const { needs, missing } = raceNeeds(race);
  const setRace = (r: TargetRace) => onUpdate({ ...goal, race: r });
  const accept = (need: RaceNeed, date: string) => {
    const t = NEED_SESSION[need.id];
    onAddSession({
      id: crypto.randomUUID(), userId: goal.userId, date, sport: goal.sport, title: t.title, sessionType: t.sessionType,
      phase: 'developpement', targetDurationMin: t.min, intensityZone: t.zone, targetLoad: Math.round(t.min * 0.85),
      description: `${need.reason}. Course : ${race.name}.`, exercises: t.exercises, status: 'planned'
    });
    setRace({ ...race, acceptedNeeds: [...race.acceptedNeeds, need.id] });
  };

  return (
    <div className="space-y-3 pt-2 text-xs text-slate-300">
      <p className="text-sm text-slate-400">D− {dash(race.lossM, ' m')} · altitude min / max / moyenne : {dash(race.minEleM, ' m')} / {dash(race.maxEleM, ' m')} / {dash(race.avgEleM, ' m')}{race.hasElevation ? ' (dénivelés sur altitude lissée)' : ''}</p>
      <Profile race={race} />
      {race.slopeBands && (
        <table className="w-full text-left">
          <thead className="text-slate-500"><tr><th>Pente</th><th>En montée</th><th>En descente</th></tr></thead>
          <tbody>{race.slopeBands.map((b) => <tr key={b.label} className="border-t border-slate-800"><td>{b.label}</td><td>{formatNumber(b.upKm)} km</td><td>{formatNumber(b.downKm)} km</td></tr>)}</tbody>
        </table>
      )}
      {race.segments && (
        <details>
          <summary className="cursor-pointer text-slate-100">Découpage ({race.segments.length} tronçons)</summary>
          <ul className="mt-1 space-y-0.5">
            {race.segments.map((s, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{KIND_LABEL[s.kind]} km {s.startKm}–{s.endKm}</span>
                <span>{s.kind === 'descente' ? `-${s.lossM}` : `+${s.gainM}`} m · {formatNumber(s.avgSlopePct)} %</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {race.keyPoints.length > 0 && (
        <div>
          <p className="text-slate-100">Points clés</p>
          <ul className="space-y-0.5">{race.keyPoints.map((k, i) => <li key={i}>{k.name}{k.type ? ` (${k.type})` : ''} · {k.kmFromStart == null ? 'hors tracé' : `km ${k.kmFromStart}`}{k.eleM != null ? ` · ${Math.round(k.eleM)} m` : ''}</li>)}</ul>
        </div>
      )}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={race.technical} onChange={(e) => setRace({ ...race, technical: e.target.checked })} /> Terrain technique (le GPX ne le dit pas)
      </label>
      {needs.length > 0 && (
        <div>
          <p className="text-slate-100 mb-1">Besoins d’entraînement proposés</p>
          <ul className="space-y-2">
            {needs.map((n) => (
              <NeedRow key={n.id} need={n} race={race} onAccept={(d) => accept(n, d)} onDismiss={() => setRace({ ...race, dismissedNeeds: [...race.dismissedNeeds, n.id] })} />
            ))}
          </ul>
        </div>
      )}
      {missing.length > 0 && (
        <details className="text-slate-500">
          <summary className="cursor-pointer">Données manquantes ({missing.length})</summary>
          <ul className="list-disc pl-4 mt-1 space-y-0.5">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </details>
      )}
      <p className="text-slate-500">Seuils de détection initiaux, à vérifier.</p>
    </div>
  );
}

const when = (date: string, today: string) => {
  const d = date ? daysUntil(date, today) : null;
  return d == null ? 'Date à renseigner' : d > 0 ? `dans ${d} jour${d > 1 ? 's' : ''}` : d === 0 ? 'aujourd’hui' : 'passée';
};

/** Plan › Programme : les courses à préparer. Une course vient du GPX lu dans le formulaire, avec ou sans programme. */
export function RaceList({ time, goals, programs, today, onPrepare, onUpdate, onDelete, onAddSession }: {
  time?: { id: string; text: string | null } | null; // temps estimé de la prochaine course à pied (Coach › Ton point d'étape)
  goals: GoalItem[]; programs: TrainingProgram[]; today: string; onPrepare: (g: GoalItem) => void; onUpdate: (g: GoalItem) => void; onDelete: (g: GoalItem) => void; onAddSession: (s: PlannedSession) => void;
}) {
  const races = goals.filter(isRace).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
  if (!races.length) return null;
  return (
    <section aria-label="Mes courses" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-sm">
      <h2 className="text-base font-bold">Mes courses</h2>
      <ul className="space-y-2">
        {races.map((g) => {
          const late = shiftedProgram(g, programs, today);
          return (
          <li key={g.id} className="rounded-xl border border-slate-700 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold nom">{g.title}</h3>
                <p className="text-sm text-slate-400">{getSportById(g.sport).label}{g.race ? ` · ${formatNumber(g.race.distanceKm)} km · D+ ${dash(g.race.gainM, ' m')}` : ''} · {when(g.deadline, today)}</p>
                {time?.id === g.id && time.text && <p className="text-sm text-slate-200">Temps estimé : <strong>{time.text}</strong></p>}
              </div>
              <button type="button" onClick={() => onDelete(g)} aria-label={`Supprimer la course ${g.title}`} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-rose-400"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex-1 min-w-[9rem] text-slate-400">Date de la course
                <input type="date" value={g.deadline} onChange={(e) => onUpdate({ ...g, deadline: e.target.value })} className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100" />
              </label>
              <button type="button" onClick={() => onPrepare(g)} className="min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">{late ? 'Refaire le programme' : 'Préparer cette course'}</button>
            </div>
            {late && (
              <p role="status" className="text-amber-300">
                Ton programme « <span className="nom">{late.title}</span> » vise encore le {fullDate(late.goalDate)}, pas le {fullDate(g.deadline)}. Refais-le pour que l’affûtage tombe au bon moment : tu choisiras de remplacer l’ancien ou de le garder.
              </p>
            )}
            {g.race && (
              <details>
                <summary className="cursor-pointer py-3 text-sky-300">Profil, montées et entraînement conseillé</summary>
                <RaceDetails goal={g} race={g.race} onUpdate={onUpdate} onAddSession={onAddSession} />
              </details>
            )}
          </li>
          );
        })}
      </ul>
    </section>
  );
}
