// @vitest-environment jsdom
// Deux téléphones reliés au même serveur (simulé) : une modification passe de l'un à l'autre, et la plus récente gagne.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ down: false, tables: { altyo_activities: new Map<string, any>(), altyo_sessions: new Map<string, any>() } as Record<string, Map<string, any>> }));
vi.mock('../lib/supabase', () => {
  const from = (table: string) => {
    let rows = [...(db.tables[table]?.values() ?? [])];
    const done = () => (db.down ? { data: null, error: { message: 'Failed to fetch' } } : { data: rows, error: null });
    const q: any = {
      select: (cols: string) => { if (cols.includes('at:extra')) rows = rows.map((r) => ({ track_hash: r.track_hash, at: r.extra?.updatedAt ?? null })); else if (cols !== '*' && cols.includes('title')) rows = rows.map(({ points, splits, ...r }) => r); return q; },
      eq: () => q, order: () => q, in: (k: string, v: string[]) => { rows = rows.filter((r) => v.includes(r[k])); return q; },
      range: async () => done(), maybeSingle: async () => (db.down ? done() : { data: null, error: null }), then: (ok: any) => Promise.resolve(done()).then(ok),
      upsert: async (list: any[]) => { if (db.down) return done(); list.forEach((r) => db.tables[table].set(r.track_hash ?? r.id, structuredClone(JSON.parse(JSON.stringify(r))))); return { error: null }; }
    };
    return q;
  };
  return { isCloudConfigured: true, supabase: { from } };
});
vi.mock('../data/storage', () => ({ idbGet: async () => undefined, idbPut: async () => {}, idbDelete: async () => {} }));
const { pushActivitiesToCloud, pushSessionsToCloud, flushPendingToCloud, pullWorkspaceFromCloud } = await import('../sync/cloudSync');
const { adoptActivity, adoptSession, changedElsewhere } = await import('../sync/versions');
const { pendingCount } = await import('../sync/pendingQueue');

const me: any = { id: '11111111-2222-3333-4444-555555555555', isDemo: false };
const S = 'aaaaaaaa-0000-4000-8000-000000000001';
const sess = (o: any = {}): any => ({ id: S, userId: me.id, date: '2026-12-30', sport: 'trail', title: 'Sortie', sessionType: 'EF', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 40, description: 'c', status: 'planned', ...o });
const act = (o: any = {}): any => ({ id: 'act_local', userId: me.id, title: 'Matin', sport: 'trail', date: '2026-12-20', durationSec: 60, distanceKm: 1, elevationGainM: 0, elevationLossM: 0, maxEleM: 0, minEleM: 0, avgSpeedKmh: 1, trainingLoad: 1, source: 'gps', hash: 'h1', points: [{ lat: 1, lon: 1, ele: 1 }], splits: [], ...o });

/** Un téléphone : son stockage est mis en place le temps d'une action. */
const phone = (activities: any[] = [], sessions: any[] = []) => {
  let store: Record<string, string> = {};
  const p = {
    activities, sessions,
    async use<T>(f: () => Promise<T>) { localStorage.clear(); Object.entries(store).forEach(([k, v]) => localStorage.setItem(k, v)); const r = await f(); store = { ...localStorage }; return r; },
    edit: (o: any) => p.use(async () => { p.sessions = p.sessions.map((s) => ({ ...s, ...o })); await pushSessionsToCloud(me, p.sessions); }),
    editOuting: (o: any) => p.use(async () => { p.activities = p.activities.map((a) => ({ ...a, ...o })); await pushActivitiesToCloud(me, p.activities); }),
    /** Comme à l'ouverture de l'appli : lire, réunir, renvoyer ce qui attend. */
    open: () => p.use(async () => {
      const r = await pullWorkspaceFromCloud(me, new Set(p.activities.map((a) => a.hash)));
      if (!r) return;
      const newer = changedElsewhere(me.id, r, (k) => p.activities.find((a) => a.hash === k)?.id ?? k);
      p.sessions = [...p.sessions.map((s) => (newer.has(s.id) ? adoptSession(s, r.sessions.find((x) => x.id === s.id)!) : s)), ...r.sessions.filter((x) => !p.sessions.some((s) => s.id === x.id))];
      p.activities = [...p.activities.map((a) => (newer.has(a.hash) ? adoptActivity(a, r.changed.find((x) => x.hash === a.hash)!) : a)), ...r.activities];
      await flushPendingToCloud(me, p);
    }),
    pending: () => p.use(async () => pendingCount(me.id))
  };
  return p;
};
const online = () => db.tables.altyo_sessions.get(S);

describe('deux téléphones, un compte', () => {
  let a: ReturnType<typeof phone>, b: ReturnType<typeof phone>;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-26T08:00:00Z'));
    db.down = false; Object.values(db.tables).forEach((t) => t.clear());
    a = phone([act()], [sess()]); b = phone();
    await a.edit({}); await a.editOuting({}); await b.open();
  });
  const later = (min: number) => vi.setSystemTime(Date.now() + min * 60_000);

  it('séance validée et sortie corrigée sur le premier : le second les reçoit, avec sa trace', async () => {
    expect(b.sessions[0].status).toBe('planned');
    later(5); await a.edit({ status: 'completed' }); await a.editOuting({ sport: 'hiking', title: 'Rando' });
    await b.open();
    expect(b.sessions[0]).toMatchObject({ status: 'completed', description: 'c' });
    expect(b.sessions[0]).not.toHaveProperty('updatedAt');
    expect(b.activities).toHaveLength(1);
    expect(b.activities[0]).toMatchObject({ sport: 'hiking', title: 'Rando', points: [{ lat: 1 }] });
  });

  it('validation annulée ailleurs : le lien vers la sortie et le ressenti partent aussi', async () => {
    later(5); await a.edit({ status: 'completed', completedActivityId: 'x' }); await b.open();
    b.sessions[0].rpe = 7;
    later(5); await a.edit({ status: 'planned', completedActivityId: undefined }); await b.open();
    expect(b.sessions[0]).toMatchObject({ status: 'planned' });
    expect(b.sessions[0].completedActivityId ?? b.sessions[0].rpe).toBeUndefined();
  });

  it('modifiée des deux côtés, le second hors ligne : la plus récente gagne, dans les deux sens', async () => {
    db.down = true; later(5); await b.edit({ title: 'Vieux B' });
    db.down = false; later(5); await a.edit({ title: 'Récent A' });
    await b.open();
    expect([b.sessions[0].title, online().title, await b.pending()]).toEqual(['Récent A', 'Récent A', 0]);

    later(5); await a.edit({ title: 'Vieux A' });
    db.down = true; later(5); await b.edit({ title: 'Récent B' });
    db.down = false; later(60); await b.open(); // renvoyée une heure après : c'est l'heure de la modification qui compte
    await a.open();
    expect([online().title, a.sessions[0].title, b.sessions[0].title, await b.pending()]).toEqual(['Récent B', 'Récent B', 'Récent B', 0]);
  });

  it('téléphone à l’heure en retard : sa modification, faite après avoir vu l’autre, passe quand même', async () => {
    later(60); await a.edit({ title: 'A' }); await b.open();
    later(-50); await b.edit({ title: 'B après A' });
    await a.open();
    expect(a.sessions[0].title).toBe('B après A');
  });

  it('modification gardée ici sans être envoyée : une lecture sans nouveauté ne l’efface pas', async () => {
    b.sessions[0] = { ...b.sessions[0], title: 'Local' };
    await b.open();
    expect(b.sessions[0].title).toBe('Local');
  });

  it('modifiée de nouveau pendant l’envoi : reste à envoyer', async () => {
    const { markPending, clearPending, loadPending } = await import('../sync/pendingQueue');
    localStorage.clear(); markPending(me.id, { sessions: [S] });
    const { at } = loadPending(me.id); later(1); markPending(me.id, { sessions: [S] });
    clearPending(me.id, { sessions: [S], at });
    expect(loadPending(me.id).sessions).toEqual([S]);
  });

  it('ligne envoyée par une ancienne version (sans date) : la version du téléphone reste', async () => {
    const { updatedAt, ...extra } = online().extra;
    db.tables.altyo_sessions.set(S, { ...online(), title: 'Ancienne appli', extra });
    await b.open();
    expect(b.sessions[0].title).toBe('Sortie');
  });
});
