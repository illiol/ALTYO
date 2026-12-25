// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PlanRecalibrate } from '../components/PlanRecalibrate';
import type { PlannedSession } from '../types/altyo';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const s = (id: string, date: string, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 60, description: 'd', status: 'planned', ...o
});
let root: Root, el: HTMLElement;
const mount = async (sessions: PlannedSession[], onApply = vi.fn()) => {
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
  await act(async () => root.render(<PlanRecalibrate activities={[]} fresh sessions={sessions} today="2026-12-15" onApply={onApply} />));
  return onApply;
};
const click = async (t: string) => act(async () => ([...el.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement).click());
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Recaler mon plan (écran)', () => {
  it('invisible sans séance manquée', async () => {
    await mount([s('a', '2026-12-18')]);
    expect(el.textContent).toBe('');
  });
  it('propose, montre les changements, n’applique qu’après accord', async () => {
    const onApply = await mount([s('m', '2026-12-13'), s('y', '2026-12-16')]);
    expect(el.textContent).toContain('1 séance prévue');
    await click('Recaler mon plan');
    expect(el.textContent).toContain('Rien ne change avant ton accord');
    expect(onApply).not.toHaveBeenCalled();
    await click('Appliquer');
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].find((x: PlannedSession) => x.id === 'm').date).toBe('2026-12-15');
  });
  it('refuser ne change rien et masque la carte', async () => {
    const onApply = await mount([s('m', '2026-12-13')]);
    await click('Recaler mon plan'); await click('Refuser');
    expect(onApply).not.toHaveBeenCalled();
    expect(el.textContent).toBe('');
  });
});
