// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MAX_TILES, bboxOf, planRect, downloadTiles, reconcileZones, verifyZone, zoneCheck, zoneContains, zoneCoverage, forgetZone, loadZones, planTiles, reliefSaved, reliefTiles, rememberZone, zoneContent, tileOf, tileUrl, wrapUrl, SCHEME, type Zone } from '../lib/offlineTiles';
import type { LonLat } from '../lib/routePlanner';

const north = (m: number): LonLat => [6, 45 + m / 111195];

describe('tuiles hors ligne', () => {
  beforeEach(() => localStorage.clear());
  it('numéro de tuile : valeurs connues', () => {
    expect(tileOf(0, 0, 1)).toEqual({ z: 1, x: 1, y: 1 });
    const t = tileOf(2.3522, 48.8566, 12); // Paris
    expect(t).toEqual({ z: 12, x: 2074, y: 1409 });
  });
  it('tracé le long d’un bord de tuile : les deux côtés sont gardés à chaque zoom (écran à moitié vide avant)', () => {
    for (const x of [6.5038, 6.4996]) {
      const { tiles } = planTiles([[x, 44.56], [x, 44.62]], 11, 16);
      const has = (l: number, z: number) => tiles.some((t) => { const u = tileOf(l, 44.59, z); return t.z === z && t.x === u.x && t.y === u.y; });
      for (let z = 11; z <= 16; z++) for (const side of [-1, 1]) expect(has(x + side * 0.005, z), `zoom ${z}`).toBe(true); // 400 m à l'est et à l'ouest
    }
  });
  it('couloir : tuiles autour du tracé, sans doublon', () => {
    const { tiles, zmax } = planTiles([north(0), north(5000)], 12, 16);
    expect(zmax).toBe(16);
    expect(new Set(tiles.map((t) => `${t.z}/${t.x}/${t.y}`)).size).toBe(tiles.length);
    const z12 = tiles.filter((t) => t.z === 12), z16 = tiles.filter((t) => t.z === 16);
    expect(z12.length).toBeLessThanOrEqual(12);
    expect(z16.length).toBeGreaterThan(z12.length);
    // chaque point du tracé est couvert à chaque zoom
    for (const m of [0, 1234, 5000]) {
      const [lon, lat] = north(m);
      for (const z of [12, 14, 16]) expect(tiles.some((t) => t.z === z && t.x === tileOf(lon, lat, z).x && t.y === tileOf(lon, lat, z).y)).toBe(true);
    }
  });
  it('trop de tuiles : le zoom maximal baisse jusqu’à tenir', () => {
    const long: LonLat[] = [north(0), north(300000)];
    const { tiles, zmax } = planTiles(long, 11, 16, 500);
    expect(tiles.length).toBeLessThanOrEqual(500);
    expect(zmax).toBeLessThan(16);
    expect(planTiles([north(0), north(2000)], 11, 16).tiles.length).toBeLessThan(MAX_TILES);
  });
  it('relief d’une zone : zooms 8 à 14, sans doublon ni trou, compté dans la zone et dans la taille annoncée', () => {
    const { tiles } = planTiles([north(0), north(5000)], 11, 16);
    const dem = reliefTiles(tiles), keys = new Set(dem.map((t) => `${t.z}/${t.x}/${t.y}`));
    expect(keys.size).toBe(dem.length);
    expect([...new Set(dem.map((t) => t.z))].sort((a, b) => a - b)).toEqual([8, 9, 10, 11, 12, 13, 14]);
    for (const t of dem) if (t.z > 8) expect(keys.has(`${t.z - 1}/${t.x >> 1}/${t.y >> 1}`)).toBe(true);
    for (const m of [0, 2500, 5000]) { const t = tileOf(...north(m), 14); expect(keys.has(`14/${t.x}/${t.y}`)).toBe(true); }
    const one = zoneContent(tiles, ['https://ign/{z}/{x}/{y}']), two = zoneContent(tiles, ['https://ign/{z}/{x}/{y}', 'https://pentes/{z}/{x}/{y}']);
    expect(one.urls).toHaveLength(tiles.length + dem.length);
    expect(two.urls).toHaveLength(tiles.length * 2 + dem.length); // le relief n'est gardé qu'une fois
    expect(one.estMo).toBeGreaterThan(Math.round((tiles.length * 35) / 1024));
  });
  it('relief gardé ici : c’est le cache qui répond ; sans cache, non', async () => {
    const t = tileOf(6, 45, 12);
    (globalThis as any).caches = { match: async (u: string) => (u.endsWith(`/terrarium/12/${t.x}/${t.y}.png`) ? new Response('x') : undefined) };
    expect(await reliefSaved(6, 45)).toBe(true);
    expect(await reliefSaved(7, 45)).toBe(false);
    delete (globalThis as any).caches;
    expect(await reliefSaved(6, 45)).toBe(false);
  });
  it('URL des tuiles et protocole', () => {
    expect(tileUrl('https://x/wmts?TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', { z: 12, x: 2074, y: 1409 })).toBe('https://x/wmts?TILEMATRIX=12&TILEROW=1409&TILECOL=2074');
    expect(wrapUrl('https://x/1')).toBe(`${SCHEME}://https://x/1`);
  });
  it('registre des zones : enregistrer, relire, effacer', async () => {
    const z: Zone = { id: 'g1:ign', guideId: 'g1', guideName: 'Boucle', layer: 'ign', tiles: 10, bytes: 1000, zmax: 15, date: '2026-12-16' };
    rememberZone(z);
    rememberZone({ ...z, tiles: 20 }); // même zone : remplacée, pas dupliquée
    expect(loadZones()).toHaveLength(1);
    expect(loadZones()[0].tiles).toBe(20);
    (globalThis as any).caches = { delete: async () => true };
    await forgetZone('g1:ign');
    expect(loadZones()).toHaveLength(0);
    localStorage.setItem('altyo.offline.v1', 'pas du json');
    expect(loadZones()).toEqual([]);
  });
  it('couverture d’une zone : complète sans « planned » (zones anciennes), partielle sinon', () => {
    const z: Zone = { id: 'a', guideId: 'g', guideName: 'B', layer: 'ign', tiles: 94, bytes: 1, zmax: 15, date: '2026-12-17' };
    expect(zoneCoverage(z)).toBe(1);
    expect(zoneCoverage({ ...z, planned: 100 })).toBeCloseTo(0.94);
    expect(zoneCoverage({ ...z, tiles: 120, planned: 100 })).toBe(1);
  });
  it('reprise : les tuiles déjà gardées ne sont pas retéléchargées, une annulation garde l’acquis', async () => {
    const store = new Map<string, Response>();
    (globalThis as any).caches = { open: async () => ({ match: async (u: string) => store.get(u)?.clone(), put: async (u: string, r: Response) => { store.set(u, r); } }) };
    const body = new Uint8Array(10).buffer;
    const fetchMock = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); return new Response(body.slice(0), { status: 200 }); });
    (globalThis as any).fetch = fetchMock;
    const urls = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9'];
    const ctl = new AbortController();
    // 1er passage : annulé après 2 tuiles
    const first = await downloadTiles('z', urls, (done) => { if (done >= 2) ctl.abort(); }, ctl.signal);
    expect(first.cancelled).toBe(true);
    expect(first.ok).toBeGreaterThanOrEqual(2);
    const kept = store.size;
    fetchMock.mockClear();
    // 2e passage : seules les tuiles manquantes sont demandées
    const second = await downloadTiles('z', urls, () => undefined, new AbortController().signal);
    expect(kept).toBeLessThan(urls.length); // la pause a bien laissé des tuiles à faire
    expect(second.ok).toBe(urls.length);
    expect(second.failed).toBe(0);
    expect(second.reused).toBe(kept);
    expect(fetchMock).toHaveBeenCalledTimes(urls.length - kept);
    expect(second.bytes).toBeGreaterThan(0);
  });
  it('emprise d’une zone : contient le tracé et sa marge, pas le reste ; sans emprise elle ne prétend rien couvrir', () => {
    const z: Zone = { id: 'a', guideId: 'g', guideName: 'B', layer: 'ign', tiles: 1, bytes: 1, zmax: 15, date: '2026-12-17', bbox: bboxOf([[6, 45], [6.1, 45.05]]) };
    expect(zoneContains(z, 6.05, 45.02)).toBe(true);
    expect(zoneContains(z, 6.105, 45.05)).toBe(true); // dans la marge de 1 km
    expect(zoneContains(z, 7, 45)).toBe(false);
    expect(zoneContains({ ...z, bbox: undefined }, 6.05, 45.02)).toBe(false);
  });
  it('contrôle du cache : une zone dont le cache a été vidé devient partielle (le cache fait foi)', async () => {
    const stores = new Map<string, Map<string, Response>>();
    (globalThis as any).caches = {
      has: async (n: string) => stores.has(n),
      open: async (n: string) => { if (!stores.has(n)) stores.set(n, new Map()); const m = stores.get(n)!; return { keys: async () => [...m.keys()], match: async (k: string) => m.get(k)?.clone(), put: async (k: string, r: Response) => { m.set(k, r); } }; }
    };
    const mk = (id: string, tiles: number): Zone => ({ id, guideId: 'g', guideName: 'B', layer: 'ign', tiles, bytes: tiles * 100, zmax: 15, date: '2026-12-17' });
    const full = mk('full', 30), gone = mk('gone', 30), half = mk('half', 30);
    rememberZone(full); rememberZone(gone); rememberZone(half);
    const fill = async (id: string, n: number) => { const c = await (globalThis as any).caches.open(id.startsWith('altyo-tiles-') ? id : 'altyo-tiles-' + id); for (let i = 0; i < n; i++) await c.put('u' + i, new Response('x'.repeat(10))); };
    await fill('full', 30); await fill('half', 12); // 'gone' : cache absent
    expect(zoneCheck(full, await verifyZone(full))).toBe('ok');
    const r = await reconcileZones();
    expect(r.checks).toEqual({ full: 'ok', gone: 'missing', half: 'partial' });
    const byId = Object.fromEntries(r.zones.map((z) => [z.id, z]));
    expect(byId.half.tiles).toBe(12);
    expect(byId.half.planned).toBe(30);
    expect(zoneCoverage(byId.half)).toBeCloseTo(0.4);
    expect(byId.gone.tiles).toBe(0);
    delete (globalThis as any).caches;
    expect(zoneCheck(full, await verifyZone(full))).toBe('unknown');
  });
  it('zone libre : tuiles du rectangle, zoom maximal réduit pour tenir, trop grande = refusée', () => {
    const small: [number, number, number, number] = [6.0, 45.0, 6.05, 45.03];
    const full = planRect(small, 11, 14, 100000);
    expect(full.tooBig).toBe(false);
    expect(full.zmax).toBe(14);
    expect(full.tiles.every((t) => t.z >= 11 && t.z <= 14)).toBe(true);
    const capped = planRect([6.0, 45.0, 6.4, 45.3], 11, 16, 300);
    expect(capped.tiles.length).toBeLessThanOrEqual(300);
    expect(capped.zmax).toBeLessThan(16);
    expect(planRect([5, 44, 8, 46], 11, 16, MAX_TILES).zmax).toBeLessThan(14); // ~300 × 200 km : le zoom utile à pied n'est pas atteignable
    expect(planRect([-5, 41, 10, 51], 11, 16, MAX_TILES)).toMatchObject({ tooBig: true, tiles: [] }); // la France entière
  });
});
