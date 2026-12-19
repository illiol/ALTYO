import type { ConflictResolutionItem, PacingParameters, PacingPlanResult, RacePlanRecord } from '../types/racePlan';

interface Props {
  plans: RacePlanRecord[];
  activePlan: RacePlanRecord | null;
  onSelectPlan: (id: string) => void;
  pacingPlan: PacingPlanResult;
  waypointCount?: number;
  conflicts: ConflictResolutionItem<RacePlanRecord>[];
  syncing: boolean;
  syncError: string | null;
  onSyncNow: () => void;
  onUpdatePacingParams: (patch: Partial<PacingParameters>) => void;
  onResolveConflict: (planId: string, choice: 'local' | 'remote', remote: RacePlanRecord) => void;
}

export function RacePlanCockpitPanel({
  plans,
  activePlan,
  onSelectPlan,
  pacingPlan,
  conflicts,
  syncing,
  syncError,
  onSyncNow,
  onUpdatePacingParams,
  onResolveConflict,
  waypointCount,
}: Props) {
  const totalMin = Math.round(pacingPlan.totalDurationS / 60);

  return (
    <section className="space-y-3 rounded-xl border border-slate-700/60 bg-slate-900/70 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Plan de course"
          value={activePlan?.id ?? ''}
          onChange={(e) => onSelectPlan(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
        >
          {plans.length === 0 && <option value="">Aucun plan local</option>}
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.syncStatus})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onSyncNow}
          disabled={syncing}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white disabled:opacity-50"
        >
          {syncing ? 'Sync…' : 'Synchroniser'}
        </button>
      </div>

      {syncError && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-2.5 py-1.5 text-rose-200">
          {syncError}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-slate-950/70 p-2">
          <div className="text-slate-400">Durée estimée</div>
          <div className="font-semibold text-slate-100">{totalMin} min</div>
        </div>
        <div className="rounded-lg bg-slate-950/70 p-2">
          <div className="text-slate-400">Waypoints</div>
          <div className="font-semibold text-slate-100">{waypointCount ?? 0}</div>
        </div>
        <div className="rounded-lg bg-slate-950/70 p-2">
          <div className="text-slate-400">Source MNT</div>
          <div className="truncate font-semibold text-slate-100">
            {activePlan?.elevationSource ?? 'trace'}
          </div>
        </div>
      </div>

      {activePlan && (
        <label className="flex items-center justify-between gap-3 text-xs text-slate-300">
          <span>Fatigue / km</span>
          <input
            type="range"
            min={0}
            max={0.05}
            step={0.002}
            value={activePlan.pacingParams.fatigue.distanceFactorPerKm}
            onChange={(e) =>
              onUpdatePacingParams({
                fatigue: {
                  ...activePlan.pacingParams.fatigue,
                  distanceFactorPerKm: Number(e.target.value),
                },
              })
            }
          />
        </label>
      )}

      {conflicts.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-950/40 p-2.5">
          <div className="font-medium text-amber-200">
            Conflits de synchronisation ({conflicts.length})
          </div>
          {conflicts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-amber-100">{c.local.name}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onResolveConflict(c.id, 'local', c.remote)}
                  className="rounded bg-amber-600 px-2 py-1 text-white"
                >
                  Garder local
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict(c.id, 'remote', c.remote)}
                  className="rounded bg-slate-700 px-2 py-1 text-white"
                >
                  Prendre distant
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
