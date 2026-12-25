// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({ row: null as any, writes: 0, error: null as null | { message: string } }));
vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: { from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => (db.error ? { data: null, error: db.error } : { data: db.row, error: null }) }) }),
    // comme jsonb : les clés reviennent dans un autre ordre ; la date revient dans un autre format
    upsert: async (r: any) => { db.writes++; vi.setSystemTime(Date.now() + 1000); db.row = { updated_at: r.updated_at.replace('Z', '+00:00'), data: Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(r.data))).reverse()) }; return { error: null }; }
  }) }
}));
const { extrasOf, extrasPending, syncExtras } = await import('../sync/extrasSync');

const goals = (...ids: string[]) => ids.map((id) => ({ id, title: id }));
const ids = (l: { id: string }[]) => l.map((x) => x.id);
const phone = () => { // chaque téléphone a son propre stockage
  const store = new Map<string, string>();
  return async <T,>(f: () => Promise<T>) => { localStorage.clear(); store.forEach((v, k) => localStorage.setItem(k, v)); const r = await f(); store.clear(); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; store.set(k, localStorage.getItem(k)!); } return r; };
};

describe('objectifs, programmes, parcours, points et matériel en ligne', () => {
  beforeEach(() => { db.row = null; db.writes = 0; db.error = null; localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T10:00:00Z') }); });
  afterEach(() => vi.useRealTimers());

  it('n’envoie ni bien-être ni mémoire du coach', () => {
    expect(Object.keys(extrasOf({ goals: goals('a'), wellness: [{ id: 'w' }], coachMemory: [{ id: 'm' }] } as any)).sort()).toEqual(['deleted', 'gear', 'goals', 'guides', 'pois', 'programs', 'settings']);
  });
  it('premier envoi, puis plus rien à envoyer ; le contenu du téléphone n’est pas remplacé sans raison', async () => {
    const local = extrasOf({ goals: goals('a') });
    expect(extrasPending('u', local)).toBe(true);
    await syncExtras('u', local);
    expect(extrasPending('u', local)).toBe(false);
    expect(await syncExtras('u', local)).toBe(local); // même objet : pas de boucle d'écritures
    expect(db.writes).toBe(1);
  });
  it('téléphone neuf : tout revient, et l’espace vide n’efface pas le serveur', async () => {
    const A = phone(), B = phone();
    await A(() => syncExtras('u', extrasOf({ goals: goals('a', 'b'), gear: goals('g') })));
    const got = await B(() => syncExtras('u', extrasOf({})));
    expect(ids(got.goals)).toEqual(['a', 'b']);
    expect(ids(got.gear)).toEqual(['g']);
    expect(ids(db.row.data.goals)).toEqual(['a', 'b']);
  });
  it('deux téléphones modifiés chacun de leur côté : rien n’est perdu ; une suppression simple est suivie', async () => {
    const A = phone(), B = phone();
    await A(() => syncExtras('u', extrasOf({ goals: goals('a') })));
    const b = await B(() => syncExtras('u', extrasOf({})));
    await A(() => syncExtras('u', extrasOf({ goals: goals('a', 'a2') })));
    const both = await B(() => syncExtras('u', { ...b, goals: [...b.goals, ...goals('b2')] }));
    expect(ids(both.goals).sort()).toEqual(['a', 'a2', 'b2']);
    const a = await A(() => syncExtras('u', extrasOf({ goals: goals('a', 'a2') })));
    expect(ids(a.goals).sort()).toEqual(['a', 'a2', 'b2']);
    await A(() => syncExtras('u', { ...a, goals: a.goals.filter((g) => g.id !== 'a') }));
    expect(ids((await B(() => syncExtras('u', both))).goals).sort()).toEqual(['a2', 'b2']);
  });
  it('table absente ou serveur en panne : erreur, rien n’est écrit, tout reste « à envoyer »', async () => {
    db.error = { message: "Could not find the table 'public.altyo_extras'" };
    const local = extrasOf({ goals: goals('a') });
    await expect(syncExtras('u', local)).rejects.toThrow('altyo_extras');
    expect(db.writes).toBe(0);
    expect(extrasPending('u', local)).toBe(true);
  });
});
