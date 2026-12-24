// @vitest-environment jsdom
// Réception des séances Garmin : boîte de réception simulée avec la même logique que supabase/functions/garmin-sync
// (lots de 10, confirmation « ack » au tour suivant). Rien ne doit se perdre si la synchro est interrompue.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const server = vi.hoisted(() => ({
  inbox: [] as { id: string; payload: any }[],
  calls: 0,
  failOnCall: 0
}));

vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: {
    functions: {
      invoke: vi.fn(async (_name: string, opts: { body: { ack: string[] } }) => {
        if (++server.calls === server.failOnCall) return { data: null, error: { message: 'réseau coupé' } };
        server.inbox = server.inbox.filter((r) => !opts.body.ack.includes(r.id));
        const batch = server.inbox.slice(0, 10);
        return { data: { activities: batch.map((r) => r.payload), ids: batch.map((r) => r.id), more: server.inbox.length > 10 }, error: null };
      })
    }
  }
}));

const { syncGarminInbox, garminToActivity, unreadableText } = await import('../lib/cloudServices');
const { mergeActivities } = await import('../lib/dedup');

const session = (i: number) => ({
  name: `Sortie ${i}`,
  sport: 'trail',
  points: [0, 1, 2].map((k) => ({
    lat: 44 + i / 100 + k * 0.01, lon: 6, ele: 1000 + k * 10, hr: 140,
    time: new Date(Date.UTC(2026, 9, 1 + i, 8, k * 5)).toISOString()
  })),
  summary: { distanceKm: 2.2, durationSec: 600, elevationGainM: 20, avgHr: 140, maxHr: 160, calories: 150 }
});

describe('Séances Garmin reçues (webhook → synchro)', () => {
  let saved: any[];
  const importBatch = (acts: any[]) => {
    const m = mergeActivities(saved, acts);
    saved = [...saved, ...m.added];
    return { imported: m.added.length, duplicates: m.duplicates };
  };
  beforeEach(() => {
    saved = [];
    server.calls = 0;
    server.failOnCall = 0;
    server.inbox = Array.from({ length: 25 }, (_, i) => ({ id: `s${i}`, payload: session(i) }));
  });

  it('trace illisible : confirmée pour ne pas bloquer la file, mais signalée par son nom', async () => {
    server.inbox = [{ id: 's0', payload: session(0) }, { id: 'vide', payload: { ...session(1), name: 'Tapis', points: [] } }];
    const r = await syncGarminInbox('u1', importBatch);
    expect(r).toMatchObject({ imported: 1, unreadable: ['Tapis'] });
    expect(server.inbox).toHaveLength(0);
    expect(unreadableText(r.unreadable)).toContain('1 séance illisible non importée (« Tapis »)');
    expect(unreadableText(undefined)).toBe('');
  });

  it('25 séances : 3 lots, tout est enregistré puis la boîte est vidée', async () => {
    const r = await syncGarminInbox('u1', importBatch);
    expect(r).toEqual({ imported: 25, duplicates: 0 });
    expect(saved).toHaveLength(25);
    expect(server.inbox).toHaveLength(0);
    expect(saved[0].source).toBe('garmin');
    expect(saved[0].avgHr).toBe(140); // chiffres de la montre appliqués
  });

  it('coupure en cours de route : rien n’est perdu, le lot non confirmé revient et ses doublons sont écartés', async () => {
    server.failOnCall = 2; // le 2e appel (qui confirme le lot 1) échoue
    const first = await syncGarminInbox('u1', importBatch);
    expect(first.stopped).toMatch(/réseau coupé/);
    expect(saved).toHaveLength(10);
    expect(server.inbox).toHaveLength(25); // le serveur n'a rien supprimé : lot 1 non confirmé

    const second = await syncGarminInbox('u1', importBatch);
    expect(second).toEqual({ imported: 15, duplicates: 10 });
    expect(saved).toHaveLength(25);
    expect(server.inbox).toHaveLength(0);
  });

  it('séance illisible : confirmée quand même, elle ne bloque pas la file', async () => {
    server.inbox[3].payload = { name: 'cassée', sport: 'trail', points: [] };
    const r = await syncGarminInbox('u1', importBatch);
    expect(r.imported).toBe(24);
    expect(server.inbox).toHaveLength(0);
  });

  it('boîte vide : rien à faire', async () => {
    server.inbox = [];
    expect(await syncGarminInbox('u1', importBatch)).toEqual({ imported: 0, duplicates: 0 });
  });

  it('une séance sans points GPS ne produit pas d’activité', () => {
    expect(() => garminToActivity({ name: 'x', sport: 'trail', points: [] } as any, 'u1')).toThrow();
  });
});
