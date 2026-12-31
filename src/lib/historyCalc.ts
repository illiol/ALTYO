// Calculs de « Mes traces » hors du fil principal : la carte et les boutons répondent pendant qu'ils tournent (src/tests/historyCalc.test.ts).
import type { ActivityRecord, TrackPoint } from '../types/altyo';
import { buildHeat, favoriteRoutes, filterActivities, hexHeat, type HeatFeature, type HistoryFilter } from './historyMap';
import { activityTitle } from './journal';
import { placesIn, timeLines, timeSpent, type TimeSpent } from './timeSpent';

const TOLERANCE_M = 2; // sous la précision d'un GPS
/** Points d'une ligne à garder pour rester à moins de 2 m du tracé (Douglas-Peucker) : la carte reçoit les mêmes traits avec bien moins de points. */
export function lighten(line: [number, number][]): [number, number][] {
  const ky = 111195, kx = ky * Math.cos((line[0][1] * Math.PI) / 180), keep = new Uint8Array(line.length), todo = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  while (todo.length) {
    const [i, j] = todo.pop()!, [x0, y0] = line[i], dx = (line[j][0] - x0) * kx, dy = (line[j][1] - y0) * ky, len = dx * dx + dy * dy;
    let far = 0, at = 0;
    for (let k = i + 1; k < j; k++) {
      const x = (line[k][0] - x0) * kx, y = (line[k][1] - y0) * ky, t = len ? Math.max(0, Math.min(1, (x * dx + y * dy) / len)) : 0;
      const d = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (d > far) { far = d; at = k; }
    }
    if (far > TOLERANCE_M ** 2) { keep[at] = 1; todo.push([i, at], [at, j]); }
  }
  return line.filter((_, k) => keep[k]);
}
const light = (f: HeatFeature): HeatFeature => ({ ...f, geometry: { ...f.geometry, coordinates: lighten(f.geometry.coordinates) } });

/** Tout ce que l'écran demande pour un filtre ; ce qui sert plusieurs fois (zoom, zone affichée) n'est préparé qu'une fois. */
export function historyCalc(all: ActivityRecord[], filter: HistoryFilter) {
  const acts = filterActivities(all, filter);
  let hexAt: ReturnType<typeof hexHeat> | undefined, time: TimeSpent | undefined;
  return {
    heat: (once: boolean) => { const h = buildHeat(acts, once); return { ...h, features: h.features.map(light) }; },
    hex: (zoom: number) => (hexAt ??= hexHeat(acts))(zoom),
    favorites: () => favoriteRoutes(acts, activityTitle).map(({ last, ...r }) => ({ ...r, lastId: last.id })),
    spent: (withLines: boolean) => {
      const t = (time ??= timeSpent(acts));
      return { sec: t.sec, altSec: t.altSec, skipped: t.skipped, alt: t.alt, lines: withLines ? timeLines(t).map(light) : [] };
    },
    places: (bbox: [number, number, number, number], radiusKm: number) => placesIn((time ??= timeSpent(acts)), bbox, radiusKm)
  };
}
export type Calc = ReturnType<typeof historyCalc>;
/** Garde les calculs du dernier filtre demandé. */
export function calcFor(all: ActivityRecord[]) {
  let key = '', calc: Calc;
  return (filter: HistoryFilter) => { const k = `${filter.sport}|${filter.year}`; if (k !== key) { calc = historyCalc(all, filter); key = k; } return calc; };
}

// Traces envoyées en tableaux de nombres (longitude, latitude, altitude, heure, pause) : recopier un objet par point coûterait plus cher et doublerait la mémoire
const COLS = 5;
export type Packed = Pick<ActivityRecord, 'id' | 'sport' | 'date' | 'title' | 'distanceKm' | 'maxEleM' | 'minEleM'> & { data: Float64Array };
export function pack(a: ActivityRecord): Packed {
  const data = new Float64Array(a.points.length * COLS);
  let k = 0;
  for (const p of a.points) { data[k] = p.lon; data[k + 1] = p.lat; data[k + 2] = p.ele; data[k + 3] = p.time ? Date.parse(p.time) : NaN; data[k + 4] = p.pausedMs ?? 0; k += COLS; }
  return { id: a.id, sport: a.sport, date: a.date, title: a.title, distanceKm: a.distanceKm, maxEleM: a.maxEleM, minEleM: a.minEleM, data };
}
export function unpack({ data, ...a }: Packed): ActivityRecord {
  return { ...a, get points() {
    return Array.from({ length: data.length / COLS }, (_, i): TrackPoint & { ms: number } => {
      const k = i * COLS;
      return { lon: data[k], lat: data[k + 1], ele: data[k + 2], ms: data[k + 3], pausedMs: data[k + 4] };
    });
  } } as unknown as ActivityRecord;
}

export interface HistoryCalc {
  ask<K extends keyof Calc>(filter: HistoryFilter, fn: K, ...args: Parameters<Calc[K]>): Promise<ReturnType<Calc[K]>>;
  stop(): void;
}
const SLICE_MS = 8;

/** Prépare les calculs pour ces sorties. Sans Worker, ou s'il ne démarre pas, ils se font sur place comme avant. */
export function startHistoryCalc(activities: ActivityRecord[]): HistoryCalc {
  const direct = calcFor(activities), here = (filter: HistoryFilter, fn: string, args: unknown[]) => (direct(filter) as any)[fn](...args);
  if (typeof Worker === 'undefined') return { ask: async (filter, fn, ...args) => here(filter, fn, args), stop() {} };
  let failed = false, stopped = false, next = 0;
  const waiting = new Map<number, { done: (v: any) => void; local: () => void }>();
  const worker = new Worker(new URL('./historyCalc.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { waiting.get(e.data.n)?.done(e.data.out); waiting.delete(e.data.n); };
  worker.onerror = (e) => { e.preventDefault(); failed = true; worker.terminate(); waiting.forEach((w) => w.local()); waiting.clear(); };
  // Envoi par petites tranches, pour ne pas bloquer l'écran non plus
  const sent = (async () => {
    for (let i = 0; i < activities.length && !stopped && !failed;) {
      const add: Packed[] = [], end = performance.now() + SLICE_MS;
      do { if (activities[i].points.length >= 2) add.push(pack(activities[i])); i++; } while (i < activities.length && performance.now() < end);
      worker.postMessage({ add }, add.map((a) => a.data.buffer));
      await new Promise((r) => setTimeout(r));
    }
  })();
  return {
    ask: async (filter, fn, ...args) => {
      await sent;
      if (failed) return here(filter, fn, args);
      return new Promise((done, fail) => {
        const n = next++;
        waiting.set(n, { done, local: () => { try { done(here(filter, fn, args)); } catch (e) { fail(e); } } });
        worker.postMessage({ n, filter, fn, args });
      });
    },
    stop() { stopped = true; worker.terminate(); waiting.clear(); }
  };
}
