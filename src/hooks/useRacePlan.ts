import { useCallback, useEffect, useMemo, useState } from 'react';
import { computePacingPlan, DEFAULT_PACING_PARAMETERS } from '../domain/pacingEngine';
import { applyConflictChoice, localRacePlanStorage, runRacePlanSync } from '../lib/racePlanRepository';
import { markPlanForLocalUpdate } from '../lib/racePlanSync';
import type { ConflictResolutionItem, PacingParameters, PacingPlanResult, RacePlanRecord, TrackPoint, WaypointInput } from '../types/racePlan';

export function useRacePlan(points: TrackPoint[], waypoints: WaypointInput[] = [], elevationSource?: string) {
  const [plans, setPlans] = useState<RacePlanRecord[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ConflictResolutionItem<RacePlanRecord>[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    localRacePlanStorage.readPlans().then((loaded) => {
      if (!active) return;
      setPlans(loaded);
      const firstActive = loaded.find((p) => !p.deletedAt);
      if (firstActive) setActivePlanId((cur) => cur ?? firstActive.id);
    });
    return () => { active = false; };
  }, []);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId && !p.deletedAt) ?? null,
    [plans, activePlanId]
  );

  const startTimeMs = useMemo(
    () => (activePlan?.startTimeUtc ? Date.parse(activePlan.startTimeUtc) || null : null),
    [activePlan?.startTimeUtc]
  );

  const pacingPlan: PacingPlanResult = useMemo(
    () => computePacingPlan(points, waypoints, startTimeMs, activePlan?.pacingParams ?? DEFAULT_PACING_PARAMETERS, elevationSource ?? activePlan?.elevationSource ?? undefined),
    [points, waypoints, startTimeMs, activePlan?.pacingParams, activePlan?.elevationSource, elevationSource]
  );

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      const report = await runRacePlanSync();
      setPlans(report.plans);
      setConflicts(report.conflicts);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Erreur de synchronisation');
    } finally {
      setSyncing(false);
    }
  }, []);

  const updateActivePacingParams = useCallback(async (patch: Partial<PacingParameters>) => {
    if (!activePlan) return;
    const updated: RacePlanRecord = markPlanForLocalUpdate({
      ...activePlan,
      pacingParams: {
        ...activePlan.pacingParams,
        ...patch,
        slopeThresholds: { ...activePlan.pacingParams.slopeThresholds, ...patch.slopeThresholds },
        vapCoefficients: { ...activePlan.pacingParams.vapCoefficients, ...patch.vapCoefficients },
        fatigue: { ...activePlan.pacingParams.fatigue, ...patch.fatigue },
      },
    });
    const next = plans.map((p) => (p.id === updated.id ? updated : p));
    setPlans(next);
    await localRacePlanStorage.writePlans(next);
  }, [activePlan, plans]);

  const resolveConflict = useCallback(async (planId: string, choice: 'local' | 'remote', remoteRecord: RacePlanRecord) => {
    const next = await applyConflictChoice(planId, choice, remoteRecord);
    setPlans(next);
    setConflicts((cur) => cur.filter((c) => c.id !== planId));
  }, []);

  return {
    plans: plans.filter((p) => !p.deletedAt),
    activePlan,
    setActivePlanId,
    pacingPlan,
    conflicts,
    syncing,
    syncError,
    syncNow,
    updateActivePacingParams,
    resolveConflict,
  };
}
