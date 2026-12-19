export type SyncStatus = 'synced' | 'pending_upsert' | 'pending_delete' | 'conflict';
export type WaypointType = 'aid_station' | 'water' | 'cutoff' | 'hazard' | 'summit';
export type TerrainCategory = 'flat' | 'climb_moderate' | 'climb_steep' | 'descent_rolling' | 'descent_technical';
export type CutoffRisk = 'ok' | 'tight' | 'at_risk' | 'missed' | 'unknown';
export interface TrackPoint { lat: number; lon: number; elevationM: number | null; distanceFromStartM?: number; timestampMs?: number; }
export interface ElevationQualityReport { hasElevationData: boolean; missingElevationRatio: number; outlierCount: number; source?: string; warnings: string[]; }
export interface PacingParameters { baseFlatSpeedMps: number; smoothingWindowM: number; maxSpikeGradePct: number; slopeThresholds: { flatMaxAbsPct: number; steepClimbMinPct: number; technicalDescentMinAbsPct: number; }; vapCoefficients: Record<TerrainCategory, number>; technicalityFactor: number; fatigue: { enabled: boolean; distanceFactorPerKm: number; elevationFactorPer1000mDPlus: number; maxFatigueMultiplier: number; }; }
export interface WaypointInput { id: string; type: WaypointType; name: string; shortName?: string; lat: number; lon: number; distanceFromStartM: number; elevationM?: number | null; stopDurationS: number; cutoffTimeMs?: number | null; sortOrder?: number; }
export interface SegmentPacingResult { index: number; startDistanceM: number; endDistanceM: number; distanceM: number; elevationGainM: number; elevationLossM: number; avgGradePct: number; terrainCategory: TerrainCategory; vapFactor: number; fatigueMultiplier: number; movingDurationS: number; stopDurationS: number; elapsedDurationS: number; remainingDistanceM: number; etaMs: number | null; cutoffMarginS: number | null; cutoffRisk: CutoffRisk; waypointId?: string; }
export interface PacingPlanResult { totalDistanceM: number; totalElevationGainM: number; totalElevationLossM: number; totalMovingDurationS: number; totalStopDurationS: number; totalDurationS: number; segments: SegmentPacingResult[]; quality: ElevationQualityReport; assumptions: string[]; }
export interface RacePlanRecord { id: string; userId: string; activityId: string | null; trackId: string | null; name: string; distanceM: number; elevationGainM: number; elevationLossM: number; elevationSource: string | null; targetDurationS: number | null; startTimeUtc: string | null; pacingParams: PacingParameters; createdAt: string; updatedAt: string; localUpdatedAt: string; syncStatus: SyncStatus; deletedAt: string | null; }
export interface ConflictResolutionItem<T> { id: string; local: T; remote: T; }
export const normalizeShortName = (v?: string | null, fb = '') => (v ?? fb).trim().replace(/\s+/g, ' ').slice(0, 15);
export function deduplicateRacePlans(records: RacePlanRecord[]): RacePlanRecord[] {
  const m = new Map<string, RacePlanRecord>();
  for (const r of records) {
    const prev = m.get(r.id);
    if (!prev || (Date.parse(r.localUpdatedAt || r.updatedAt) || 0) >= (Date.parse(prev.localUpdatedAt || prev.updatedAt) || 0)) m.set(r.id, r);
  }
  return [...m.values()];
}
