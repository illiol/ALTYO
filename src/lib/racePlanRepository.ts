import { supabase } from './supabase';
import { DEFAULT_PACING_PARAMETERS } from '../domain/pacingEngine';
import { deduplicateRacePlans, type RacePlanRecord, type SyncStatus } from '../types/racePlan';
import { resolvePlanConflict, syncRacePlans, type RacePlanRemoteAdapter, type RacePlanStorageAdapter, type SyncReport } from './racePlanSync';

const STORAGE_KEY = 'altyo.race_plans.v1';
const LAST_SYNC_KEY = 'altyo.race_plans.last_sync.v1';

interface RacePlanRow {
  id: string;
  user_id: string;
  activity_id: string | null;
  track_id: string | null;
  name: string;
  distance_m: number;
  elevation_gain_m: number;
  elevation_loss_m: number;
  elevation_source: string | null;
  target_duration_s: number | null;
  start_time_utc: string | null;
  pacing_params: RacePlanRecord['pacingParams'] | null;
  created_at: string;
  updated_at: string;
  local_updated_at: string | null;
  sync_status: SyncStatus | null;
  deleted_at: string | null;
}

function rowToRecord(row: RacePlanRow): RacePlanRecord {
  return {
    id: row.id,
    userId: row.user_id,
    activityId: row.activity_id,
    trackId: row.track_id,
    name: row.name,
    distanceM: Number(row.distance_m) || 0,
    elevationGainM: Number(row.elevation_gain_m) || 0,
    elevationLossM: Number(row.elevation_loss_m) || 0,
    elevationSource: row.elevation_source,
    targetDurationS: row.target_duration_s,
    startTimeUtc: row.start_time_utc,
    pacingParams: { ...DEFAULT_PACING_PARAMETERS, ...(row.pacing_params ?? {}) },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    localUpdatedAt: row.local_updated_at || row.updated_at,
    syncStatus: row.sync_status || 'synced',
    deletedAt: row.deleted_at,
  };
}

function recordToRow(rec: RacePlanRecord): RacePlanRow {
  return {
    id: rec.id,
    user_id: rec.userId,
    activity_id: rec.activityId,
    track_id: rec.trackId,
    name: rec.name,
    distance_m: rec.distanceM,
    elevation_gain_m: rec.elevationGainM,
    elevation_loss_m: rec.elevationLossM,
    elevation_source: rec.elevationSource,
    target_duration_s: rec.targetDurationS,
    start_time_utc: rec.startTimeUtc,
    pacing_params: rec.pacingParams,
    created_at: rec.createdAt,
    updated_at: rec.updatedAt,
    local_updated_at: rec.localUpdatedAt,
    sync_status: rec.syncStatus,
    deleted_at: rec.deletedAt,
  };
}

export const localRacePlanStorage: RacePlanStorageAdapter = {
  async readPlans() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as RacePlanRecord[];
      return deduplicateRacePlans(Array.isArray(parsed) ? parsed : []);
    } catch {
      return [];
    }
  },
  async writePlans(plans) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deduplicateRacePlans(plans)));
  },
};

export const supabaseRacePlanRemote: RacePlanRemoteAdapter = {
  async upsertPlans(plans) {
    if (!plans.length) return [];
    const rows = plans.map(recordToRow);
    const { data, error } = await supabase
      .from('race_plans')
      .upsert(rows, { onConflict: 'id' })
      .select('*');
    if (error) throw error;
    return (data as RacePlanRow[]).map(rowToRecord);
  },
  async fetchPlansSince(sinceIso) {
    let q = supabase.from('race_plans').select('*').order('updated_at', { ascending: true });
    if (sinceIso) q = q.gt('updated_at', sinceIso);
    const { data, error } = await q;
    if (error) throw error;
    return (data as RacePlanRow[]).map(rowToRecord);
  },
};

export async function runRacePlanSync(): Promise<SyncReport> {
  const lastSync = localStorage.getItem(LAST_SYNC_KEY);
  const report = await syncRacePlans(localRacePlanStorage, supabaseRacePlanRemote, lastSync);
  if (report.conflicts.length === 0) {
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  }
  return report;
}

export async function applyConflictChoice(
  planId: string,
  choice: 'local' | 'remote',
  remoteRecord: RacePlanRecord
): Promise<RacePlanRecord[]> {
  const current = await localRacePlanStorage.readPlans();
  const next = current.map((p) =>
    p.id === planId ? resolvePlanConflict(p, choice, remoteRecord) : p
  );
  await localRacePlanStorage.writePlans(next);
  return next;
}
