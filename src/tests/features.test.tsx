// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ManualActivityDialog, useManualForm } from '../features/journal/ManualActivityDialog';
import { AthletePanel } from '../features/moi/AthletePanel';
import type { ActivityRecord, AthleteProfile } from '../types/altyo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLElement, root: Root;
beforeEach(() => { el = document.body.appendChild(document.createElement('div')); root = createRoot(el); });
afterEach(() => { act(() => root.unmount()); el.remove(); });
const type = (input: HTMLInputElement, text: string) => {
  for (let i = 1; i <= text.length; i++) act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, input.value + text[i - 1]);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

it('séance manuelle : les champs laissés vides n’inventent ni fréquence cardiaque, ni distance, ni dénivelé', () => {
  const onAdd = vi.fn<(a: ActivityRecord) => void>();
  const Host = () => <ManualActivityDialog form={useManualForm()} userId="fictif" onAdd={onAdd} onClose={() => {}} />;
  act(() => root.render(<Host />));
  act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(onAdd.mock.calls[0][0]).toMatchObject({ distanceKm: 0, elevationGainM: 0, avgSpeedKmh: 0, durationSec: 2700 });
  expect(onAdd.mock.calls[0][0].avgHr).toBeUndefined();
});

it('profil : année de naissance, taille et poids se tapent chiffre par chiffre', () => {
  let saved = {} as AthleteProfile;
  const Host = () => {
    const [p, setP] = useState({ id: 'fictif', fullName: 'Fictif', email: 'x@test.local', primarySport: 'trail', coachStyle: 'direct', isDemo: false } as AthleteProfile);
    saved = p; const no = () => {};
    return <AthletePanel profile={p} homeVersion="neutre" gear={[]} activities={[]} onProfile={(x) => setP((q) => ({ ...q, ...x }))} onHomeVersion={no} onGear={no} onSave={no} onPrivacy={no} onLogout={no} onDelete={no} />;
  };
  act(() => root.render(<Host />));
  const field = (label: string) => [...el.querySelectorAll('label')].find((l) => l.textContent!.startsWith(label))!.querySelector('input')!;
  type(field('Année'), '1988'); type(field('Taille'), '181'); type(field('Poids'), '74,5');
  expect(field('Année').value).toBe('1988');
  expect(saved).toMatchObject({ birthYear: 1988, heightCm: 181, weightKg: 74.5 });
});
