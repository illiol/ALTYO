// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
vi.mock('../components/ConditionsCard', () => ({ ConditionsCard: () => null }));
import { SummitSheet } from '../components/GlobalSearch';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// Données synthétiques (sommet et traces inventés)
const peak = { id: 1, name: 'Pic Test', ele: 2300, lat: 44.5, lon: 6.4 };
const track = (id: string, startLat: number) => ({
  id, userId: 'u', title: `Sortie ${id}`, sport: 'trail', date: '2026-12-01', durationSec: 3600, distanceKm: 12, elevationGainM: 1500, elevationLossM: 1500,
  maxEleM: 2300, minEleM: 800, points: [{ lat: startLat, lon: 6.4, ele: 800 }, { lat: 44.5005, lon: 6.4, ele: 2290 }]
}) as any;

const mount = async (acts: any[], onGoal: any) => {
  const el = document.createElement('div');
  await act(async () => { createRoot(el).render(<SummitSheet peak={peak} activities={acts} onOpenActivity={() => {}} onGoal={onGoal} onBack={() => {}} />); });
  const b = [...el.querySelectorAll('button')].find((x) => x.textContent === 'En faire mon objectif')!;
  await act(async () => { b.click(); });
};

describe('Objectif « sommet »', () => {
  it('le dénivelé proposé vient de tes sorties vers ce sommet', async () => {
    const onGoal = vi.fn();
    await mount([track('a', 44.45), track('b', 44.4502)], onGoal);
    expect(onGoal).toHaveBeenCalledWith(peak, 1500);
  });
  it('sans sortie vers ce sommet : aucun dénivelé inventé', async () => {
    const onGoal = vi.fn();
    await mount([], onGoal);
    expect(onGoal).toHaveBeenCalledWith(peak, null);
  });
});
