// @vitest-environment jsdom
// Replay 3D : le fantôme (2e sortie) apparaît seulement sur le même parcours avec de vraies heures, et l'écart suit le curseur.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ActivityRecord, TrackPoint } from '../types/altyo';

const h = vi.hoisted(() => ({ markers: [] as any[] }));
vi.mock('maplibre-gl', () => {
  class FakeMarker { pos: any = null; removed = false; setLngLat(p: any) { this.pos = p; return this; } addTo() { return this; } remove() { this.removed = true; return this; } el: any; constructor(o?: any) { this.el = o?.element; h.markers.push(this); } }
  class FakeMap {
    constructor() {
      const loads: Function[] = [];
      const self: any = new Proxy({}, { get: (_t, k: string) => {
        if (k === 'on') return (ev: string, cb: Function) => { if (ev === 'load') queueMicrotask(() => cb()); return self; };
        if (k === 'once') return (ev: string, cb: Function) => { if (ev === 'load') queueMicrotask(() => cb()); return self; };
        if (k === 'getSource' || k === 'getLayer') return () => undefined;
        if (k === 'getZoom') return () => 12;
        if (k === 'getCenter') return () => ({ lng: 6, lat: 45 });
        if (k === 'project') return () => ({ x: 0, y: 0 });
        return () => undefined;
      } });
      void loads;
      return self;
    }
  }
  return { default: { Map: FakeMap, NavigationControl: class {}, Marker: FakeMarker, Popup: class { setLngLat() { return this; } setText() { return this; } setHTML() { return this; } addTo() { return this; } } } };
});

const { Map2D3DView } = await import('../components/Map2D3DView');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const M = 1 / 111195;
function route(speed: number, opts: { lat0?: number; offsetM?: number; times?: boolean } = {}): TrackPoint[] {
  const { lat0 = 45, offsetM = 0, times = true } = opts;
  const pts: TrackPoint[] = [];
  for (let i = 0; i <= 200; i++) {
    const d = (i / 200) * 4000;
    const north = d <= 2000 ? d : 4000 - d, east = d <= 2000 ? 0 : 20;
    pts.push({ lat: lat0 + north * M, lon: 6 + (east + offsetM) * M * 1.41, ele: 1000 + north / 10, ...(times ? { time: new Date(Date.parse('2026-05-01T08:00:00Z') + (d / speed) * 1000).toISOString() } : {}) });
  }
  return pts;
}
const act1 = (id: string, title: string, date: string, points: TrackPoint[], speed: number): ActivityRecord =>
  ({ id, title, sport: 'trail', date, distanceKm: 4, elevationGainM: 200, elevationLossM: 200, durationSec: Math.round(4000 / speed), avgSpeedKmh: speed * 3.6, points, splits: [] } as unknown as ActivityRecord);

const ACTS = [
  act1('a', 'Sortie récente', '2026-05-20', route(3), 3),            // 4 km à 3 m/s (22 min)
  act1('b', 'Sortie de mars', '2026-03-05', route(2.5), 2.5),         // même parcours, plus lente (27 min)
  act1('c', 'Autre vallée', '2026-04-01', route(3, { lat0: 45.2 }), 3),
  act1('d', 'Sans heures', '2026-02-01', route(3, { times: false }), 3)
];

let root: Root, el: HTMLElement;
const q = (s: string) => el.querySelector(s) as HTMLElement;
const render = async () => { await act(async () => { root.render(<Map2D3DView activities={ACTS} selectedActivityId="a" />); }); await act(async () => { await Promise.resolve(); }); };
const compareWith = async (id: string) => {
  const sel = [...el.querySelectorAll('select')].find((s) => s.textContent?.includes('Aucune')) as HTMLSelectElement;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, id); sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await act(async () => { await Promise.resolve(); });
};
const seek = async (ratio: number) => {
  const r = q('input[type=range][step="250"]') as HTMLInputElement;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, String(Math.round(Number(r.max) * ratio / 250) * 250)); r.dispatchEvent(new Event('input', { bubbles: true })); });
};

beforeEach(() => { h.markers.length = 0; el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); });
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Replay 3D : fantôme', () => {
  it('sans 2e sortie : aucun fantôme', async () => {
    await render();
    expect(el.textContent).not.toContain('Fantôme');
  });

  it('même parcours avec heures : point bleu créé et écart affiché (en retard sur la sortie plus rapide, en avance sur la plus lente)', async () => {
    await render();
    const before = h.markers.length;
    await compareWith('b'); // b est plus lente que a : a est en avance
    expect(h.markers.length).toBeGreaterThan(before); // un 2e marqueur (le fantôme) a été ajouté
    await seek(0.5);
    expect(q('[role=status]').textContent).toMatch(/Fantôme \(point bleu\) : Sortie de mars, 5 mars 2026/);
    expect(q('[role=status]').textContent).toMatch(/d’avance/);
    // à l'arrivée : écart = différence des durées (4000/3 s = 22:13, 4000/2.5 s = 26:40 ; avance de 4:27)
    await seek(1);
    expect(q('[role=status]').textContent).toMatch(/4 min 2\d s d’avance/);
  });

  it('refus expliqué : autre vallée, sans heures GPS', async () => {
    await render();
    await compareWith('c');
    expect(el.textContent).toMatch(/départs sont à/);
    expect(el.textContent).not.toContain('Fantôme (point bleu)');
    await compareWith('d');
    expect(el.textContent).toContain('Fantôme indisponible : l’une des sorties n’a pas d’heures GPS');
  });

  it('le point bleu se déplace avec le curseur', async () => {
    await render();
    await compareWith('b');
    const ghostMarker = () => [...h.markers].reverse().find((m) => !m.removed && m.pos && String(m.el?.className).includes('bg-sky-400'))!;
    await seek(0);
    const p0 = [...ghostMarker().pos];
    await seek(0.4);
    const p1 = [...ghostMarker().pos];
    expect(p1[1]).toBeGreaterThan(p0[1]); // monte vers le nord
  });
});
