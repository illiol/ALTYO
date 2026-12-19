// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { coverageAt, statusChips } from '../lib/mapStatus';
import { loadBaseChoice, saveBaseChoice } from '../lib/basemaps';
import type { Zone } from '../lib/offlineTiles';

const z = (bbox?: Zone['bbox']): Zone => ({ id: 'a', guideId: 'g', guideName: 'B', layer: 'ign', tiles: 1, bytes: 1, zmax: 15, date: '2026-12-17', bbox });
const texts = (c: ReturnType<typeof statusChips>) => c.map((x) => x.text);

describe('barre d’état de la carte', () => {
  it('GPS : précision et ton', () => {
    expect(texts(statusChips({ online: true, gps: { accuracyM: 8 } }))).toEqual(['GPS ±8 m']);
    expect(statusChips({ online: true, gps: { accuracyM: 35 } })[0].tone).toBe('warn');
    expect(texts(statusChips({ online: true, gps: { accuracyM: 80 } }))).toEqual(['GPS ±80 m (imprécis)']);
    expect(texts(statusChips({ online: true, gps: 'searching' }))).toEqual(['GPS : recherche…']);
    expect(texts(statusChips({ online: true, gps: 'off' }))).toEqual([]);
  });
  it('hors ligne : dit si la carte est disponible ici ; en ligne, silence sauf bonne nouvelle', () => {
    expect(texts(statusChips({ online: false, gps: 'off', coverage: 'here' }))).toEqual(['Hors ligne', 'Carte enregistrée ici']);
    expect(texts(statusChips({ online: false, gps: 'off', coverage: 'outside' }))).toEqual(['Hors ligne', 'Carte non enregistrée ici']);
    expect(texts(statusChips({ online: false, gps: 'off', coverage: 'none' }))).toEqual(['Hors ligne', 'Aucune carte hors ligne']);
    expect(texts(statusChips({ online: true, gps: 'off', coverage: 'outside' }))).toEqual([]);
  });
  it('couverture à un point', () => {
    expect(coverageAt([], 6, 45)).toBe('none');
    expect(coverageAt([z([5.9, 44.9, 6.1, 45.1])], 6, 45)).toBe('here');
    expect(coverageAt([z([5.9, 44.9, 6.1, 45.1])], 2, 48)).toBe('outside');
    expect(coverageAt([z()], 6, 45)).toBe('outside');
  });
});

describe('fond de carte mémorisé', () => {
  beforeEach(() => localStorage.clear());
  it('plan par défaut, choix conservé, valeur inconnue ignorée', () => {
    expect(loadBaseChoice()).toBe('plan');
    saveBaseChoice('photo');
    expect(loadBaseChoice()).toBe('photo');
    localStorage.setItem('altyo.map.base.v1', 'hologramme');
    expect(loadBaseChoice()).toBe('plan');
  });
});
