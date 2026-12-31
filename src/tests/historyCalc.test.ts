import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityRecord } from '../types/altyo';
import { haversineKm } from '../lib/gpxParser';
import { calcFor, historyCalc, lighten, startHistoryCalc, unpack, type Calc } from '../lib/historyCalc';

const act = (k: number): ActivityRecord => ({
  id: `a${k}`, sport: k % 4 ? 'trail' : 'hiking', title: `Tour ${k % 3}`, date: `202${5 + (k % 2)}-0${1 + (k % 9)}-10`, distanceKm: 12, maxEleM: k === 5 ? 0 : 1400, minEleM: k === 5 ? 0 : 1000,
  points: k === 7 ? [] : Array.from({ length: k === 6 ? 7001 : 300 }, (_, i) => ({
    lat: 45 + (k % 3) * 0.02 + 0.01 * Math.sin(i / 48) + k * 1e-6, lon: 6 + 0.012 * Math.cos(i / 48), ele: k === 5 ? 0 : 1200 + 200 * Math.sin(i / 48),
    ...(k === 4 || i % 50 === 7 ? {} : { time: new Date(Date.parse('2026-05-02T09:00:00+02:00') + k * 3.6e6 + i * 5000).toISOString() }), ...(i === 100 ? { pausedMs: 60000 } : {})
  }))
} as unknown as ActivityRecord);
const ACTS = Array.from({ length: 12 }, (_, k) => act(k));
const ALL = { sport: 'all', year: 'all' } as const, FILTERS = [ALL, { sport: 'trail', year: 2026 }, { sport: 'hiking', year: 'all' }] as const;
const ASKS: [keyof Calc, unknown[]][] = [['heat', [false]], ['heat', [true]], ['hex', [12]], ['hex', [14]], ['favorites', []], ['spent', [true]], ['places', [[5, 44, 7, 46], 0.5]]];

/** Même échange que le vrai Worker : messages recopiés, réponses plus tard. */
let workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: (e: any) => void = () => {}; onerror: (e: any) => void = () => {}; acts: ActivityRecord[] = []; calc = calcFor(this.acts); stopped = false; mute = false; slices = 0;
  constructor() { workers.push(this); }
  terminate() { this.stopped = true; }
  postMessage(m: any, transfer: ArrayBuffer[] = []) {
    const d = structuredClone(m, { transfer });
    if (d.add) { this.slices++; this.acts.push(...d.add.map(unpack)); return; }
    if (!this.mute) setTimeout(() => this.stopped || this.onmessage({ data: structuredClone({ n: d.n, out: (this.calc(d.filter) as any)[d.fn](...d.args) }) }));
  }
}
afterEach(() => { vi.unstubAllGlobals(); workers = []; });

describe('Traits allégés', () => {
  it('extrémités gardées, tracé à moins de 2 m partout, moins de points ; boucle et point seul acceptés', () => {
    const line = Array.from({ length: 2000 }, (_, i): [number, number] => [6 + 0.012 * Math.cos(i / 318), 45 + 0.01 * Math.sin(i / 318) + 1e-5 * (i % 2)]);
    const out = lighten(line);
    expect([out[0], out[out.length - 1]]).toEqual([line[0], line[1999]]);
    expect(out.length).toBeLessThan(300);
    // chaque point d'origine contre une version très dense du trait allégé
    const dense = out.slice(1).flatMap((q, i) => Array.from({ length: 200 }, (_, k) => [out[i][0] + ((q[0] - out[i][0]) * k) / 200, out[i][1] + ((q[1] - out[i][1]) * k) / 200]));
    for (let i = 0; i < 2000; i += 37) expect(Math.min(...dense.map((d) => haversineKm(line[i][1], line[i][0], d[1], d[0]) * 1000))).toBeLessThan(2.5);
    const loop: [number, number][] = [[6, 45], [6.001, 45], [6.001, 45.001], [6, 45]];
    expect(lighten(loop)).toEqual(loop);
    expect(lighten([[6, 45], [6, 45], [6, 45]])).toEqual([[6, 45], [6, 45]]);
  });
});

describe('Calculs de « Mes traces » hors du fil principal', () => {
  it('avec ou sans Worker : exactement les résultats du calcul sur place, pour chaque filtre', async () => {
    const plain = startHistoryCalc(ACTS);
    vi.stubGlobal('Worker', FakeWorker);
    const far = startHistoryCalc(ACTS);
    for (const f of FILTERS) for (const [fn, args] of ASKS) {
      const want = (historyCalc(ACTS, f) as any)[fn](...args);
      expect(await (far.ask as any)(f, fn, ...args)).toEqual(want);
      expect(await (plain.ask as any)(f, fn, ...args)).toEqual(want);
    }
    expect(workers).toHaveLength(1);
    expect((await far.ask(ALL, 'favorites')).length).toBeGreaterThan(0);
    expect((await far.ask(ALL, 'spent', false)).skipped).toBe(1);
  });
  it('les sorties ne sont pas modifiées par l’envoi', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const before = structuredClone(ACTS);
    await startHistoryCalc(ACTS).ask(ALL, 'heat', true);
    expect(ACTS).toEqual(before);
  });
  it('Worker en panne, avant ou pendant une question : le calcul se fait sur place', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const c = startHistoryCalc(ACTS), want = historyCalc(ACTS, ALL).hex(12);
    workers[0].mute = true;
    const asked = c.ask(ALL, 'hex', 12);
    await vi.waitFor(() => expect(workers[0].acts).toHaveLength(11));
    await new Promise((r) => setTimeout(r, 5));
    workers[0].onerror({ preventDefault() {} });
    expect(await asked).toEqual(want);
    expect(await c.ask(ALL, 'hex', 12)).toEqual(want);
  });
  it('écran quitté : le Worker est arrêté et l’envoi s’interrompt', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const clock = vi.spyOn(performance, 'now'); let t = 0; clock.mockImplementation(() => (t += 20)); // une sortie par tranche
    startHistoryCalc(ACTS).stop();
    await new Promise((r) => setTimeout(r, 20));
    clock.mockRestore();
    expect(workers[0].stopped).toBe(true);
    expect(workers[0].slices).toBe(1);
  });
});
