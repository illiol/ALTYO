// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { goBack, useBack, useModal } from '../lib/backStack';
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

function Win({ children }: { children?: React.ReactNode }) { const box = useModal(); return <div ref={box} role="dialog"><button>dedans</button>{children}</div>; }

describe('fenêtre ouverte', () => {
  it('rend le reste de la page inerte, y entre, puis rend tout et revient au bouton d’origine', async () => {
    const host = document.createElement('div'), nav = document.createElement('nav');
    document.body.append(host, nav);
    const root = createRoot(host);
    const show = (a: boolean, b: boolean) => act(async () => { root.render(<><header /><main><button id="ouvrir">Ouvrir</button><p />{a && <Win>{b && <Win />}</Win>}</main></>); });
    const inert = () => [...document.querySelectorAll('[inert]')].map((x) => x.tagName);
    await show(false, false);
    document.getElementById('ouvrir')!.focus();
    await show(true, false);
    expect(inert()).toEqual(['HEADER', 'BUTTON', 'P', 'NAV']);
    expect(document.activeElement!.getAttribute('role')).toBe('dialog');
    await show(true, true); // verrou d'écran par-dessus l'enregistrement
    expect(inert()).toEqual(['HEADER', 'BUTTON', 'P', 'BUTTON', 'NAV']);
    await show(true, false);
    expect(inert()).toEqual(['HEADER', 'BUTTON', 'P', 'NAV']);
    await show(false, false);
    expect(inert()).toEqual([]);
    expect(document.activeElement!.id).toBe('ouvrir');
    await act(async () => { root.unmount(); });
    host.remove(); nav.remove();
  });
});
