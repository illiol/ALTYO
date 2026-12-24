// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ActivityRecord } from '../types/altyo';

const h = vi.hoisted(() => ({ maps: [] as any[] }));

vi.mock('maplibre-gl', () => {
  class FakeMap {
    opts: any;
    handlers: Record<string, Function[]> = {};
    sources: Record<string, any> = {};
    layers: any[] = [];
    layout: Record<string, any> = {};
    paint: Record<string, any> = {};
    terrain: any = null;
    removed = false;

    constructor(opts: any) {
      this.opts = opts;
      h.maps.push(this);
    }
    addControl() {}
    on(ev: string, cb: Function) {
      (this.handlers[ev] ||= []).push(cb);
      if (ev === 'load') queueMicrotask(() => cb());
      return this;
    }
    once(ev: string, cb: Function) {
      return this.on(ev, cb);
    }
    addSource(id: string, s: any) {
      this.sources[id] = { ...s, setData: (d: any) => { this.sources[id].data = d; } };
      if (s.data) this.sources[id].data = s.data;
    }
    getSource(id: string) {
      return this.sources[id];
    }
    addLayer(l: any) {
      this.layers.push(l);
      this.layout[l.id] = { ...(l.layout || {}) };
      this.paint[l.id] = { ...(l.paint || {}) };
    }
    getLayer(id: string) {
      return this.layers.find((l) => l.id === id) || null;
    }
    removeLayer(id: string) {
      this.layers = this.layers.filter((l) => l.id !== id);
    }
    removeSource(id: string) {
      delete this.sources[id];
    }
    setLayoutProperty(id: string, k: string, v: any) {
      (this.layout[id] ||= {})[k] = v;
    }
    setPaintProperty(id: string, k: string, v: any) {
      (this.paint[id] ||= {})[k] = v;
    }
    isEasing() { return false; }
    getTerrain() { return null; }
    setTerrain(t: any) {
      this.terrain = t;
    }
    fitBounds() {}
    easeTo() {}
    getZoom() {
      return 13.2;
    }
    project(c: any) {
      return { x: 0, y: 0, c };
    }
    remove() {
      this.removed = true;
    }
  }

  class FakeMarker {
    setLngLat() { return this; }
    setPopup() { return this; }
    addTo() { return this; }
    remove() {}
  }

  return {
    default: {
      Map: FakeMap,
      NavigationControl: class {},
      Marker: FakeMarker,
      Popup: class { setDOMContent() { return this; } }
    }
  };
});

const { Map2D3DView } = await import('../components/Map2D3DView');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_ACT: ActivityRecord = {
  id: 'act-1',
  title: 'Tour du Lac',
  sport: 'trail',
  date: '2026-05-10T08:00:00.000Z',
  distanceKm: 12.4,
  elevationGainM: 650,
  durationSec: 5400,
  avgSpeedKmh: 8.2,
  trainingLoad: 95,
  points: [
    { lat: 44.565, lon: 6.495, ele: 950, t: 0 },
    { lat: 44.572, lon: 6.505, ele: 1250, t: 2700 },
    { lat: 44.565, lon: 6.495, ele: 950, t: 5400 }
  ],
  splits: []
} as unknown as ActivityRecord;

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  h.maps = [];
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('Map2D3DView, MapControlsOverlay et MapLayersSheet', () => {
  it('affiche les contrôles adaptés à chaque contenu (tracer / importer), plus de barre de modes interne', async () => {
    await act(async () => { root.render(<Map2D3DView activities={[SAMPLE_ACT]} guides={[]} onChangeGuides={() => {}} activeTab="replay" />); });
    expect(container.querySelector('[role="tablist"]')).toBeNull(); // un seul jeu d'onglets : celui de l'écran Carte
    expect(container.querySelector('button[aria-label="Tracer un parcours sur la carte"]')).toBeNull();

    await act(async () => { root.render(<Map2D3DView activities={[SAMPLE_ACT]} guides={[]} onChangeGuides={() => {}} activeTab="prepare" />); });
    expect(container.querySelector('button[aria-label="Tracer un parcours sur la carte"]')).toBeTruthy();

    await act(async () => { root.render(<Map2D3DView activities={[SAMPLE_ACT]} guides={[]} onChangeGuides={() => {}} activeTab="navigate" />); });
    expect(container.querySelector('button[aria-label="Importer un parcours (GPX, KML, TCX ou GeoJSON)"]')).toBeTruthy();
  });

  it('2D | 3D : contrôle segmenté, la valeur active est exposée', async () => {
    await act(async () => { root.render(<Map2D3DView activities={[SAMPLE_ACT]} />); });
    const seg = container.querySelector('[role="group"][aria-label="Mode d’affichage de la carte"]')!;
    const [b2d, b3d] = Array.from(seg.querySelectorAll('button')) as HTMLButtonElement[];
    expect(b3d.getAttribute('aria-pressed')).toBe('true');
    await act(async () => { b2d.click(); });
    expect(b2d.getAttribute('aria-pressed')).toBe('true');
  });

  it('ouvre la feuille des couches : le choix d’un fond la laisse ouverte, il est mémorisé, et une couche s’active', async () => {
    await act(async () => { root.render(<Map2D3DView activities={[SAMPLE_ACT]} />); });

    const layersBtn = Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label')?.startsWith('Couches')) as HTMLButtonElement;
    expect(layersBtn.getAttribute('aria-expanded')).toBe('false');
    expect(layersBtn.getAttribute('aria-label')).toContain('Plan IGN'); // le nom du fond actif reste lu par le lecteur d’écran

    await act(async () => { layersBtn.click(); });
    expect(layersBtn.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('[role="dialog"][aria-label="Couches et fonds de carte"]')).toBeTruthy();

    const photo = Array.from(container.querySelectorAll('[role="group"][aria-label="Fond de carte"] button')).find((b) => b.textContent === 'Photo') as HTMLButtonElement;
    await act(async () => { photo.click(); });
    expect(container.querySelector('[role="dialog"][aria-label="Couches et fonds de carte"]')).toBeTruthy(); // toujours ouverte
    expect(localStorage.getItem('altyo.map.base.v1')).toBe('photo');

    const pentesCheckbox = Array.from(container.querySelectorAll('input[type="checkbox"]')).find((i) =>
      i.parentElement?.textContent?.includes('Pentes de montagne')
    ) as HTMLInputElement;
    expect(pentesCheckbox).toBeTruthy();

    await act(async () => { pentesCheckbox.click(); });
    expect(pentesCheckbox.checked).toBe(true);
    expect(JSON.parse(localStorage.getItem('altyo.map.overlays.v1') || '{}').on.pentes).toBe(true);
  });
});
