// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ObjectiveCard, daysUntil } from '../components/ObjectiveCard';
import type { TrainingProgram } from '../types/altyo';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const prog = { title: 'Plan 10 km', goalDescription: '10 km · Corrida', goalDate: '2027-02-21', daysPerWeek: 4, goalDistanceKm: 10 } as TrainingProgram;

describe('daysUntil', () => {
  it('compte les jours jusqu’à l’objectif', () => {
    expect(daysUntil('2027-02-21', '2026-12-16')).toBe(67);
    expect(daysUntil('2026-12-16', '2026-12-16')).toBe(0);
    expect(daysUntil('2026-12-10', '2026-12-16')).toBe(-6);
  });
  it('date illisible : null, jamais un nombre inventé', () => {
    expect(daysUntil('', '2026-12-16')).toBeNull();
    expect(daysUntil('bientôt', '2026-12-16')).toBeNull();
  });
});

describe('ObjectiveCard', () => {
  it('affiche le compte à rebours et les faits connus, sans D+ inventé', () => {
    const el = document.createElement('div');
    act(() => { createRoot(el).render(<ObjectiveCard program={prog} today="2026-12-16" />); });
    expect(el.textContent).toContain('J−67');
    expect(el.textContent).toContain('10 km');
    expect(el.textContent).toContain('4 séances par semaine');
    expect(el.textContent).not.toContain('+0 m');
  });
});
