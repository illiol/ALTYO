// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const h = vi.hoisted(() => ({ watch: vi.fn() }));
vi.mock('../data/storage', () => ({ idbGet: async () => undefined, idbPut: async () => 1, idbDelete: async () => undefined }));
vi.mock('../lib/locationSource', () => ({ isNativeGps: () => false, openLocationSettings: () => undefined, watchLocation: async (...a: any[]) => { h.watch(...a); return () => undefined; } }));

import { GpsRecorderPanel } from '../components/GpsRecorderPanel';
import { recordingBridge } from '../lib/recordingBridge';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const fix = (i: number) => ({ lat: 45 + i * 0.001, lon: 6, alt: 1000 + i, accuracy: 8, time: 1_800_000_000_000 + i * 10_000 });

describe('Naviguer + enregistrer : un seul GPS', () => {
  let box: HTMLDivElement, root: Root; const finished: any[] = [];
  beforeEach(() => { h.watch.mockClear(); finished.length = 0; box = document.createElement('div'); document.body.appendChild(box); root = createRoot(box); });
  afterEach(() => { act(() => root.unmount()); box.remove(); });
  const mount = async () => act(async () => { root.render(<GpsRecorderPanel userId="u" defaultSport="trail" visible onOpen={() => undefined} onFinish={(a) => finished.push(a)} />); });

  it('le guidage alimente l’enregistrement sans second suivi GPS, puis la sortie se termine', async () => {
    await mount();
    await act(async () => { recordingBridge.send({ type: 'start', title: 'Boucle des crêtes', sport: 'trail' }); });
    expect(recordingBridge.getState()).toMatchObject({ active: true, status: 'recording', external: true });
    for (let i = 1; i <= 4; i++) await act(async () => { recordingBridge.send({ type: 'fix', fix: fix(i) }); });
    expect(box.querySelector('[data-testid="gps-points"]')?.textContent).toBe('4');
    expect(h.watch).not.toHaveBeenCalled();

    await act(async () => { recordingBridge.send({ type: 'pause' }); });
    await act(async () => { recordingBridge.send({ type: 'fix', fix: fix(5) }); }); // en pause : ignorée
    expect(box.querySelector('[data-testid="gps-points"]')?.textContent).toBe('4');
    await act(async () => { recordingBridge.send({ type: 'resume' }); });
    expect(h.watch).not.toHaveBeenCalled(); // la reprise ne rouvre pas de second GPS tant que le guidage tourne

    await act(async () => { recordingBridge.send({ type: 'finish' }); });
    expect(finished).toHaveLength(1);
    expect(finished[0].title).toBe('Boucle des crêtes');
    expect(recordingBridge.getState().active).toBe(false);
  });

  it('quand le guidage s’arrête, l’enregistreur reprend son propre GPS ; un enregistrement déjà en cours n’est pas doublé', async () => {
    await mount();
    await act(async () => { recordingBridge.send({ type: 'start', title: 'A', sport: 'trail' }); });
    await act(async () => { recordingBridge.send({ type: 'start', title: 'B', sport: 'trail' }); }); // ignoré
    await act(async () => { recordingBridge.send({ type: 'nav-ended' }); });
    expect(h.watch).toHaveBeenCalledTimes(1);
    expect(recordingBridge.getState().external).toBe(false);
    await act(async () => { recordingBridge.send({ type: 'finish' }); }); // < 2 points : refusé avec un message, l'enregistrement reste
    expect(recordingBridge.getState()).toMatchObject({ active: true });
    expect(recordingBridge.getState().error).toMatch(/Pas assez de points/);
  });
});
