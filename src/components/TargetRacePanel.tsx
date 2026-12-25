import { GpxDropzone } from './GpxDropzone';
import { useState } from 'react';
import type { GoalItem, PlannedSession, SportId } from '../types/altyo';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { NEED_SESSION, analyseRoute, parseRouteGpx, raceNeeds, type RaceNeed, type TargetRace } from '../domain/targetRace';
import { formatNumber } from '../lib/format';
import { errorText } from '../lib/errorText';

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

function RaceCard({ goal, onUpdate, onAddSession }: { goal: GoalItem; onUpdate: (g: GoalItem) => void; onAddSession: (s: PlannedSession) => void }) {
  const race = goal.race!;
  const { needs, missing } = raceNeeds(race);
  const setRace = (r: TargetRace) => onUpdate({ ...goal, race: r });
  const accept = (need: RaceNeed, date: string) => {
    const t = NEED_SESSION[need.id];
    onAddSession({
      id: `race_${goal.id}_${need.id}_${Date.now()}`, userId: goal.userId, date, sport: goal.sport, title: t.title, sessionType: t.sessionType,
      phase: 'developpement', targetDurationMin: t.min, intensityZone: t.zone, targetLoad: Math.round(t.min * 0.85),
      description: `${need.reason}. Course cible : ${race.name}.`, exercises: t.exercises, status: 'planned'
    });
    setRace({ ...race, acceptedNeeds: [...race.acceptedNeeds, need.id] });
  };

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs text-slate-300">
      <div>
        <h3 className="text-sm font-semibold text-slate-100 nom">{goal.title}</h3>
        <p className="text-slate-400">{goal.deadline ? `Le ${new Date(goal.deadline).toLocaleDateString('fr-FR')} · ` : ''}{formatNumber(race.distanceKm)} km · D+ {dash(race.gainM, ' m')} · D- {dash(race.lossM, ' m')}</p>
        <p className="text-slate-400">Altitude min / max / moyenne : {dash(race.minEleM, ' m')} / {dash(race.maxEleM, ' m')} / {dash(race.avgEleM, ' m')}{race.hasElevation ? ' (D+ et D- sur altitude lissée)' : ''}</p>
      </div>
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
      <p className="text-slate-500">Seuils de détection initiaux, à vérifier. La course reste sur cet appareil (et dans la sauvegarde JSON).</p>
    </div>
  );
}

export function TargetRacePanel({ goals, userId, onAddGoal, onUpdateGoal, onAddSession }: {
  goals: GoalItem[]; userId: string; onAddGoal: (g: GoalItem) => void; onUpdateGoal: (g: GoalItem) => void; onAddSession: (s: PlannedSession) => void;
}) {
  const [date, setDate] = useState('');
  const [sport, setSport] = useState<SportId>('trail');
  const [error, setError] = useState('');
  const races = goals.filter((g) => g.race);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const race = analyseRoute(parseRouteGpx(await file.text()));
      onAddGoal({ id: `goal_${Date.now()}`, userId, category: 'competition', sport, title: race.name, targetValue: 1, currentValue: 0, unit: 'course', deadline: date, completed: false, race });
    } catch (e: any) {
      setError(errorText(e));
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-xs">
        <h3 className="text-sm font-semibold">Course cible (GPX)</h3>
        <p className="text-slate-400">Importe le tracé de ta course : ALTYO en tire le profil, les montées et descentes, et les besoins d’entraînement à valider.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date de la course" className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
          <select value={sport} onChange={(e) => setSport(e.target.value as SportId)} aria-label="Sport de la course" className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1">
            {Object.values(SPORTS_CATALOG).map((sp) => <option key={sp.id} value={sp.id}>{sp.label}</option>)}
          </select>
        </div>
        <GpxDropzone onFile={onFile} />
        {error && <p className="text-rose-400">{error}</p>}
      </div>
      {races.map((g) => <RaceCard key={g.id} goal={g} onUpdate={onUpdateGoal} onAddSession={onAddSession} />)}
    </div>
  );
}
