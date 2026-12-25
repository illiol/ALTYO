// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActivityFromPoints, hasNoDate, sameUndatedTrack, withDate } from '../lib/gpxParser';
import { UndatedImport, UndatedOutings } from '../features/journal/Undated';
import { mergeActivities } from '../lib/dedup';
import type { ActivityRecord } from '../types/altyo';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLElement, root: Root;
beforeEach(() => { el = document.body.appendChild(document.createElement('div')); root = createRoot(el); });
afterEach(() => { act(() => root.unmount()); el.remove(); });
const click = (t: string) => act(() => { [...el.querySelectorAll('button')].find((b) => b.textContent === t)!.click(); });
const setDate = (v: string, i = 0) => act(() => {
  const input = el.querySelectorAll<HTMLInputElement>('input[type=date]')[i];
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const build = (time?: string, lat = 45) => buildActivityFromPoints([0, 1, 2].map((i) => ({ lat: lat + i * 0.01, lon: 6, ele: 1000, ...(time ? { time: new Date(Date.parse(time) + i * 600000).toISOString() } : {}) })), 'Tour du lac', 'u', 'trail', 'gpx');

describe('fichier sans date', () => {
  it('reconnu ; ni une sortie avec heures, ni la démo, ni une date déjà donnée', () => {
    const a = build();
    expect(hasNoDate(a)).toBe(true);
    expect([hasNoDate(build('2026-12-20T08:00:00Z')), hasNoDate({ ...a, source: 'demo' }), hasNoDate(withDate(a, '2026-12-01')), hasNoDate({ ...a, points: [] })]).toEqual([false, false, false, false]);
  });
  it('même trace : deux jours donnent deux sorties, le même jour un doublon', () => {
    const one = withDate(build(), '2026-12-01');
    expect(sameUndatedTrack(one, build())).toBe(true);
    expect(sameUndatedTrack(one, build(undefined, 46))).toBe(false);
    expect(mergeActivities([one], [withDate(build(), '2026-12-08')]).added).toHaveLength(1);
    expect(mergeActivities([one], [withDate(build(), '2026-12-01')]).duplicates).toBe(1);
  });
  it('import : aucune date proposée ; la sortie part avec le jour donné', () => {
    const save = vi.fn<(a: ActivityRecord) => void>();
    act(() => root.render(<UndatedImport activity={build()} left={1} twinDate="2026-12-01" onSave={save} onRoute={() => '10 parcours au maximum.'} onSkip={() => {}} />));
    expect(el.querySelector('input')!.value).toBe('');
    expect(el.textContent).toContain('déjà dans ton journal, au 1 déc. 2026');
    click('Ajouter à mon journal');
    expect(save).not.toHaveBeenCalled();
    click('C’est un parcours à suivre');
    expect(el.querySelector('[role=alert]')!.textContent).toContain('10 parcours');
    setDate('2026-11-08');
    act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(save.mock.calls[0][0]).toMatchObject({ date: '2026-11-08', dateGiven: true });
  });
  it('anciennes sorties : date corrigée ou confirmée, empreinte gardée, puis plus de question', () => {
    const a = build(), b = { ...build(undefined, 46), id: 'b' }, fix = vi.fn<(l: ActivityRecord[]) => void>();
    act(() => root.render(<UndatedOutings activities={[a, b, build('2026-12-20T08:00:00Z')]} onFix={fix} />));
    expect(el.querySelectorAll('li')).toHaveLength(2);
    setDate('2026-10-03');
    click('Enregistrer ces dates');
    const [x, y] = fix.mock.calls[0][0];
    expect([x.date, x.hash, y.date]).toEqual(['2026-10-03', a.hash, b.date]);
    act(() => root.render(<UndatedOutings activities={[x, y]} onFix={fix} />));
    expect(el.innerHTML).toBe('');
  });
});
