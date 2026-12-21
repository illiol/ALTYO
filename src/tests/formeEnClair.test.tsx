// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FormeEnClair } from '../components/FormeEnClair';
import type { LoadSummary } from '../domain/loadEngine';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const M = (o: Partial<LoadSummary>): LoadSummary => ({ loadBasis: 'trimp', loadUsed: 5, loadTotal: 5, ctl: 48, atl: 62, tsb: -14, acwr: 1.28, weekLoad: 400, monotony: 1, strain: 400, historyDays: 60, ...o } as LoadSummary);
let root: Root, el: HTMLElement;
const mount = async (m: LoadSummary) => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); await act(async () => root.render(<FormeEnClair metrics={m} />)); };
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

describe('Ma forme en clair', () => {
  it('verdict en mots, chiffres nommés en français, valeurs signées', async () => {
    await mount(M({}));
    expect(el.textContent).toContain('Fatigué');
    expect(el.textContent).toContain('Évitez d’enchaîner deux séances dures');
    expect(el.textContent).toContain('Forme de fond');
    expect(el.textContent).toContain('-14');
    expect(el.textContent).toContain('Zone idéale');
  });
  it('le « ? » ouvre et ferme l’explication du terme', async () => {
    await mount(M({}));
    const b = el.querySelector('button[aria-label="Expliquer : Fraîcheur (TSB)"]') as HTMLButtonElement;
    expect(el.textContent).not.toContain('Forme moins fatigue');
    await act(async () => b.click());
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect(el.textContent).toContain('Forme moins fatigue (CTL − ATL)');
    await act(async () => b.click());
    expect(el.textContent).not.toContain('Forme moins fatigue');
  });
  it('données absentes : « — » et « Indisponible », jamais de verdict inventé', async () => {
    await mount(M({ ctl: null, atl: null, tsb: null, acwr: null, historyDays: 0 }));
    expect(el.textContent).toContain('Indisponible : aucune séance récente');
    expect(el.textContent).toContain('Indisponible (28 jours avec FC requis)');
    expect(el.textContent).not.toMatch(/Équilibré|Fatigué|Très frais|Zone idéale/);
  });
  it('historique court (< 28 jours) : pas de verdict alarmiste, les chiffres restent visibles', async () => {
    await mount(M({ historyDays: 10, tsb: -50 }));
    expect(el.textContent).toContain('Trop tôt pour juger');
    expect(el.textContent).toContain('10 jour(s) d’historique');
    expect(el.textContent).not.toMatch(/Très fatigué|privilégiez/);
    expect(el.textContent).toContain('-50');
  });
});
