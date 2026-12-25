import { describe, it, expect } from 'vitest';
import { MAX_ACTIVITIES, availableSports, availableYears, buildHeat, buildTimeline, filterActivities, levelOf, summaryAt, timelineGeoJson, dayNum } from '../lib/historyMap';
import type { ActivityRecord, SportId } from '../types/altyo';

const M = 1 / 111195;
const act = (id: string, date: string, coords: [number, number][], sport: SportId = 'trail', km = 5, gain = 100): ActivityRecord =>
  ({ id, sport, date, distanceKm: km, elevationGainM: gain, durationSec: 3600, points: coords.map(([lat, lon]) => ({ lat, lon, ele: 1000 })), splits: [] } as unknown as ActivityRecord);
/** Ligne droite de ~2 km vers le nord depuis (lat0, lon0), un point tous les 50 m, bruit GPS optionnel (en mètres). */
const line = (lat0: number, lon0: number, jitter = 0, rnd = Math.random): [number, number][] =>
  Array.from({ length: 41 }, (_, i) => [lat0 + i * 50 * M + (rnd() - 0.5) * 2 * jitter * M, lon0 + (rnd() - 0.5) * 2 * jitter * M * 1.41]);

describe('Filtres', () => {
  const acts = [act('a', '2025-03-01', line(45, 6)), act('b', '2026-03-01', line(45, 6), 'road_cycling'), act('c', '2026-04-01', line(45, 6)), { ...act('d', '2026-05-01', []), points: [] } as ActivityRecord];
  it('années, sports, filtre (sans GPS ignoré)', () => {
    expect(availableYears(acts)).toEqual([2026, 2025]);
    expect(availableSports(acts).sort()).toEqual(['road_cycling', 'trail']);
    expect(filterActivities(acts, { sport: 'all', year: 'all' }).map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(filterActivities(acts, { sport: 'trail', year: 2026 }).map((a) => a.id)).toEqual(['c']);
    expect(filterActivities(acts, { sport: 'running', year: 'all' })).toEqual([]);
  });
});

describe('Carte de chaleur', () => {
  it('niveaux', () => {
    expect([1, 2, 3, 5, 6, 40].map(levelOf)).toEqual([1, 2, 3, 3, 4, 4]);
  });
  it('trois sorties sur le même chemin = 3 passages ; un autre chemin = 1', () => {
    const r = buildHeat([act('a', '2026-01-01', line(45, 6)), act('b', '2026-01-02', line(45, 6)), act('c', '2026-01-03', line(45, 6)), act('d', '2026-01-04', line(46, 7))]);
    expect(r.used).toBe(4);
    expect(r.maxPasses).toBe(3);
    const lvls = new Set(r.features.map((f) => f.properties.lvl));
    expect(lvls.has(3)).toBe(true);
    expect(lvls.has(1)).toBe(true);
    expect(lvls.has(4)).toBe(false);
  });
  it('repasser plusieurs fois pendant la même sortie ne compte qu’un passage', () => {
    const out = line(45, 6);
    const r = buildHeat([act('a', '2026-01-01', [...out, ...[...out].reverse(), ...out])]);
    expect(r.maxPasses).toBe(1);
  });
  it('tolère le bruit GPS (±8 m) : toujours 3 passages sur le même chemin', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const r = buildHeat([1, 2, 3].map((i) => act('n' + i, `2026-02-0${i}`, line(45, 6, 8, rnd))));
    expect(r.maxPasses).toBe(3);
  });
  it('deux chemins distants de 300 m ne se confondent pas', () => {
    const r = buildHeat([act('a', '2026-01-01', line(45, 6)), act('b', '2026-01-02', line(45, 6 + 300 * M * 1.41))]);
    expect(r.maxPasses).toBe(1);
  });
  it('emprise = celle des traces ; aucune trace : vide, sans erreur', () => {
    const r = buildHeat([act('a', '2026-01-01', line(45, 6))]);
    expect(r.bounds![0][1]).toBeCloseTo(45, 3);
    expect(r.bounds![1][1]).toBeCloseTo(45 + 2000 * M, 3);
    expect(buildHeat([])).toMatchObject({ features: [], maxPasses: 0, used: 0, capped: false, bounds: null });
  });
  it('plafond : au-delà de 800 sorties, les plus récentes sont gardées et c’est signalé', () => {
    const many = Array.from({ length: MAX_ACTIVITIES + 5 }, (_, i) => act('x' + i, `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, [[45, 6], [45.001, 6]]));
    const r = buildHeat(many);
    expect(r.used).toBe(MAX_ACTIVITIES);
    expect(r.capped).toBe(true);
  });
  it('trous de la trace comblés : deux points à 1 km donnent bien une ligne continue', () => {
    const r = buildHeat([act('a', '2026-01-01', [[45, 6], [45.009, 6]]), act('b', '2026-01-02', [[45, 6], [45.009, 6]])]);
    expect(r.maxPasses).toBe(2);
    expect(r.features.flatMap((f) => f.geometry.coordinates).length).toBeGreaterThan(30);
  });
  it('boucle de vérification : 60 jeux aléatoires, invariants respectés', () => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let k = 0; k < 60; k++) {
      const n = 1 + Math.floor(rnd() * 12);
      const acts = Array.from({ length: n }, (_, i) => act(`r${k}_${i}`, `2026-0${1 + Math.floor(rnd() * 9)}-10`, line(45 + Math.floor(rnd() * 3) * 0.002, 6 + Math.floor(rnd() * 3) * 0.004, rnd() * 10, rnd)));
      const r = buildHeat(acts);
      expect(r.maxPasses).toBeGreaterThanOrEqual(1);
      expect(r.maxPasses).toBeLessThanOrEqual(n);
      const [[w, s], [e, no]] = r.bounds!;
      for (const f of r.features) {
        expect([1, 2, 3, 4]).toContain(f.properties.lvl);
        expect(f.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
        for (const [lon, lat] of f.geometry.coordinates) { expect(lon).toBeGreaterThanOrEqual(w); expect(lon).toBeLessThanOrEqual(e); expect(lat).toBeGreaterThanOrEqual(s); expect(lat).toBeLessThanOrEqual(no); }
      }
    }
  });
});

describe('Chronologie', () => {
  const acts = [act('c', '2026-03-10T08:00:00Z', line(45, 6), 'trail', 7, 300), act('a', '2026-01-05', line(45, 6), 'trail', 5, 100), act('b', '2026-02-01', line(45, 6), 'trail', 10, 500)];
  it('triée par date, bornes, cumul à une date', () => {
    const t = buildTimeline(acts);
    expect(t.entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(t.firstDay).toBe(dayNum('2026-01-05'));
    expect(t.lastDay).toBe(dayNum('2026-03-10'));
    expect(summaryAt(t, t.firstDay - 1)).toMatchObject({ count: 0, km: 0, gainM: 0 });
    expect(summaryAt(t, t.firstDay)).toMatchObject({ count: 1, km: 5 });
    expect(summaryAt(t, dayNum('2026-02-15'))).toMatchObject({ count: 2, km: 15, gainM: 600, label: '15 févr. 2026' });
    expect(summaryAt(t, t.lastDay)).toMatchObject({ count: 3, km: 22 });
  });
  it('GeoJSON : une ligne par sortie avec son jour', () => {
    const g = timelineGeoJson(buildTimeline(acts));
    expect(g.features).toHaveLength(3);
    expect(g.features[0].properties).toEqual({ day: dayNum('2026-01-05'), id: 'a' });
  });
  it('vide : bornes à 0, pas d’erreur', () => {
    const t = buildTimeline([]);
    expect(t).toEqual({ entries: [], firstDay: 0, lastDay: 0 });
    expect(summaryAt(t, 5).count).toBe(0);
  });
  it('boucle de vérification : le cumul ne décroît jamais quand le curseur avance', () => {
    let seed = 5;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let k = 0; k < 40; k++) {
      const t = buildTimeline(Array.from({ length: 1 + Math.floor(rnd() * 30) }, (_, i) => act(`t${i}`, `2025-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`, line(45, 6), 'trail', rnd() * 20, rnd() * 800)));
      let prev = summaryAt(t, t.firstDay - 1);
      for (let d = t.firstDay; d <= t.lastDay; d += 7) {
        const cur = summaryAt(t, d);
        expect(cur.count).toBeGreaterThanOrEqual(prev.count); expect(cur.km).toBeGreaterThanOrEqual(prev.km); expect(cur.gainM).toBeGreaterThanOrEqual(prev.gainM);
        prev = cur;
      }
      expect(summaryAt(t, t.lastDay).count).toBe(t.entries.length);
    }
  });
});

describe('Trace touchée sur la carte', () => {
  it('trouve la trace la plus proche du doigt, rien au-delà de la tolérance', async () => {
    const { nearestActivity } = await import('../lib/historyMap');
    const line = (id: string, lat: number) => ({ id, points: Array.from({ length: 10 }, (_, i) => ({ lat, lon: 6 + i * 0.001 })) }) as any;
    const acts = [line('nord', 45.01), line('sud', 45)];
    expect(nearestActivity(acts, 6.005, 45.0009, 0.2)?.id).toBe('sud');
    expect(nearestActivity(acts, 6.005, 45.0091, 0.2)?.id).toBe('nord');
    expect(nearestActivity(acts, 6.009, 45.0002, 0.2)?.id).toBe('sud'); // le dernier point compte aussi
    expect(nearestActivity(acts, 6.5, 45.5, 0.2)).toBeNull();
  });
});
