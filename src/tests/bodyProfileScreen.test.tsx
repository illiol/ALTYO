// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BodyProfileScreen } from '../components/BodyProfileScreen';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLElement | null = null;
afterEach(() => { el?.remove(); el = null; });

async function mount(onDone: (f: any) => void) {
  el = document.createElement('div');
  document.body.appendChild(el);
  await act(async () => { createRoot(el!).render(<BodyProfileScreen onRestore={() => {}} firstName="Léa" onDone={onDone} />); });
  return el;
}
const type = async (input: HTMLInputElement, v: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('Première connexion : questions de profil', () => {
  it('« Passer » rend null sans rien exiger', async () => {
    const done = vi.fn();
    const r = await mount(done);
    await act(async () => { [...r.querySelectorAll('button')].find((b) => b.textContent === 'Passer')!.click(); });
    expect(done).toHaveBeenCalledWith(null);
  });

  it('valeur absurde : message et rien enregistré ; valeurs correctes : enregistrées', async () => {
    const done = vi.fn();
    const r = await mount(done);
    const [birth, hours] = [...r.querySelectorAll('input')] as HTMLInputElement[];
    await type(hours, '90');
    await act(async () => { r.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(r.querySelector('[role=alert]')?.textContent).toMatch(/Heures visées/);
    expect(done).not.toHaveBeenCalled();
    await type(hours, '7,5');
    await type(birth, '1990');
    await act(async () => { r.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(done).toHaveBeenCalledWith({ birthYear: 1990, weeklyHoursTarget: 7.5, weeklyHoursSet: true });
  });
  it('ne demande ni poids, ni taille, ni genre', async () => {
    expect((await mount(vi.fn())).textContent).not.toMatch(/poids|taille|genre/i);
  });
});
