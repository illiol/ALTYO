import { describe, expect, it } from 'vitest';
import { computePacingPlan, DEFAULT_PACING_PARAMETERS, haversineDistanceM } from '../domain/pacingEngine';
import { deduplicateRacePlans, normalizeShortName, type RacePlanRecord } from '../types/racePlan';
import { resolvePlanConflict, syncRacePlans } from '../lib/racePlanSync';
describe('pacingEngine', () => {
  it('haversine et garde-fous', () => {
    expect(haversineDistanceM({ lat: 44.56, lon: 6.49, elevationM: 1200 }, { lat: 44.57, lon: 6.49, elevationM: 1250 })).toBeGreaterThan(1000);
    expect(haversineDistanceM({ lat: 999, lon: 6.49, elevationM: null }, { lat: 44.57, lon: 6.49, elevationM: 1250 })).toBe(0);
  });
  it('sans altitude et déduplication', () => {
    const p = computePacingPlan([{ lat: 44.56, lon: 6.49, elevationM: null }, { lat: 44.565, lon: 6.49, elevationM: null }]);
    expect(p.quality.hasElevationData).toBe(false);
    expect(normalizeShortName('Ravitaillement Col des Muandes')).toHaveLength(15);
    const base: RacePlanRecord = { id: 'p1', userId: 'u1', activityId: null, trackId: 't1', name: 'A', distanceM: 1000, elevationGainM: 100, elevationLossM: 100, elevationSource: null, targetDurationS: null, startTimeUtc: null, pacingParams: DEFAULT_PACING_PARAMETERS, createdAt: '2026-12-19T08:00:00Z', updatedAt: '2026-12-19T08:00:00Z', localUpdatedAt: '2026-12-19T08:00:00Z', syncStatus: 'synced', deletedAt: null };
    expect(deduplicateRacePlans([base, { ...base, name: 'B', localUpdatedAt: '2026-12-19T09:00:00Z' }])[0].name).toBe('B');
  });
  it('conflit sans écrasement', async () => {
    const loc: RacePlanRecord = { id: 'pc', userId: 'u1', activityId: null, trackId: null, name: 'Local', distanceM: 1000, elevationGainM: 100, elevationLossM: 100, elevationSource: null, targetDurationS: null, startTimeUtc: null, pacingParams: DEFAULT_PACING_PARAMETERS, createdAt: '2026-12-19T08:00:00Z', updatedAt: '2026-12-19T08:00:00Z', localUpdatedAt: '2026-12-19T08:05:00Z', syncStatus: 'pending_upsert', deletedAt: null };
    const rem: RacePlanRecord = { ...loc, name: 'Remote', updatedAt: '2026-12-19T09:00:00Z', localUpdatedAt: '2026-12-19T09:00:00Z', syncStatus: 'synced' };
    let db = [loc];
    const r = await syncRacePlans({ readPlans: async () => db, writePlans: async (n) => { db = n; } }, { upsertPlans: async (x) => x, fetchPlansSince: async () => [rem] }, null);
    expect(r.conflicts).toHaveLength(1);
    expect(resolvePlanConflict(r.plans[0], 'remote', rem).name).toBe('Remote');
  });
});
