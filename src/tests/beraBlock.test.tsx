// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

// Réponse simulée de la fonction serveur (bulletin inventé pour le test)
vi.mock('../lib/cloudServices', () => ({
  fetchBera: vi.fn(async (lat: number) => lat > 45
    ? { massif: { id: 2, name: 'Massif hors saison' }, offSeason: true }
    : { massif: { id: 21, name: 'Massif A' }, bulletin: { massif: 'Massif A', bulletinDate: '2026-12-21T16:00:00', validUntil: '2026-12-22T16:00:00', riskMax: 3, risk1: 2, risk2: 3, altitude: '2200', loc1: '<2200', loc2: '>2200', riskJ2: 2, dateJ2: '2026-12-23T00:00:00', comment: '', slopes: ['N', 'NE'], summary: 'Plaques à vent en altitude.' } })
}));
import { BeraBlock } from '../components/ConditionsCard';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const render = async (lat: number) => {
  const el = document.createElement('div');
  await act(async () => { createRoot(el).render(<BeraBlock position={{ lat, lon: 6.5 }} />); });
  await act(async () => { await Promise.resolve(); });
  return el.textContent ?? '';
};

describe('Bulletin avalanche', () => {
  it('affiche le niveau publié, l’altitude, le lendemain, les pentes et la source datée', async () => {
    const t = await render(44.5);
    expect(t).toContain('Risque 3 – Marqué (2 sous 2200 m, 3 au-dessus)');
    expect(t).toContain('Le lendemain : risque 2 – Limité.');
    expect(t).toContain('Pentes les plus exposées : N, NE.');
    expect(t).toContain('Source : Météo-France');
    expect(t).toContain('Un risque faible n’est jamais une absence de risque');
    expect(t).not.toMatch(/sans danger/i);
  });
  it('hors saison : le dit simplement', async () => {
    expect(await render(45.5)).toContain('pas de bulletin publié en ce moment');
  });
});
