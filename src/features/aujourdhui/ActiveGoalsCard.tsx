import { daysUntil } from '../../components/ObjectiveCard';
import { isRace } from '../../domain/goalProgress';
import { formatNumber } from '../../lib/format';
import { fullDate } from '../../lib/journal';
import type { GoalItem } from '../../types/altyo';

/** Aujourd'hui : la prochaine course et les trois premiers défis. */
export function ActiveGoalsCard({ goals, today, onManage, onRaces }: { goals: GoalItem[]; today: string; onManage: () => void; onRaces: () => void }) {
  const race = goals.filter((g) => isRace(g) && g.deadline >= today).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const challenges = goals.filter((g) => !isRace(g));
  const left = race ? daysUntil(race.deadline, today) : null;
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Course et défis</h3>
        <button
          type="button"
          onClick={onManage}
          aria-label="Gérer mes défis"
          className="px-2 -mr-2 min-w-[48px] text-xs text-sky-400 hover:underline"
        >
          Gérer
        </button>
      </div>
      {race && (
        <button type="button" onClick={onRaces} className="w-full min-h-[48px] flex items-center justify-between gap-2 rounded-xl border border-slate-700 px-3 text-left text-sm">
          <span className="min-w-0"><span className="block font-semibold nom">{race.title}</span><span className="block text-sm text-slate-400">{fullDate(race.deadline)}</span></span>
          <span className="shrink-0 tabular-nums font-semibold text-sky-300">{left === 0 ? 'Jour J' : `J-${left}`}</span>
        </button>
      )}
      {challenges.length === 0 ? (
        <p className="text-sm text-slate-500">{race ? 'Aucun défi en cours.' : 'Aucune course ni défi pour le moment.'}</p>
      ) : (
        <div className="space-y-2.5">
          {challenges.slice(0, 3).map((g) => {
            const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
            return (
              <div key={g.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium pr-2 nom">{g.title}</span>
                  <span className="tabular-nums text-slate-400 shrink-0">
                    {formatNumber(g.currentValue)} / {formatNumber(g.targetValue)} {g.unit}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
