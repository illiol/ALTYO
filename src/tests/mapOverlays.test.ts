// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_OVERLAYS, OVERLAYS, loadOverlays, overlayAvailable, saveOverlays } from '../lib/mapOverlays';

const def = (id: string) => OVERLAYS.find((o) => o.id === id)!;

describe('couches de la carte', () => {
  beforeEach(() => localStorage.clear());
  it('réglages par défaut : ombrage seul', () => {
    expect(loadOverlays()).toEqual(DEFAULT_OVERLAYS);
    expect(DEFAULT_OVERLAYS.on).toEqual({ pentes: false, courbes: false, ombrage: true });
  });
  it('enregistre et relit ; une valeur absurde est ignorée', () => {
    saveOverlays({ on: { pentes: true, courbes: false, ombrage: true }, opacity: 0.5 });
    expect(loadOverlays().on.pentes).toBe(true);
    localStorage.setItem('altyo.map.overlays.v1', JSON.stringify({ on: { pentes: 'oui' }, opacity: 7 }));
    const l = loadOverlays();
    expect(l.on.pentes).toBe(false);
    expect(l.opacity).toBe(1);
    localStorage.setItem('altyo.map.overlays.v1', '{pas du json');
    expect(loadOverlays()).toEqual(DEFAULT_OVERLAYS);
  });
  it('couches IGN seulement en France, ombrage seulement sur les plans', () => {
    expect(overlayAvailable(def('pentes'), 'ign', true)).toBe(true);
    expect(overlayAvailable(def('pentes'), 'ortho', true)).toBe(true);
    expect(overlayAvailable(def('pentes'), 'clair', true)).toBe(true); // IGN se superpose à n'importe quel fond, en France
    expect(overlayAvailable(def('pentes'), 'monde', false)).toBe(false);
    expect(overlayAvailable(def('courbes'), 'satellite', false)).toBe(false);
    expect(overlayAvailable(def('ombrage'), 'ortho', true)).toBe(false);
    expect(overlayAvailable(def('ombrage'), 'classique', false)).toBe(true);
  });
});
