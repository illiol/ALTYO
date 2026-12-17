// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThresholdCalculators } from '../components/ThresholdCalculators';
import type { AthleteProfile } from '../types/altyo';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLElement | null = null;
afterEach(() => { el?.remove(); el = null; });
const profile = { id: 'p', email: '', fullName: 'T', isDemo: false, primarySport: 'running', level: 'intermediaire', weeklyHoursTarget: 5, coachStyle: 'direct' } as AthleteProfile;

async function mount(onSave: (p: any) => void) {
  el = document.createElement('div');
  document.body.appendChild(el);
  await act(async () => { createRoot(el!).render(<ThresholdCalculators profile={profile} onSave={onSave} />); });
  return el;
}
const type = async (input: HTMLInputElement, v: string) => {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); });
};
const click = async (r: HTMLElement, label: string) => { await act(async () => { [...r.querySelectorAll('button')].find((b) => b.textContent === label)!.click(); }); };

describe('Calculateurs VMA, seuil, FTP', () => {
  it('VMA : calcule, affiche et enregistre dans le profil', async () => {
    const save = vi.fn();
    const r = await mount(save);
    await type(r.querySelector('input[placeholder="1650"]') as HTMLInputElement, '1800');
    expect(r.textContent).toContain('18 km/h');
    await click(r, 'Enregistrer ma VMA');
    expect(save).toHaveBeenCalledWith({ vmaKmh: 18 });
  });
  it('valeur absurde : message, rien enregistré', async () => {
    const save = vi.fn();
    const r = await mount(save);
    await type(r.querySelector('input[placeholder="1650"]') as HTMLInputElement, '50');
    await click(r, 'Enregistrer ma VMA');
    expect(save).not.toHaveBeenCalled();
    expect(r.textContent).toMatch(/entre 800 et 2600/);
  });
  it('seuil et FTP', async () => {
    const save = vi.fn();
    const r = await mount(save);
    await type(r.querySelector('input[placeholder="6000"]') as HTMLInputElement, '6000');
    await type(r.querySelector('input[placeholder="168"]') as HTMLInputElement, '170');
    await click(r, 'Enregistrer mon seuil');
    expect(save).toHaveBeenCalledWith({ thresholdPaceSecKm: 300, thresholdHr: 170 });
    await type(r.querySelector('input[placeholder="250"]') as HTMLInputElement, '250');
    await click(r, 'Enregistrer ma FTP');
    expect(save).toHaveBeenCalledWith({ ftpWatts: 238 });
  });
});
