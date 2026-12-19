import { describe, it, expect } from 'vitest';
import { densify, fetchOsmTrails, findSlopeSegments, searchOsmTrails, searchOwnTracks, type GeoPoint } from '../lib/segmentSearch';

const DEG_50M = 50 / 111195;
const T0 = Date.parse('2026-04-01T08:00:00Z');

// 1 km de plat, 600 m à +15 %, 1 km de plat ; un point tous les 50 m, 1 m/s en montée
function track(): GeoPoint[] {
  const legs = [{ m: 1000, g: 0 }, { m: 600, g: 0.15 }, { m: 1000, g: 0 }];
  let lat = 45, ele = 1000, t = T0;
  const out: GeoPoint[] = [{ lat, lon: 6, ele, time: new Date(t).toISOString() }];
  for (const l of legs) for (let i = 0; i < l.m / 50; i++) {
    lat += DEG_50M; ele += 50 * l.g; t += 50000; // 1 m/s
    out.push({ lat, lon: 6, ele, time: new Date(t).toISOString() });
  }
  return out;
}
const crit = { slopePct: 15, tolPct: 3, minLengthM: 400 };
const meta = { title: 'Test', source: 'trace' as const, slopeEstimated: false };

describe('Recherche de tronçons dans une trace', () => {
  const found = findSlopeSegments(track(), crit, meta);

  it('trouve la côte à 15 % et pas les parties plates', () => {
    expect(found).toHaveLength(1);
    expect(found[0].avgSlopePct).toBeGreaterThan(12);
    expect(found[0].avgSlopePct).toBeLessThan(18);
    expect(found[0].lengthM).toBeGreaterThanOrEqual(400);
    expect(found[0].startKm).toBeGreaterThan(0.8);
    expect(found[0].endKm).toBeLessThan(1.9);
  });

  it('durée réelle donnée seulement si la trace est horodatée', () => {
    expect(found[0].durationSec!).toBeGreaterThanOrEqual(390); // ≥ 400 m à 1 m/s
    const untimed = findSlopeSegments(track().map(({ time, ...p }) => p), crit, meta);
    expect(untimed[0].durationSec).toBeNull();
  });

  it('exigence de longueur trop grande ou pente absente : aucun résultat', () => {
    expect(findSlopeSegments(track(), { ...crit, minLengthM: 900 }, meta)).toEqual([]);
    expect(findSlopeSegments(track(), { slopePct: 30, tolPct: 3, minLengthM: 400 }, meta)).toEqual([]);
  });

  it('trace sans altitudes exploitables : comptée à part, pas de pente inventée', () => {
    const flat = track().map((p) => ({ ...p, ele: 0 }));
    const r = searchOwnTracks([{ id: 'a', title: 'Plate', date: '2026-04-01', points: flat }, { id: 'b', title: 'Côte', date: '2026-04-02', points: track() }], crit);
    expect(r.unusable).toBe(1);
    expect(r.found).toHaveLength(1);
    expect(r.found[0].activityId).toBe('b');
  });
});

describe('Sentiers OpenStreetMap', () => {
  const lat0 = 45, k = 0.15 * 111195; // relief fictif : +15 % vers le nord
  const terrain = (lat: number) => 1000 + (lat - lat0) * k;
  const north = Array.from({ length: 21 }, (_, i) => ({ lat: lat0 + i * DEG_50M, lon: 6 }));
  const ways = [
    { id: 1, name: 'Sentier du Nord', kind: 'path', geometry: north },
    { id: 2, kind: 'track', geometry: [...north].reverse() },                                  // même pente, parcouru en descente
    { id: 3, kind: 'path', geometry: north.map((p, i) => ({ lat: lat0, lon: 6 + i * 0.0007 })) } // plat
  ];

  it('retient les sentiers à ~15 % (dans les deux sens), pas le plat ; pente marquée estimée', () => {
    const r = searchOsmTrails(ways, (la) => terrain(la), crit);
    expect(r.found.map((f) => f.title).sort()).toEqual(['Sentier OSM n°2', 'Sentier « Sentier du Nord » (OSM)'].sort());
    expect(r.found.every((f) => f.slopeEstimated && f.source === 'osm')).toBe(true);
    expect(r.noElevation).toBe(0);
  });

  it('altitude du terrain pas encore chargée : sentier compté sans altitude, jamais deviné', () => {
    const r = searchOsmTrails(ways, () => null, crit);
    expect(r.found).toEqual([]);
    expect(r.noElevation).toBe(3);
  });

  it('densify : un tracé de 1 km à 2 sommets donne un point tous les 25 m', () => {
    const d = densify([{ lat: 45, lon: 6 }, { lat: 45 + 1000 / 111195, lon: 6 }]);
    expect(d.length).toBeGreaterThanOrEqual(40);
    expect(d.length).toBeLessThanOrEqual(42);
  });
});

describe('Appel Overpass', () => {
  const ok = (elements: unknown[]) => (async () => new Response(JSON.stringify({ elements }), { status: 200 })) as unknown as typeof fetch;

  it('envoie le centre et le rayon, ne garde que les chemins avec géométrie', async () => {
    let body = '';
    const f = (async (_u: string, init: RequestInit) => { body = String(init.body); return new Response(JSON.stringify({ elements: [
      { type: 'way', id: 5, tags: { highway: 'path', name: 'A' }, geometry: [{ lat: 45, lon: 6 }, { lat: 45.001, lon: 6 }] },
      { type: 'way', id: 6, tags: {}, geometry: [{ lat: 45, lon: 6 }] },
      { type: 'node', id: 7 }
    ] }), { status: 200 }); }) as unknown as typeof fetch;
    const r = await fetchOsmTrails(45.1, 6.2, 2000, f);
    expect(decodeURIComponent(body)).toContain('around:2000,45.10000,6.20000');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 5, name: 'A', kind: 'path' });
  });

  it('erreurs claires : surcharge, erreur serveur, réseau coupé', async () => {
    await expect(fetchOsmTrails(45, 6, 1000, (async () => new Response('', { status: 429 })) as unknown as typeof fetch)).rejects.toThrow(/surchargé/);
    await expect(fetchOsmTrails(45, 6, 1000, (async () => new Response('', { status: 500 })) as unknown as typeof fetch)).rejects.toThrow(/500/);
    await expect(fetchOsmTrails(45, 6, 1000, (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch)).rejects.toThrow(/Réseau indisponible/);
    await expect(fetchOsmTrails(45, 6, 1000, ok([]))).resolves.toEqual([]);
  });
});
