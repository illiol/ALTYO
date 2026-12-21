// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FormeCurve, PlanForecast } from '../components/FormeCharts';
import { HelpTip } from '../components/HelpTip';
import { PlanPreview } from '../components/PlanPreview';
import { formHistory } from '../domain/loadEngine';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.now();
const iso = (n: number) => new Date(NOW + n * 86400000).toISOString().slice(0, 10);
const act1 = (d: string): ActivityRecord => ({ id: d, userId: 'u', title: 't', sport: 'running', date: d, durationSec: 3600, distanceKm: 10, trainingLoad: 60, points: [], splits: [], source: 'fit' } as unknown as ActivityRecord);
const hist = (days: number) => formHistory(Array.from({ length: Math.floor(days / 2) }, (_, i) => act1(iso(-i * 2))), undefined, 56, NOW);
const ses = (id: string, date: string, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: '', status: 'planned', ...o
});

let root: Root, el: HTMLElement;
const mount = async (node: React.ReactNode) => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); await act(async () => root.render(node)); };
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Courbe de forme (Forme › Charge)', () => {
  it('avec 80 jours d’historique : courbe, tendance en mots', async () => {
    await mount(<FormeCurve history={hist(80)} />);
    expect(el.querySelector('svg[role=img]')).toBeTruthy();
    expect(el.textContent).toMatch(/forme de fond (est stable|a progressé|a baissé)/);
  });
  it('historique court : pas de tendance, mise en garde', async () => {
    await mount(<FormeCurve history={hist(14)} />);
    expect(el.textContent).toContain('il faut environ 8 semaines');
    expect(el.textContent).not.toMatch(/a progressé|a baissé|est stable/);
  });
  it('sans charge : indisponible', async () => {
    await mount(<FormeCurve history={null} />);
    expect(el.textContent).toContain('Indisponible');
  });
});

describe('Serai-je frais le jour J ?', () => {
  const plan = Array.from({ length: 20 }, (_, i) => ses('p' + i, iso(1 + i), { targetLoad: 55 }));
  it('verdict daté, estimation signalée', async () => {
    await mount(<PlanForecast history={hist(80)} sessions={plan} goalDate={iso(21)} />);
    expect(el.textContent).toContain('Serai-je frais le jour J ?');
    expect(el.textContent).toMatch(/fraîcheur estimée [+-]?\d+ : /);
    expect(el.textContent).toContain('pointillés = estimation');
  });
  it('historique court : « Trop tôt pour estimer », pas de verdict', async () => {
    await mount(<PlanForecast history={hist(10)} sessions={plan} goalDate={iso(21)} />);
    expect(el.textContent).toContain('Trop tôt pour estimer');
    expect(el.textContent).not.toContain('fraîcheur estimée');
  });
  it('invisible sans date d’objectif future', async () => {
    await mount(<PlanForecast history={hist(80)} sessions={plan} goalDate={iso(-3)} />);
    expect(el.textContent).toBe('');
  });
  it('aucune séance prévue : le dit', async () => {
    await mount(<PlanForecast history={hist(80)} sessions={[]} goalDate={iso(14)} />);
    expect(el.textContent).toContain('repos complet');
  });
});

describe('Aide « ? »', () => {
  it('ouvre et ferme l’explication', async () => {
    await mount(<HelpTip label="un terme">Explication du terme</HelpTip>);
    const b = el.querySelector('button') as HTMLButtonElement;
    expect(el.textContent).not.toContain('Explication du terme');
    await act(async () => b.click());
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect(el.textContent).toContain('Explication du terme');
    await act(async () => b.click());
    expect(el.textContent).not.toContain('Explication du terme');
  });
});

describe('Aperçu du plan : alertes en direct', () => {
  it('deux séances dures qui se suivent : alerte ; après décalage d’un jour : plus d’alerte', async () => {
    let sessions = [ses('a', '2026-12-15', { intensityZone: 'Z4', title: 'Côtes' }), ses('b', '2026-12-16', { intensityZone: 'Z5', title: 'VMA' })];
    const render = () => <PlanPreview title="P" sessions={sessions} sportLabel={() => 'Course'} onChange={(s) => { sessions = s; }} onConfirm={() => {}} onCancel={() => {}} />;
    await mount(render());
    expect(el.querySelector('[role=alert]')?.textContent).toContain('« Côtes » et « VMA » se suivent');
    await act(async () => (el.querySelector('button[aria-label="Reculer d’un jour : VMA"]') as HTMLButtonElement).click());
    expect(sessions[1].date).toBe('2026-12-17');
    await act(async () => root.render(render()));
    expect(el.querySelector('[role=alert]')).toBeNull();
  });
});
