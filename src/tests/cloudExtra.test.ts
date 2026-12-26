// @vitest-environment jsdom
// Synchro cloud des champs « extra » : envoyés quand la colonne existe, repli sans elle (migration 20261218 pas encore passée).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = vi.hoisted(() => ({ rows: [] as any[][], failFirstWithExtra: false }));

vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: {
    from: () => ({
      upsert: async (rows: any[]) => {
        calls.rows.push(rows);
        if (calls.failFirstWithExtra && 'extra' in rows[0]) {
          return { error: { message: "Could not find the 'extra' column of 'altyo_activities' in the schema cache" } };
        }
        return { error: null };
      },
      delete: () => ({ eq: () => ({ in: async () => ({ error: null }) }) })
    })
  }
}));

const { pushActivitiesToCloud } = await import('../sync/cloudSync');

const profile: any = { id: '11111111-2222-3333-4444-555555555555', isDemo: false };
const act: any = {
  id: 'a', title: 't', sport: 'ski_touring', date: '2026-02-10', durationSec: 100, distanceKm: 1, elevationGainM: 10, elevationLossM: 10,
  maxEleM: 1, minEleM: 0, avgSpeedKmh: 1, trainingLoad: 1, source: 'garmin', hash: 'h', points: [], splits: [],
  maxHr: 170, calories: 400, skiPhases: [{ kind: 'montee', startIdx: 0, endIdx: 5, manual: true }]
};

describe('Synchro cloud : colonne extra', () => {
  beforeEach(() => { calls.rows = []; calls.failFirstWithExtra = false; });

  it('envoie FC max, calories et phases corrigées ; n’inclut pas ce qui n’existe pas', async () => {
    await pushActivitiesToCloud(profile, [act]);
    expect(calls.rows).toHaveLength(1);
    expect(calls.rows[0][0].extra).toEqual({ maxHr: 170, calories: 400, skiPhases: act.skiPhases, updatedAt: expect.any(Number) });
  });

  it('colonne absente côté base : nouvel envoi sans extra, la synchro n’est pas perdue', async () => {
    calls.failFirstWithExtra = true;
    await pushActivitiesToCloud(profile, [act]);
    expect(calls.rows).toHaveLength(2);
    expect('extra' in calls.rows[1][0]).toBe(false);
    expect(calls.rows[1][0].sport).toBe('ski_touring');
  });
});
