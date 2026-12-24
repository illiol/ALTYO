// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { goBack, useBack } from '../lib/backStack';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ active, close }: { active: boolean; close: () => void }) { useBack(active, close); return null; }

describe('bouton Retour', () => {
  it('ferme le dessus de la pile, puis le dessous ; rien d’ouvert : false', async () => {
    const root = createRoot(document.createElement('div'));
    const a = vi.fn(), b = vi.fn();
    const show = (x: boolean, y: boolean) => act(async () => { root.render(<><Probe active={x} close={a} /><Probe active={y} close={b} /></>); });
    await show(false, false);
    expect(goBack()).toBe(false);
    await show(true, false);
    await show(true, true); // la fiche, puis une fenêtre par-dessus
    expect(goBack()).toBe(true);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([0, 1]);
    await show(true, false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // Échap : même effet
    expect(a).toHaveBeenCalledTimes(1);
    await act(async () => { root.unmount(); });
    expect(goBack()).toBe(false);
  });
});
