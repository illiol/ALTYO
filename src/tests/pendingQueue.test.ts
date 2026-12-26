// @vitest-environment jsdom
// Lot 5 : un envoi raté reste dans la file d'attente et repart au rejeu ; rien n'est perdu, rien n'est envoyé deux fois pour rien.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const net = vi.hoisted(() => ({ down: false, sent: [] as string[][] }));
vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: {
    from: (table: string) => ({
      upsert: async (rows: any[]) => {
        if (net.down) throw new Error('Failed to fetch');
        net.sent.push(rows.map((r) => `${table}:${r.id ?? r.track_hash}`));
        return { error: null };
      },
      delete: () => ({ eq: () => ({ in: async () => ({ error: null }) }) })
    })
  }
}));
const idb = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../data/storage', () => ({ idbGet: async (k: string) => idb.get(k), idbPut: async (k: string, v: unknown) => { idb.set(k, structuredClone(v)); }, idbDelete: async (k: string) => { idb.delete(k); } }));
const { pushActivitiesToCloud, pushSessionsToCloud, flushPendingToCloud, queueMissing } = await import('../sync/cloudSync');
const { loadPending, pendingCount } = await import('../sync/pendingQueue');
const { isProfileDirty } = await import('../sync/profileQueue');

const profile: any = { id: '11111111-2222-3333-4444-555555555555', isDemo: false };
const act = (id: string, title = 't'): any => ({ id, title, sport: 'trail', date: '2026-12-10', durationSec: 60, distanceKm: 1, elevationGainM: 0, elevationLossM: 0, maxEleM: 0, minEleM: 0, avgSpeedKmh: 1, trainingLoad: 1, source: 'gpx', hash: `h-${id}`, points: [], splits: [] });
const sess = (id: string): any => ({ id, userId: profile.id, date: '2026-12-10', sport: 'trail', title: 's', sessionType: 'e', phase: 'developpement', targetDurationMin: 30, intensityZone: 'Z2', targetLoad: 1, description: '', status: 'planned' });
const nothing = { activities: [], changed: [], sessions: [], hashes: [], versions: {}, known: {} };
const S1 = 'aaaaaaaa-0000-4000-8000-000000000001';

describe('File d’attente de synchronisation', () => {
  beforeEach(() => { localStorage.clear(); idb.clear(); net.down = false; net.sent = []; });

  it('envoi réussi : rien ne reste dans la file', async () => {
    await pushActivitiesToCloud(profile, [act('a')]);
    await pushSessionsToCloud(profile, [sess(S1)]);
    expect(pendingCount(profile.id)).toBe(0);
  });

  it('hors ligne : les éléments restent « à envoyer » ; au retour du réseau, leur version actuelle part', async () => {
    net.down = true;
    await pushActivitiesToCloud(profile, [act('a')]);
    await pushSessionsToCloud(profile, [sess(S1)]);
    expect(loadPending(profile.id)).toMatchObject({ activities: ['a'], sessions: [S1] });
    net.down = false;
    const left = await flushPendingToCloud(profile, { activities: [act('a', 'titre corrigé')], sessions: [sess(S1)] });
    expect(left).toBe(0);
    expect(net.sent.flat()).toEqual(['altyo_activities:h-a', `altyo_sessions:${S1}`]);
  });

  it('stockage du téléphone plein : la file reste en mémoire, est copiée à part, et repart après un redémarrage', async () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    net.down = true;
    await pushActivitiesToCloud(profile, [act('a')]);
    expect(pendingCount(profile.id)).toBe(1); // avant : 0, la sortie n'était plus jamais renvoyée
    await vi.waitFor(() => expect(idb.size).toBe(1));
    full.mockRestore();
    net.down = false;
    vi.resetModules(); // redémarrage : la mémoire est vide, seule la copie reste
    const again = await import('../sync/cloudSync');
    expect(await again.flushPendingToCloud(profile, { activities: [act('a')], sessions: [] })).toBe(0);
    expect(net.sent.flat()).toEqual(['altyo_activities:h-a']);
    expect(idb.size).toBe(0);
  });

  it('élément supprimé entre-temps : sort de la file sans rien envoyer', async () => {
    net.down = true;
    await pushActivitiesToCloud(profile, [act('a')]);
    net.down = false;
    expect(await flushPendingToCloud(profile, { activities: [], sessions: [] })).toBe(0);
    expect(net.sent).toEqual([]);
  });

  it('séances d’avant la v4.7 (identifiant non UUID) : jamais mises en file, la base les refuserait', async () => {
    net.down = true;
    await pushSessionsToCloud(profile, [sess('sess_123')]);
    expect(pendingCount(profile.id)).toBe(0);
  });

  it('historique : envoyé par lots de 10 ; un lot refusé reste à envoyer, avec la raison en clair', async () => {
    const all = Array.from({ length: 25 }, (_, i) => act(`n${i}`));
    await pushActivitiesToCloud(profile, all);
    expect(net.sent.map((l) => l.length)).toEqual([10, 10, 5]);
    net.down = true;
    await pushActivitiesToCloud(profile, all.slice(0, 3));
    expect(pendingCount(profile.id)).toBe(3);
  });

  it('première lecture réussie : ce que le serveur n’a pas est remis en file, une seule fois', () => {
    const ws = { activities: [act('a'), act('b')], sessions: [sess(S1)] };
    queueMissing(profile, ws, { ...nothing, hashes: ['h-a'] });
    expect(loadPending(profile.id)).toMatchObject({ activities: ['b'], sessions: [S1] });
    expect(isProfileDirty(profile.id)).toBe(true);
    localStorage.removeItem(`altyo.syncQueue.v1.${profile.id}`);
    queueMissing(profile, ws, nothing); // sinon une sortie supprimée ailleurs repartirait en ligne
    expect(pendingCount(profile.id)).toBe(0);
  });
});
