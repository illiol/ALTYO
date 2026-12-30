import { expect, it, vi } from 'vitest';
import { loadUseful, parseUseful, refreshUseful, usefulQuery } from '../lib/usefulPoints';

const line: [number, number][] = Array.from({ length: 500 }, (_, i) => [6.123456, 45 + i * 0.0001]);
const el = (id: number, tags: object, o: object = {}) => ({ type: 'node', id, lat: 45.01, lon: 6.1235, timestamp: '2024-05-02T10:00:00Z', tags, ...o });
it('le tracé envoyé est simplifié et arrondi', () => {
  const q = usefulQuery(line);
  expect(q.match(/around:300,([^)]*)/)![1].split(',').length / 2).toBeLessThanOrEqual(82); expect(q).toContain('6.1235'); expect(q).not.toContain('6.123456');
});
it('dit ce qu’est chaque point, sans promettre l’eau ni le gardien', () => {
  const r = parseUseful({ elements: [el(1, { amenity: 'drinking_water' }), el(2, { natural: 'spring', name: 'Source du Loup' }), el(3, { tourism: 'alpine_hut', name: 'Refuge des Bans', phone: '04 00' }), el(4, { tourism: 'wilderness_hut' }), el(5, { amenity: 'shelter', check_date: '2026-06-01' }), el(6, { man_made: 'water_tap' })] }, line);
  expect(r.map((p) => p.name)).toEqual(['Eau potable', 'Source du Loup, eau non contrôlée', 'Refuge des Bans', 'Cabane, non gardée', 'Abri', 'Robinet, potabilité inconnue']);
  expect(r.map((p) => p.type)).toEqual(['eau', 'eau', 'refuge', 'refuge', 'refuge', 'eau']);
  expect(r[0]).toMatchObject({ source: 'OpenStreetMap', date: '2024-05-02' }); expect(r[4].date).toBe('2026-06-01'); expect(r[2].note).toContain('04 00');
});
it('écarte le privé, les doublons et l’illisible ; prend le centre d’un bâtiment', () => {
  const r = parseUseful({ elements: [el(1, { amenity: 'drinking_water', access: 'private' }), el(2, { amenity: 'shelter' }), el(2, { amenity: 'shelter' }), { type: 'way', id: 3, center: { lat: 45.02, lon: 6.12 }, tags: { tourism: 'alpine_hut' } }, { type: 'node', id: 4 }] }, line);
  expect(r.map((p) => p.id)).toEqual(['osm_node_2', 'osm_way_3']); expect(r[1].date).toBeNull(); expect(parseUseful(null, line)).toEqual([]);
});
it('serveur surchargé : message clair ; mise à jour sans doublon ni perte', async () => {
  await expect(loadUseful(line, vi.fn(async () => new Response('', { status: 429 })) as any)).rejects.toThrow(/surchargé/);
  const [a] = parseUseful({ elements: [el(1, { amenity: 'drinking_water' })] }, line), mine = { ...a, id: 'moi', source: 'Saisie ALTYO' };
  expect(refreshUseful([mine, a], [{ ...a, date: '2026-01-01' }])).toEqual([mine, { ...a, date: '2026-01-01' }]);
});
