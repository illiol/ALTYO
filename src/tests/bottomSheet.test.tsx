// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BottomSheet, snapAfterDrag } from '../components/BottomSheet';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('Panneau glissant', () => {
  it('après un glissé, se cale sur la position la plus proche', () => {
    expect(snapAfterDrag('moitie', -300, 800)).toBe('plein');   // tiré vers le haut
    expect(snapAfterDrag('moitie', 150, 800)).toBe('replie');   // tiré vers le bas
    expect(snapAfterDrag('moitie', 40, 800)).toBe('moitie');    // petit glissé : reste
    expect(snapAfterDrag('plein', 500, 800)).toBe('moitie');
  });
  it('une touche sur la poignée l’agrandit ; Échap et la croix le ferment', async () => {
    const onClose = vi.fn();
    const el = document.createElement('div'); document.body.appendChild(el);
    await act(async () => { createRoot(el).render(<BottomSheet title="Trace : test" onClose={onClose} initial="moitie"><p>contenu</p></BottomSheet>); });
    const dialog = el.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-label')).toBe('Trace : test');
    expect(dialog.getAttribute('aria-modal')).toBe('false');
    const handle = el.querySelector('button[aria-label="Agrandir le panneau"]') as HTMLButtonElement;
    await act(async () => {
      handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 400 }));
      handle.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientY: 400 }));
    });
    expect(el.querySelector('[role="dialog"]')!.getAttribute('aria-modal')).toBe('true'); // plein écran
    await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => { (el.querySelector('button[aria-label="Fermer le panneau"]') as HTMLButtonElement).click(); });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
