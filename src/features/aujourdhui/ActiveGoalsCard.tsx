import type { GoalItem } from '../../types/altyo';

/** Aujourd'hui › Objectifs actifs : les trois premiers. */
export function ActiveGoalsCard({ goals, onManage }: { goals: GoalItem[]; onManage: () => void }) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Objectifs actifs</h3>
        <button
          type="button"
          onClick={onManage}
          className="px-2 -mr-2 min-w-[48px] text-xs text-sky-400 hover:underline"
        >
          Gérer
        </button>
      </div>
      {goals.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun objectif défini pour le moment.</p>
      ) : (
        <div className="space-y-2.5">
          {goals.slice(0, 3).map((g) => {
            const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
            return (
              <div key={g.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium pr-2 nom">{g.title}</span>
                  <span className="tabular-nums text-slate-400 shrink-0">
                    {g.currentValue} / {g.targetValue} {g.unit}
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
