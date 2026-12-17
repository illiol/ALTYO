import { describe, it, expect } from 'vitest';
import { evaluateGhost, formatGap, gapMs, hasRealTime, matchRoutes, timeAtFraction } from '../lib/ghost';
import { buildReplaySamples } from '../lib/replay3d';
import type { ActivityRecord, TrackPoint } from '../types/altyo';

const M = 1 / 111195;
/** Parcours de ~4 km : 2 km vers le nord puis retour par le même chemin décalé de 20 m ; vitesse en m/s, heure de départ fixe. */
function route(speed: number, opts: { lat0?: number; offsetM?: number; times?: boolean; n?: number; t0?: string } = {}): TrackPoint[] {
  const { lat0 = 45, offsetM = 0, times = true, n = 200, t0 = '2026-05-01T08:00:00Z' } = opts;
  const pts: TrackPoint[] = [];
  const total = 4000;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * total;
    const north = d <= 2000 ? d : 4000 - d, east = d <= 2000 ? 0 : 20;
    pts.push({ lat: lat0 + north * M, lon: 6 + (east + offsetM) * M * 1.41, ele: 1000 + north / 10, ...(times ? { time: new Date(Date.parse(t0) + (d / speed) * 1000).toISOString() } : {}) });
  }
  return pts;
}
const act = (id: string, points: TrackPoint[]): ActivityRecord =>
  ({ id, sport: 'trail', date: '2026-05-01', distanceKm: 4, durationSec: Math.round((Date.parse(points[points.length - 1].time ?? '2026-05-01T08:00:00Z') - Date.parse(points[0].time ?? '2026-05-01T08:00:00Z')) / 1000), points, splits: [] } as unknown as ActivityRecord);
const samples = (a: ActivityRecord) => buildReplaySamples(a.points, a.durationSec, 900);

describe('Fantôme : heures GPS et même parcours', () => {
  it('hasRealTime : toutes les heures valides et croissantes sur plus d’une minute', () => {
    expect(hasRealTime(route(3))).toBe(true);
    expect(hasRealTime(route(3, { times: false }))).toBe(false);
    const p = route(3); delete p[50].time;
    expect(hasRealTime(p)).toBe(false);
    const back = route(3); back[60].time = '2026-05-01T07:00:00Z';
    expect(hasRealTime(back)).toBe(false);
    expect(hasRealTime(route(3).slice(0, 1))).toBe(false);
    const short = route(300); // 4 km à 300 m/s : 13 s
    expect(hasRealTime(short)).toBe(false);
  });

  it('même parcours à un autre rythme : accepté', () => {
    expect(matchRoutes(samples(act('a', route(3))), samples(act('b', route(2.5))))).toBeNull();
  });
  it('refus avec raison : départ éloigné, parcours parallèle, longueur différente', () => {
    const a = samples(act('a', route(3)));
    expect(matchRoutes(a, samples(act('b', route(3, { lat0: 45.01 }))))).toMatch(/départs/);
    expect(matchRoutes(a, samples(act('c', route(3, { offsetM: 200 }))))).toMatch(/même chemin/);
    const longer = route(3).map((p, i) => ({ ...p, lat: 45 + (p.lat - 45) * (i < 100 ? 1.4 : 1.4) }));
    expect(matchRoutes(a, samples(act('d', longer)))).toMatch(/arrivées|Longueurs|même chemin/);
  });

  it('evaluateGhost : même sortie, sans heures, ou valide', () => {
    const a = act('a', route(3)), b = act('b', route(2.5));
    expect(evaluateGhost(a, samples(a), a)).toMatchObject({ ok: false });
    expect((evaluateGhost(a, samples(a), act('n', route(3, { times: false }))) as any).reason).toMatch(/heures GPS/);
    const ok = evaluateGhost(a, samples(a), b);
    expect(ok.ok).toBe(true);
  });
});

describe('Fantôme : écart de temps', () => {
  it('temps du fantôme à une proportion de distance (vitesse constante : proportionnel)', () => {
    const g = samples(act('g', route(2)));
    const T = g[g.length - 1].tMs;
    expect(timeAtFraction(g, 0)).toBe(0);
    expect(timeAtFraction(g, 1)).toBeCloseTo(T, -1);
    expect(timeAtFraction(g, 0.5) / T).toBeCloseTo(0.5, 1);
    expect(timeAtFraction(g, 7)).toBeCloseTo(T, -1); // borné
    expect(timeAtFraction(g, -3)).toBe(0);
  });

  it('plus lent que le fantôme : retard ; plus rapide : avance ; à l’arrivée = différence des durées', () => {
    const slow = samples(act('s', route(2))), fast = samples(act('f', route(3)));
    const Ts = slow[slow.length - 1].tMs, Tf = fast[fast.length - 1].tMs;
    expect(gapMs(slow, fast, 0)).toBeCloseTo(0, -1);
    expect(gapMs(slow, fast, Ts)! / 1000).toBeCloseTo((Ts - Tf) / 1000, 0);
    expect(gapMs(slow, fast, Ts / 2)!).toBeGreaterThan(0);
    expect(gapMs(fast, slow, Tf / 2)!).toBeLessThan(0);
    // antisymétrie à l'arrivée
    expect(gapMs(slow, fast, Ts)! + gapMs(fast, slow, Tf)!).toBeCloseTo(0, -2);
  });

  it('boucle de vérification : 200 couples de vitesses aléatoires, écart(t) = (t/Ta)·(Ta − Tb)', () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let k = 0; k < 200; k++) {
      const va = 1.5 + rnd() * 3, vb = 1.5 + rnd() * 3;
      const a = samples(act('a', route(va, { n: 120 + Math.floor(rnd() * 150) }))), b = samples(act('b', route(vb, { n: 120 + Math.floor(rnd() * 150) })));
      const Ta = a[a.length - 1].tMs, Tb = b[b.length - 1].tMs;
      const t = rnd() * Ta;
      const expected = (t / Ta) * (Ta - Tb);
      const got = gapMs(a, b, t)!;
      expect(Math.abs(got - expected)).toBeLessThan(Math.max(4000, Ta * 0.02));
    }
  });

  it('format lisible', () => {
    expect(formatGap(0)).toBe('à égalité');
    expect(formatGap(400)).toBe('à égalité');
    expect(formatGap(72000)).toBe('1 min 12 s de retard');
    expect(formatGap(-45000)).toBe('45 s d’avance');
  });
});
