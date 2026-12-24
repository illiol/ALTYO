import { describe, it, expect, vi } from 'vitest';
import { applyLeg, lineOf, newNode, snapLeg, type PlanNode } from '../lib/pathSnap';
import type { LonLat } from '../lib/routePlanner';

const A: LonLat = [6.5, 44.56], B: LonLat = [6.51, 44.57], C: LonLat = [6.52, 44.58]; // points fictifs, secteur d'Embrun
const near = (p: LonLat, m: number): LonLat => [p[0], p[1] + m / 111195];
const reply = (coordinates: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify({ geometry: { type: 'LineString', coordinates } }), { status })) as unknown as typeof fetch;
const path: LonLat[] = [near(A, 20), [6.503, 44.565], near(B, 40)];

describe('suivre les sentiers', () => {
  it('demande un itinéraire piéton, le plus court, en longitude,latitude', async () => {
    const f = reply(path);
    expect(await snapLeg(A, B, undefined, f)).toEqual({ line: path });
    const u = new URL((f as any).mock.calls[0][0]);
    expect(u.origin + u.pathname).toBe('https://data.geopf.fr/navigation/itineraire');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ resource: 'bdtopo-valhalla', profile: 'pedestrian', optimization: 'shortest', start: '6.500000,44.560000', end: '6.510000,44.570000', crs: 'EPSG:4326' });
  });

  it('point à plus de 150 m d’un chemin : on ne le déplace pas', async () => {
    expect(await snapLeg(A, B, undefined, reply([A, near(B, 149)]))).toHaveProperty('line');
    expect(await snapLeg(A, B, undefined, reply([A, near(B, 160)]))).toEqual({ why: 'aucun' });
    expect(await snapLeg(A, B, undefined, reply([near(A, 160), B]))).toEqual({ why: 'aucun' });
  });

  it('chaque échec a sa raison, sans exception', async () => {
    expect(await snapLeg(A, B, undefined, reply(null, 404))).toEqual({ why: 'aucun' });
    expect(await snapLeg(A, [7.75, 46.02], undefined, reply(null, 404))).toEqual({ why: 'etranger' }); // Zermatt
    expect(await snapLeg(A, B, undefined, reply(null, 503))).toEqual({ why: 'reseau' });
    expect(await snapLeg(A, B, undefined, reply(null, 429))).toEqual({ why: 'reseau' });
    expect(await snapLeg(A, B, undefined, reply([['x', 1], B]))).toEqual({ why: 'reseau' }); // réponse illisible
    expect(await snapLeg(A, B, undefined, (async () => { throw new TypeError('hors ligne'); }) as any)).toEqual({ why: 'reseau' });
    const never = ((_u: string, o: RequestInit) => new Promise((_, ko) => o.signal!.addEventListener('abort', () => ko(new Error('abort'))))) as any;
    expect(await snapLeg(A, B, undefined, never, 20)).toEqual({ why: 'reseau' }); // délai dépassé
  });

  it('range les réponses : départ et étapes se posent sur le chemin, jonctions sans doublon', () => {
    let n: PlanNode[] = [newNode(0, A, true, true), newNode(1, B, false, true), newNode(2, C, false, true)];
    expect(lineOf(n)).toEqual([A, B, C]); // en attendant : ligne droite
    n = applyLeg(n, 1, { line: path });
    expect(n[0].pt).toEqual(path[0]);
    expect(n[1]).toMatchObject({ pt: path[2], state: 'sentier' });
    n = applyLeg(n, 2, { line: [path[2], C] });
    expect(lineOf(n)).toEqual([...path, C]);
    expect(applyLeg(n.slice(0, 2), 2, { line: path })).toHaveLength(2); // étape annulée entre-temps
  });

  it('échec : l’étape reste où elle a été posée, en ligne droite', () => {
    const n = applyLeg([newNode(0, A, true, true), newNode(1, B, false, true)], 1, { why: 'aucun' });
    expect(n[1]).toMatchObject({ pt: B, state: 'droit', why: 'aucun' });
    expect(lineOf(n)).toEqual([A, B]);
  });
});
