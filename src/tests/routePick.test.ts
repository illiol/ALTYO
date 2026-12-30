import { describe, expect, it } from 'vitest';
import type { GuideRoute } from '../lib/guide';
import { hillsOf, pickRoutes, wantedGain } from '../lib/routePick';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const T = '2026-12-30', HOME = { lat: 45, lon: 6 };
type Shape = (km: number) => number;
const flat: Shape = () => 1000, hill: Shape = (k) => 1000 + (k < 2 ? 0 : k < 3 ? (k - 2) * 100 : Math.max(0, 100 - (k - 3) * 100));
/** Aller-retour vers le nord : l'arrivée est au départ. */
const pts = (km: number, ele: Shape, lat = 45, loop = true) => Array.from({ length: 201 }, (_, i) => { const k = (i * km) / 200; return { lat: lat + (loop ? Math.min(k, km - k) : k) / 111.195, lon: 6 + i * 1e-6, ele: ele(k) }; });
const out = (id: string, date: string, km: number, min: number, o: Partial<ActivityRecord> & { ele?: Shape; lat?: number; loop?: boolean } = {}) => {
  const { ele = flat, lat, loop, ...rest } = o;
  return { id, userId: 'u', title: id, sport: 'trail', date, distanceKm: km, durationSec: min * 60, elevationGainM: ele === flat ? 0 : 100, elevationLossM: 0, maxEleM: 1100, minEleM: 1000, avgSpeedKmh: 0, trainingLoad: 1, source: 'fit', points: pts(km, ele, lat, loop), splits: [], ...rest } as unknown as ActivityRecord;
};
const ses = (o: Partial<PlannedSession> = {}) => ({ id: 's', date: T, sport: 'trail', title: 'Endurance vallonnée', sessionType: 'EF', targetDurationMin: 60, intensityZone: 'Z2', description: 'Sortie souple.', status: 'planned', ...o }) as PlannedSession;
const guide = (id: string, km: number, gainM: number | null, lat = 45): GuideRoute => ({ id, name: id, addedAt: T, distanceKm: km, gainM, lossM: gainM, profile: null, line: pts(km, flat, lat).map((p) => [p.lon, p.lat]) });
const ids = (r: { id: string }[]) => r.map((x) => x.id);

describe('parcours pour la séance', () => {
  it('garde ce qui dure à peu près autant, le plus proche de la durée d’abord', () => {
    const r = pickRoutes(ses(), [], [out('70', '2026-12-20', 11, 70), out('58', '2026-12-10', 9, 58), out('120', '2026-12-01', 18, 120)], HOME, T);
    expect(ids(r)).toEqual(['58', '70']); expect(r[0]).toMatchObject({ from: 'sortie', min: 58, times: 1, loop: true });
  });
  it('un parcours importé : durée estimée sur ton allure, dénivelé compris', () => {
    const acts = [out('a', '2026-12-20', 10, 60)]; // 10 km/h
    const r = pickRoutes(ses(), [guide('bon', 8, 200, 45.05), guide('long', 20, 500, 45.05)], acts, HOME, T);
    expect(ids(r)).toEqual(expect.arrayContaining(['bon'])); expect(ids(r)).not.toContain('long');
    expect(r.find((x) => x.id === 'bon')!.min).toBe(60);
    expect(pickRoutes(ses(), [guide('sans repère', 8, 200)], [], HOME, T)).toEqual([]);
  });
  it('le même tour refait est proposé une fois, avec le nombre de passages', () => {
    const r = pickRoutes(ses(), [], [out('c', '2026-12-20', 9, 60), out('b', '2026-12-10', 9.1, 62), out('a', '2026-11-10', 9, 64)], HOME, T);
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ id: 'c', times: 3 });
  });
  it('des côtes : seulement un parcours qui a la bonne montée, et où elle est', () => {
    const cotes = ses({ title: 'Travail en côtes', sessionType: 'Cotes', intensityZone: 'Z4', description: '10 x 2 min en côte' });
    const r = pickRoutes(cotes, [], [out('plat', '2026-12-20', 9, 60), out('bosse', '2026-12-10', 9, 66, { ele: hill, lat: 45.02 })], HOME, T);
    expect(ids(r)).toEqual(['bosse']);
    expect(r[0].hill!.slopePct).toBeGreaterThan(8); expect(r[0].hill!.startKm).toBeGreaterThan(1.6); expect(r[0].hill!.startKm).toBeLessThan(2.4);
  });
  it('trop loin, autre sport, démo, ski : rien', () => {
    const near = (o: Parameters<typeof out>[4]) => pickRoutes(ses(), [], [out('x', '2026-12-20', 9, 60, o)], HOME, T);
    expect(near({ lat: 46 })).toEqual([]); expect(near({ sport: 'mtb' })).toEqual([]); expect(near({ source: 'demo' })).toEqual([]);
    expect(pickRoutes(ses({ sport: 'ski_touring' }), [], [out('x', '2026-12-20', 9, 60, { sport: 'ski_touring' })], HOME, T)).toEqual([]);
    expect(near({ loop: false })[0].loop).toBe(false);
  });
  it('lit le D+ demandé par le programme', () => {
    expect(wantedGain({ description: 'Longue. Vise environ 1\u202f200 m de D+.' })).toBe(1200);
    expect(wantedGain({ description: 'Footing' })).toBeNull();
  });
  it('montées d’un profil : ni le faux plat, ni le mur', () => {
    const p = (rows: [number, number][]) => rows.map(([km, ele]) => ({ km, ele }));
    expect(hillsOf(p([[0, 100], [1, 200], [2, 100]]))).toMatchObject([{ startKm: 0, gainM: 100 }]);
    expect(hillsOf(p([[0, 100], [5, 200]]))).toEqual([]); expect(hillsOf(p([[0, 100], [0.2, 200]]))).toEqual([]); expect(hillsOf([])).toEqual([]);
  });
});
