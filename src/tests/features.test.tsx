// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ManualActivityDialog, useManualForm } from '../features/journal/ManualActivityDialog';
import { WellnessForm, useWellnessForm } from '../features/coach/WellnessForm';
import { AthletePanel } from '../features/moi/AthletePanel';
import type { ActivityRecord, AthleteProfile, PlannedSession, WellnessEntry } from '../types/altyo';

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

it('séance prévue faite sans montre : la saisie part d’elle et la renvoie à l’enregistrement, puis redevient libre', () => {
  const onAdd = vi.fn(), s = { id: 's1', title: 'Côtes', sport: 'trail', date: '2027-01-07', targetDurationMin: 70 } as PlannedSession;
  let form!: ReturnType<typeof useManualForm>;
  const Host = () => { form = useManualForm(); return <ManualActivityDialog form={form} userId="fictif" onAdd={onAdd} onClose={() => {}} />; };
  const submit = () => act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  act(() => root.render(<Host />));
  act(() => form.fillFrom(s)); act(() => form.setManualRpe('6'));
  submit();
  expect(onAdd.mock.calls[0]).toMatchObject([{ title: 'Côtes', sport: 'trail', date: '2027-01-07', durationSec: 4200, rpe: 6 }, { id: 's1' }]);
  submit();
  expect(onAdd.mock.calls[1][1]).toBeNull();
  expect(onAdd.mock.calls[1][0].rpe).toBeUndefined();
});

it('profil : les repères se tapent chiffre par chiffre ; une valeur impossible est signalée et l’ancienne reste utilisée', () => {
  let saved = {} as AthleteProfile;
  const Host = () => {
    const [p, setP] = useState({ id: 'fictif', fullName: 'Fictif', email: 'x@test.local', primarySport: 'trail', coachStyle: 'direct', isDemo: false } as AthleteProfile);
    saved = p; const no = () => {};
    return <AthletePanel profile={p} homeVersion="neutre" gear={[]} activities={[]} onProfile={(x) => setP((q) => ({ ...q, ...x }))} onHomeVersion={no} onGear={no} synced={null} />;
  };
  act(() => root.render(<Host />));
  const field = (label: string) => document.getElementById([...el.querySelectorAll('label')].find((l) => l.textContent!.startsWith(label))!.htmlFor) as HTMLInputElement;
  type(field('Année'), '1988'); type(field('VMA'), '16,5'); type(field('FC max'), '186');
  expect(field('Année').value).toBe('1988');
  expect(saved).toMatchObject({ birthYear: 1988, vmaKmh: 16.5, maxHr: 186 });
  const fc = field('FC max');
  act(() => { fc.focus(); }); type(fc, '0'); // 1860
  act(() => { fc.blur(); });
  expect(saved.maxHr).toBe(186);
  expect(el.querySelector('[role=alert]')!.textContent).toContain('186 reste utilisé');
});

it('bien-être : la saisie du jour est reprise, complétée, et un champ se retire', () => {
  const onSave = vi.fn<(e: WellnessEntry) => void>();
  const Host = () => <WellnessForm form={useWellnessForm()} saved={{ date: '2026-12-25', fatigueScore: 3, sleepHours: 7.5, soreness: 2 }} onSave={onSave} />;
  act(() => root.render(<Host />));
  const scale = (i: number, n: number) => el.querySelectorAll('fieldset')[i].querySelectorAll('button')[n - 1];
  expect(scale(0, 3).getAttribute('aria-pressed')).toBe('true');
  act(() => { scale(3, 4).click(); scale(2, 2).click(); });
  act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(onSave.mock.calls[0][0]).toMatchObject({ fatigueScore: 3, sleepHours: 7.5, stressLevel: 4 });
  expect(onSave.mock.calls[0][0]).not.toHaveProperty('soreness');
});

it('bien-être : une saisie après minuit est datée du jour, pas de la veille', () => {
  const tz = process.env.TZ; process.env.TZ = 'Europe/Paris';
  vi.useFakeTimers({ now: new Date('2026-12-24T23:30:00Z'), toFake: ['Date'] }); // 0 h 30 le 25 à Paris
  try {
    const onSave = vi.fn<(e: WellnessEntry) => void>();
    const Host = () => <WellnessForm form={useWellnessForm()} onSave={onSave} />;
    act(() => root.render(<Host />));
    const submit = () => act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    submit();
    expect(onSave).not.toHaveBeenCalled(); // rien de rempli : rien d'enregistré
    act(() => { el.querySelectorAll('fieldset')[0].querySelectorAll('button')[6].click(); });
    submit();
    expect(onSave.mock.calls).toEqual([[{ date: '2026-12-25', fatigueScore: 7 }]]); // les champs non touchés sont absents
  } finally { vi.useRealTimers(); process.env.TZ = tz; }
});
