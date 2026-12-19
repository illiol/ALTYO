import type { ConflictResolutionItem, RacePlanRecord, SyncStatus } from '../types/racePlan';
import { deduplicateRacePlans } from '../types/racePlan';
export interface RacePlanStorageAdapter { readPlans(): Promise<RacePlanRecord[]>; writePlans(plans: RacePlanRecord[]): Promise<void>; }
export interface RacePlanRemoteAdapter { upsertPlans(plans: RacePlanRecord[]): Promise<RacePlanRecord[]>; fetchPlansSince(sinceIso: string | null): Promise<RacePlanRecord[]>; }
export interface SyncReport { plans: RacePlanRecord[]; conflicts: ConflictResolutionItem<RacePlanRecord>[]; pushedCount: number; pulledCount: number; }
export const markPlanForLocalUpdate = (p: RacePlanRecord, now = new Date().toISOString(), next: Extract<SyncStatus, 'pending_upsert' | 'pending_delete'> = 'pending_upsert'): RacePlanRecord => ({ ...p, localUpdatedAt: now, syncStatus: next, deletedAt: next === 'pending_delete' ? now : p.deletedAt });
export const resolvePlanConflict = (local: RacePlanRecord, choice: 'local' | 'remote', remote: RacePlanRecord, now = new Date().toISOString()): RacePlanRecord => choice === 'local' ? { ...local, localUpdatedAt: now, syncStatus: 'pending_upsert' } : { ...remote, localUpdatedAt: remote.updatedAt, syncStatus: 'synced' };
export async function syncRacePlans(local: RacePlanStorageAdapter, remote: RacePlanRemoteAdapter, lastSyncIso: string | null): Promise<SyncReport> {
  const byId = new Map(deduplicateRacePlans(await local.readPlans()).map((p) => [p.id, p]));
  const pending = [...byId.values()].filter((p) => p.syncStatus === 'pending_upsert' || p.syncStatus === 'pending_delete');
  const remoteRecords = await remote.fetchPlansSince(lastSyncIso);
  const remoteById = new Map(remoteRecords.map((r) => [r.id, r]));
  const conflicts: ConflictResolutionItem<RacePlanRecord>[] = [];
  const toPush: RacePlanRecord[] = [];
  for (const p of pending) {
    const r = remoteById.get(p.id);
    if (r && (Date.parse(r.updatedAt) || 0) > (Date.parse(p.localUpdatedAt) || 0)) {
      const c: RacePlanRecord = { ...p, syncStatus: 'conflict' };
      byId.set(p.id, c);
      conflicts.push({ id: p.id, local: c, remote: r });
    } else {
      toPush.push(p);
    }
  }
  let pushedCount = 0;
  if (toPush.length) {
    const pushed = await remote.upsertPlans(toPush);
    pushedCount = pushed.length;
    for (const item of pushed) byId.set(item.id, { ...item, localUpdatedAt: item.updatedAt, syncStatus: 'synced' });
  }
  let pulledCount = 0;
  for (const r of remoteRecords) {
    const loc = byId.get(r.id);
    if (!loc) { byId.set(r.id, { ...r, localUpdatedAt: r.updatedAt, syncStatus: 'synced' }); pulledCount++; continue; }
    if (loc.syncStatus === 'conflict') continue;
    const dirty = loc.syncStatus !== 'synced';
    if ((Date.parse(r.updatedAt) || 0) >= (Date.parse(loc.localUpdatedAt) || 0) && !dirty) {
      byId.set(r.id, { ...r, localUpdatedAt: r.updatedAt, syncStatus: 'synced' });
      pulledCount++;
    }
  }
  const plans = deduplicateRacePlans([...byId.values()]);
  await local.writePlans(plans);
  return { plans, conflicts, pushedCount, pulledCount };
}
