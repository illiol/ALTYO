import { describe, expect, it } from 'vitest';
import { altitudeBands, circleRadiusKm, placesIn, timeLines, timeSpent } from '../lib/timeSpent';
import type { ActivityRecord } from '../types/altyo';

const M = 1 / 111195;
type P = { lat: number; lon: number; ele: number; time?: string; pausedMs?: number };
/** `legs` : [mètres vers le nord, altitude d'arrivée, secondes] à partir de (45, 6), 1 000 m ; un point toutes les 10 s environ. */
const track = (id: string, start: string, legs: [number, number, number][], lat0 = 45): ActivityRecord => {
  let lat = lat0, ele = 1000, t = new Date(start).getTime(); const points: P[] = [{ lat, lon: 6, ele, time: new Date(t).toISOString() }];
  for (const [d, e, s] of legs) { const n = Math.ceil(s / 10), l0 = lat, e0 = ele, t0 = t; for (let i = 1; i <= n; i++) { lat = l0 + (d * M * i) / n; ele = e0 + ((e - e0) * i) / n; t = t0 + (s * 1000 * i) / n; points.push({ lat, lon: 6, ele, time: new Date(t).toISOString() }); } }
  return { id, date: start.slice(0, 10), sport: 'trail', maxEleM: 2000, minEleM: 1000, points } as unknown as ActivityRecord;
};
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

describe('temps passé', () => {
  it('total = durée de la trace ; pause de l’enregistreur exclue ; arrêt compté à sa place', () => {
    const a = track('a', '2026-05-02T09:00:00', [[1000, 1200, 600], [0, 1200, 900], [1000, 1400, 600]]);
    const t = timeSpent([a]);
    expect(t.sec).toBeCloseTo(2100);
    expect(sum([...t.cells.values()].flat())).toBeCloseTo(2100);
    const b = structuredClone(a); b.points[80].pausedMs = 5000;
    expect(timeSpent([b]).sec).toBeCloseTo(2095);
    const p = placesIn(t, [5, 44, 7, 46], 0.2);
    expect(p.circles[0].lat).toBeCloseTo(45 + 1000 * M, 3); // l'arrêt de 15 min
    expect(p.circles[0].sec).toBeGreaterThan(900);
  });
  it('trace longue allégée : total et pauses inchangés', () => {
    const a = track('a', '2026-05-02T09:00:00', [[60000, 1200, 80000]]);
    expect(a.points.length).toBeGreaterThan(8000);
    a.points[4001].pausedMs = 4000;
    expect(timeSpent([a]).sec).toBeCloseTo(79996);
  });
  it('trace sans heure : écartée et signalée ; un point sans heure ne perd pas de temps', () => {
    const a = track('a', '2026-05-02T09:00:00', [[1000, 1200, 600]]), b = track('b', '2026-05-03T09:00:00', [[1000, 1200, 600]]);
    b.points.forEach((p) => delete p.time); delete a.points[10].time;
    const t = timeSpent([a, b]);
    expect([t.sec, t.skipped, t.acts.length]).toEqual([600, 1, 1]);
    expect(timeSpent([])).toMatchObject({ sec: 0, skipped: 0 });
  });
  it('altitude : bornes rondes, six tranches au plus, contiguës, total juste ; sans altitude, rien', () => {
    for (const top of [1005, 1040, 1300, 2520, 4800]) {
      const t = timeSpent([track('a', '2026-05-02T09:00:00', [[3000, top, 1800], [3000, 1000, 1200]])]), b = altitudeBands(t.alt);
      expect(b.length, `${top}`).toBeLessThanOrEqual(6);
      expect(sum(b.map((x) => x.sec))).toBeCloseTo(3000);
      b.slice(1).forEach((x, i) => expect(x.to).toBe(b[i].from));
      expect(b[0].to).toBeGreaterThanOrEqual(top - 10); expect(b[b.length - 1].from).toBeLessThanOrEqual(1000);
    }
    const flat = { ...track('a', '2026-05-02T09:00:00', [[1000, 1000, 600]]), maxEleM: 0, minEleM: 0 } as ActivityRecord;
    expect(altitudeBands(timeSpent([flat]).alt)).toEqual([]);
    expect(altitudeBands(timeSpent([track('m', '2026-05-02T09:00:00', [[1000, -20, 600]])]).alt).pop()!.from).toBeLessThan(0);
  });
  it('moments de la journée à l’heure locale', () => {
    const t = timeSpent([track('a', '2026-05-02T08:00:00', [[500, 1100, 600]]), track('b', '2026-05-03T14:00:00', [[500, 1100, 1200]]), track('c', '2026-05-04T19:30:00', [[500, 1100, 1800]])]);
    placesIn(t, [5, 44, 7, 46], 0.5).parts.forEach((v, i) => expect(v).toBeCloseTo(600 * (i + 1)));
  });
  it('lieux : seulement la zone affichée, cercles jamais plus proches que le rayon', () => {
    const t = timeSpent([track('a', '2026-05-02T08:00:00', [[6000, 1100, 3600]]), track('b', '2026-05-03T08:00:00', [[1000, 1100, 600]], 46)]);
    const p = placesIn(t, [5, 44.9, 7, 45.2], 1);
    expect(p.sec).toBeCloseTo(3600, -1);
    expect(sum(p.circles.map((c) => c.sec))).toBeLessThanOrEqual(p.sec + 1);
    for (const a of p.circles) for (const b of p.circles) if (a !== b) expect(Math.abs(a.lat - b.lat) / M).toBeGreaterThan(950);
    expect(placesIn(t, [0, 0, 1, 1], 1)).toEqual({ sec: 0, parts: [0, 0, 0], circles: [] });
    expect([16, 12, 8].map((z) => circleRadiusKm(z, 45))).toEqual([0.5, 1, 20]);
  });
  it('un arrêt bref et isolé ne masque pas un chemin parcouru ailleurs', () => {
    const t = timeSpent([track('a', '2026-05-02T08:00:00', [[5, 1000, 50]]), track('b', '2026-05-03T08:00:00', [[3000, 1100, 900]], 45.1)]);
    expect(placesIn(t, [5, 44.9, 7, 45.2], 0.5).circles.length).toBeGreaterThan(2);
  });
  it('largeur du trait : là où l’on va lentement, le niveau est plus haut', () => {
    const f = timeLines(timeSpent([track('a', '2026-05-02T08:00:00', [[2000, 1000, 400], [1000, 1300, 1500], [2000, 1300, 400]])]));
    const lvlAt = (m: number) => f.find((x) => { const la = x.geometry.coordinates.map((c) => c[1]); return Math.min(...la) <= 45 + m * M && Math.max(...la) >= 45 + m * M; })!.properties.lvl;
    expect(lvlAt(2500)).toBeGreaterThan(lvlAt(800));
    expect(timeLines(timeSpent([]))).toEqual([]);
  });
});
