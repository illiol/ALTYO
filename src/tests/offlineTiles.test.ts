// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { MAX_TILES, forgetZone, loadZones, planTiles, rememberZone, tileOf, tileUrl, wrapUrl, SCHEME, type Zone } from '../lib/offlineTiles';
import type { LonLat } from '../lib/routePlanner';

const north = (m: number): LonLat => [6, 45 + m / 111195];

describe('tuiles hors ligne', () => {
  beforeEach(() => localStorage.clear());
  it('numéro de tuile : valeurs connues', () => {
    expect(tileOf(0, 0, 1)).toEqual({ z: 1, x: 1, y: 1 });
    const t = tileOf(2.3522, 48.8566, 12); // Paris
    expect(t).toEqual({ z: 12, x: 2074, y: 1409 });
  });
  it('couloir : tuiles autour du tracé, voisines seulement aux grands zooms, sans doublon', () => {
    const { tiles, zmax } = planTiles([north(0), north(5000)], 12, 16);
    expect(zmax).toBe(16);
    expect(new Set(tiles.map((t) => `${t.z}/${t.x}/${t.y}`)).size).toBe(tiles.length);
    const z12 = tiles.filter((t) => t.z === 12), z16 = tiles.filter((t) => t.z === 16);
    expect(z12.length).toBeLessThanOrEqual(2);
    expect(z16.length).toBeGreaterThan(z12.length * 10);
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
});
