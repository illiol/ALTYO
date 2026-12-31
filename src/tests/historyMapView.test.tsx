// @vitest-environment jsdom
// Composant HistoryMapView avec une carte simulée : on vérifie ce qu'il demande à MapLibre (sources, couches, filtres, fond, cadrage).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ActivityRecord, SportId } from '../types/altyo';

const h = vi.hoisted(() => ({ maps: [] as any[], pins: [] as string[] }));
vi.mock('maplibre-gl', () => {
  class FakeMap {
    opts: any; handlers: Record<string, Function[]> = {}; sources: Record<string, any> = {}; layers: any[] = []; filters: Record<string, any> = {}; layout: Record<string, any> = {};
    fit: any[] = []; removed = false;
    constructor(opts: any) { this.opts = opts; h.maps.push(this); }
    addControl() {}
    on(ev: string, cb: Function) { (this.handlers[ev] ||= []).push(cb); if (ev === 'load') queueMicrotask(() => cb()); return this; }
    addSource(id: string, s: any) { this.sources[id] = { ...s, setData: (d: any) => { this.sources[id].data = d; } }; if (s.data) this.sources[id].data = s.data; }
    getSource(id: string) { return this.sources[id]; }
    addLayer(l: any) { this.layers.push(l); this.filters[l.id] = l.filter; this.layout[l.id] = { ...(l.layout || {}) }; }
    setFilter(id: string, f: any) { this.filters[id] = f; }
    setLayoutProperty(id: string, k: string, v: any) { this.layout[id][k] = v; }
    fitBounds(b: any) { this.fit.push(b); }
    getCenter() { return { lng: 7.25, lat: 44.5 }; }
    getZoom() { return 11.5; }
    getBounds() { return { getWest: () => 5, getSouth: () => 44, getEast: () => 7, getNorth: () => 46 }; }
    remove() { this.removed = true; }
  }
  return { default: { Map: FakeMap, NavigationControl: class {}, Marker: class { constructor(o: any) { h.pins.push(o?.element?.textContent); } setLngLat() { return this; } addTo() { return this; } remove() {} } } };
});

const { setTheme } = await import('../lib/theme');
const { HistoryMapView } = await import('../components/HistoryMapView');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {}; // absent de jsdom

const M = 1 / 111195;
const act1 = (id: string, date: string, lat0: number, sport: SportId = 'trail'): ActivityRecord =>
  ({ id, sport, date, distanceKm: 5, elevationGainM: 100, durationSec: 3600, points: Array.from({ length: 41 }, (_, i) => ({ lat: lat0 + i * 50 * M, lon: 6, ele: 1000 })), splits: [] } as unknown as ActivityRecord);
const ACTS = [act1('a', '2025-01-10', 45), act1('b', '2026-02-10', 45), act1('c', '2026-03-10', 45.1, 'road_cycling')];

let root: Root, el: HTMLElement;
const render = async (acts: ActivityRecord[]) => { await act(async () => { root.render(<HistoryMapView activities={acts} />); }); await act(async () => { await new Promise((r) => setTimeout(r)); }); };
const q = (sel: string) => el.querySelector(sel) as HTMLElement;
const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;
const setSelect = async (label: string, value: string) => {
  const s = q(`select[aria-label="${label}"]`) as HTMLSelectElement;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, value); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await act(async () => { await new Promise((r) => setTimeout(r)); }); // laisse l'événement « load » de la nouvelle carte se produire
};
const setRange = async (v: number) => {
  const r = q('input[type=range]') as HTMLInputElement;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, String(v)); r.dispatchEvent(new Event('input', { bubbles: true })); });
};
const last = () => h.maps[h.maps.length - 1];

beforeEach(() => { h.maps.length = 0; el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); });
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Carte de l’historique (carte simulée)', () => {
  it('sans trace GPS : message, aucune carte créée', async () => {
    await render([{ ...ACTS[0], points: [] } as ActivityRecord]);
    expect(el.textContent).toContain('La carte de tes traces apparaîtra ici');
    expect(h.maps).toHaveLength(0);
  });

  it('chaleur par défaut : une carte, fond plan IGN, données de chaleur, couches de chaleur visibles et celles du temps cachées', async () => {
    await render(ACTS);
    expect(h.maps).toHaveLength(1);
    const m = last();
    expect(m.opts.style.sources.baseRaster.tiles[0]).toContain('PLANIGN');
    expect(m.sources.heat.data.features.length).toBeGreaterThan(0);
    expect(m.layers.map((l: any) => l.id)).toEqual(['heat-casing', 'heat-1', 'heat-2', 'heat-3', 'heat-4', 'time-casing', 'time-old', 'time-recent', 'sel-casing', 'sel-line']);
    expect(m.layout['heat-1'].visibility).toBe('visible');
    expect(m.layout['time-recent'].visibility).toBe('none');
    expect(m.layout['time-casing'].visibility).toBe('none');
    expect(m.layout['heat-casing'].visibility).toBe('visible');
    expect(m.fit).toHaveLength(1);
    expect(el.textContent).toContain('3 sorties');
    expect(el.textContent).toContain('2 passages'); // a et b sur le même chemin
  });

  it('toucher une trace : surlignée, panneau glissant avec son profil ; à côté de toute trace : rien', async () => {
    await render(ACTS);
    const m = last();
    await act(async () => { m.handlers.click[0]({ lngLat: { lng: 6, lat: 45.1 + 10 * 50 * M } }); });
    expect(m.sources.sel.data.geometry.coordinates).toHaveLength(41);
    const sheet = el.querySelector('[role="dialog"]')!;
    expect(sheet.getAttribute('aria-label')).toContain('Trace');
    expect(sheet.textContent).toContain('5,0 km');
    await act(async () => { (el.querySelector('button[aria-label="Fermer le panneau"]') as HTMLButtonElement).click(); });
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(m.sources.sel.data.features).toEqual([]);
    await act(async () => { m.handlers.click[0]({ lngLat: { lng: 7, lat: 46 } }); });
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });
  it('mode temps : couches échangées, une ligne par sortie, résumé à la dernière date', async () => {
    await render(ACTS);
    await act(async () => { button('Carte du temps').click(); });
    const m = last();
    expect(m.layout['heat-1'].visibility).toBe('none');
    expect(m.layout['time-old'].visibility).toBe('visible');
    expect(m.layout['time-casing'].visibility).toBe('visible');
    expect(m.layout['heat-casing'].visibility).toBe('none');
    expect(m.sources.time.data.features).toHaveLength(3);
    expect(q('[role=status]').textContent).toContain('10 mars 2026 · 3 sorties · 15 km');
  });

  it('curseur : le résumé et les filtres suivent la date choisie', async () => {
    await render(ACTS);
    await act(async () => { button('Carte du temps').click(); });
    const r = q('input[type=range]') as HTMLInputElement;
    const first = Number(r.min);
    await setRange(first);
    expect(q('[role=status]').textContent).toContain('1 sortie · 5 km');
    const m = last();
    expect(m.filters['time-casing']).toEqual(['<=', ['get', 'day'], first]);
    expect(m.filters['time-recent'][1]).toEqual(['<=', ['get', 'day'], first]);
    expect(m.filters['time-recent'][2]).toEqual(['>', ['get', 'day'], first - 30]);
    expect(m.filters['time-old'][2]).toEqual(['<=', ['get', 'day'], first - 30]);
    await setRange(Number(r.max));
    expect(q('[role=status]').textContent).toContain('3 sorties · 15 km');
  });

  it('filtre année et sport : données et résumés recalculés, curseur remis à la fin', async () => {
    await render(ACTS);
    await act(async () => { button('Carte du temps').click(); });
    await setSelect('Année', '2026');
    expect(last().sources.time.data.features).toHaveLength(2);
    await setSelect('Sport', 'road_cycling');
    expect(last().sources.time.data.features).toHaveLength(1);
    expect(el.textContent).toContain('1 sortie · 5 km');
    await setSelect('Année', '2025');
    expect(el.textContent).toContain('Aucune sortie avec trace GPS pour ce filtre');
    expect(q('canvas, .maplibregl-map')).toBeNull();
  });

  it('changement de fond : l’ancienne carte est supprimée, la nouvelle garde le cadrage et reçoit les mêmes données', async () => {
    await render(ACTS);
    const first = last();
    await setSelect('Fond de carte', 'photo');
    expect(first.removed).toBe(true);
    expect(h.maps).toHaveLength(2);
    const second = last();
    expect(second.opts.style.sources.baseRaster.tiles[0]).toContain('ORTHOIMAGERY');
    expect(second.opts.center).toEqual([7.25, 44.5]);
    expect(second.opts.zoom).toBe(11.5);
    expect(second.fit).toHaveLength(0); // pas de recadrage : l'utilisateur garde sa vue
    expect(second.sources.heat.data.features.length).toBe(first.sources.heat.data.features.length);
  });

  describe('présentations v6', () => {
    afterEach(() => setTheme('tech', {}));
    it('hexagones : données et couches, légende, parcours préféré qui s’ouvre sur la carte ; changer de présentation refait la carte', async () => {
      setTheme('carbone', {});
      await render(ACTS);
      const m = last();
      expect(m.layers.map((l: any) => l.id).slice(0, 2)).toEqual(['heat-voile', 'heat-hex']);
      expect(m.sources.hex.data.features.length).toBeGreaterThan(5);
      expect(el.textContent).toContain('3 sorties · jusqu’à 2 passages');
      const fav = q('section[aria-label="Tes parcours préférés"]');
      expect(fav.querySelectorAll('li')).toHaveLength(1);
      expect(fav.textContent).toContain('2 fois');
      await act(async () => { (fav.querySelector('li button') as HTMLButtonElement).click(); });
      expect(m.sources.sel.data.geometry.coordinates).toHaveLength(41);
      expect(m.fit).toHaveLength(2);
      await act(async () => { setTheme('filon', {}); }); await act(async () => { await new Promise((r) => setTimeout(r)); });
      expect(m.removed).toBe(true);
      expect(last().layers.map((l: any) => l.id).slice(0, 3)).toEqual(['heat-voile', 'heat-halo', 'heat-core']);
      expect(last().sources.hex).toBeUndefined();
      await act(async () => { button('Carte du temps').click(); });
      expect(last().layout['heat-voile'].visibility).toBe('none');
      expect(q('section[aria-label="Tes parcours préférés"]')).toBeNull();
    });
  });

  describe('carte du temps v6', () => {
    afterEach(() => setTheme('tech', {}));
    const timed = ACTS.slice(0, 2).map((a, k) => ({ ...a, maxEleM: 1400, minEleM: 1000, points: a.points.map((p, i) => ({ ...p, ele: 1000 + i * 10, time: new Date(new Date('2026-05-02T09:00:00').getTime() + k * 86400000 + i * 90000).toISOString() })) })) as ActivityRecord[];
    const visible = (id: string) => last().layout[id].visibility;
    it('altitude : traits, tranches, puis la chronologie d’origine reste accessible', async () => {
      setTheme('filon', {});
      await render([...timed, ACTS[2]]);
      expect(visible('spent-line')).toBe('none');
      await act(async () => { button('Carte du temps').click(); });
      expect([visible('spent-line'), visible('time-old')]).toEqual(['visible', 'none']);
      expect(last().sources.spent.data.features.length).toBeGreaterThan(0);
      const s = q('section[aria-label="Temps par altitude"]');
      expect(s.textContent!.replace(/\s/g, ' ')).toContain('temps2 h');
      expect(s.querySelectorAll('li').length).toBeGreaterThan(3);
      expect(el.textContent).toContain('1 sortie sans heure dans la trace : pas comptée.');
      expect(q('input[type=range]')).toBeNull();
      await act(async () => { button('au fil des dates').click(); });
      expect([visible('spent-line'), visible('time-old')]).toEqual(['none', 'visible']);
      expect(q('input[type=range]')).not.toBeNull();
      await act(async () => { button('Revenir au temps passé').click(); });
      expect(visible('spent-line')).toBe('visible');
    });
    it('cercles : un marqueur par lieu, total de la zone et moments de la journée', async () => {
      setTheme('topographie', {}); h.pins.length = 0;
      await render(timed);
      await act(async () => { button('Carte du temps').click(); });
      expect(h.pins.length).toBeGreaterThan(0);
      expect(h.pins.every((t) => /^\d+(,\d)? (h|min)$/.test(t.replace(/\s/g, ' ')))).toBe(true);
      expect(q('section[aria-label="Temps par lieu"]').textContent!.replace(/\s/g, ' ')).toMatch(/^2 h dans la zone affichée.*Matin 2 h/);
    });
  });

  describe('lecture de la chronologie', () => {
    let queue: Function[], now: number;
    beforeEach(() => {
      queue = []; now = 1000;
      vi.spyOn(performance, 'now').mockImplementation(() => now);
      vi.stubGlobal('requestAnimationFrame', (cb: Function) => { queue.push(cb); return queue.length; });
      vi.stubGlobal('cancelAnimationFrame', () => {});
    });
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

    it('Lecture repart du début, avance sans reculer, s’arrête à la fin et le bouton redevient « Lecture »', async () => {
      await render(ACTS);
      await act(async () => { button('Carte du temps').click(); });
      const r = q('input[type=range]') as HTMLInputElement;
      await act(async () => { button('Lecture').click(); });
      expect(button('Pause')).toBeTruthy();
      expect(q('[role=status]').textContent).toMatch(/0 sortie /); // début : avant la première sortie
      let prev = -1, steps = 0;
      while (button('Pause') && steps < 400) {
        now += 50; steps++;
        const batch = queue.splice(0);
        await act(async () => { batch.forEach((cb) => cb(now)); });
        const v = Number(r.value);
        expect(v).toBeGreaterThanOrEqual(prev); prev = v;
      }
      expect(steps).toBeLessThan(400);
      expect(button('Lecture')).toBeTruthy();
      expect(Number(r.value)).toBe(Number(r.max));
      expect(q('[role=status]').textContent).toContain('3 sorties');
    });
  });
});
