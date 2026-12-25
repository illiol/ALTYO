import { Target, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SPORTS_CATALOG, getSportById } from '../../data/sportsCatalog';
import { fullDate } from '../../lib/journal';
import type { GoalItem, SportId } from '../../types/altyo';
import { formatNumber } from '../../lib/format';
import { toIso } from '../../domain/planCalendar';
import { isRace } from '../../domain/goalProgress';
import { pluriel } from '../../lib/pluriel';

/** Saisie d’un défi. L'état vit dans App : la saisie en cours survit au changement d'onglet. */
export function useGoalForm() {
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalSport, setNewGoalSport] = useState<SportId>('trail');
  const [newGoalTarget, setNewGoalTarget] = useState(100);
  const [newGoalUnit, setNewGoalUnit] = useState('km');
  const [newGoalDeadline, setNewGoalDeadline] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 2);
    return toIso(d);
  });
  return { newGoalTitle, setNewGoalTitle, newGoalSport, setNewGoalSport, newGoalTarget, setNewGoalTarget, newGoalUnit, setNewGoalUnit, newGoalDeadline, setNewGoalDeadline };
}

interface Props {
  form: ReturnType<typeof useGoalForm>;
  goals: GoalItem[];
  userId: string;
  onGoals: (change: (goals: GoalItem[]) => GoalItem[]) => void;
  onRaces: () => void; // les courses se préparent dans Plan › Programme
}

/** Moi › Défis : cumuls à atteindre (km, D+, heures, séances) et leur avancement. */
export function GoalsPanel({ form, goals: all, userId, onGoals, onRaces }: Props) {
  const goals = all.filter((g) => !isRace(g)), raceCount = all.length - goals.length;
  const { newGoalTitle, setNewGoalTitle, newGoalSport, setNewGoalSport, newGoalTarget, setNewGoalTarget, newGoalUnit, setNewGoalUnit, newGoalDeadline, setNewGoalDeadline } = form;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    const g: GoalItem = {
      id: `goal_${Date.now()}`,
      userId,
      category: 'distance', // l'unité choisie décide de ce qui est compté (applyActivitiesToGoals)
      sport: newGoalSport,
      title: newGoalTitle.trim(),
      targetValue: Number(newGoalTarget) || 50,
      currentValue: 0,
      unit: newGoalUnit,
      deadline: newGoalDeadline,
      completed: false
    };
    onGoals((goals) => [g, ...goals]);
    setNewGoalTitle('');
  };

  return (
    <>
      <form
        onSubmit={submit}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs"
      >
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Target className="w-4 h-4 text-emerald-400" /> Ajouter un défi
        </h2>
        <p className="text-slate-400">Un total à atteindre : il avance tout seul à chaque sortie.</p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-slate-400">Nom</span>
            <input
              type="text"
              placeholder="Cumuler 150 km ce mois"
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            />
          </label>
          <label className="block space-y-1">
          <span className="text-slate-400">Sport</span>
          <select
            value={newGoalSport}
            onChange={(e) => setNewGoalSport(e.target.value as SportId)}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
          >
            {Object.values(SPORTS_CATALOG).map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.label}
              </option>
            ))}
          </select>
          </label>
          <fieldset>
          <legend className="text-slate-400 mb-1">À atteindre</legend>
          <div className="flex gap-2">
            <input
              type="number"
              aria-label="Valeur à atteindre"
              value={newGoalTarget}
              onChange={(e) => setNewGoalTarget(Number(e.target.value))}
              className="w-24 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            />
            <select
              aria-label="Unité"
              value={newGoalUnit}
              onChange={(e) => setNewGoalUnit(e.target.value)}
              className="flex-1 px-2 py-2 rounded-xl bg-slate-950 border border-slate-800"
            >
              <option value="km">km</option>
              <option value="m D+">m D+</option>
              <option value="h">heures</option>
              <option value="séances">séances</option>
            </select>
          </div>
          </fieldset>
        </div>
        <label className="block space-y-1">
          <span className="text-slate-400">Échéance</span>
          <input type="date" required value={newGoalDeadline} onChange={(e) => setNewGoalDeadline(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800" />
        </label>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
        >
          Créer le défi
        </button>
      </form>

      <p className="text-sm text-slate-400">
        Une course à préparer ? <button type="button" onClick={onRaces} className="text-left min-h-[44px] underline underline-offset-2 text-sky-300">C’est dans Plan › Programme{raceCount > 0 ? pluriel(` : ${raceCount} course(s) enregistrée(s)`) : ''}</button>
      </p>

      {goals.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
          <h3 className="text-sm font-semibold">Mes défis</h3>
          <div className="space-y-3">
            {goals.map((g) => {
              const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
              return (
                <div key={g.id} className="space-y-1 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-medium nom">
                      {g.title} ({getSportById(g.sport).label})
                      {g.deadline && <span className="block font-normal text-slate-400">avant le {fullDate(g.deadline)}</span>}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-slate-400">
                        {formatNumber(g.currentValue)} / {formatNumber(g.targetValue)} {g.unit} ({pct}{' '}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => { if (window.confirm(`Supprimer le défi « ${g.title} » et son avancement ?`)) onGoals((all) => all.filter((x) => x.id !== g.id)); }}
                        aria-label={`Supprimer le défi ${g.title}`}
                        className="w-12 h-12 -my-3 shrink-0 flex items-center justify-center text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
