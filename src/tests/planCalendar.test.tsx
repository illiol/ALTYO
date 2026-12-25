// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanCalendar } from '../components/PlanCalendar';
import type { PlannedSession } from '../types/altyo';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLElement | null = null;
beforeEach(() => { try { localStorage.clear(); } catch { /* ignoré */ } });
afterEach(() => { el?.remove(); el = null; });

const s = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'running', title: `Séance ${id}`, sessionType: 'x', phase: 'developpement',
  targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: `Détail ${id}`, status: 'planned', ...extra
});
const sessions = [
  s('a', '2026-12-15', { intensityZone: 'Z4', startTime: '12:15' }),
  s('b', '2026-12-16'), s('c', '2026-12-18', { intensityZone: 'Z3', exercises: ['Squat bulgare : 3 x 8 par jambe', 'Gainage planche : 3 x 40 s'] }), s('d', '2026-12-19'), s('e', '2026-12-21'),
  s('past', '2026-12-10', { status: 'completed' }), s('rest', '2026-12-17', { status: 'rest', targetDurationMin: 0 })
];

async function mount(onToggle = vi.fn()) {
  el = document.createElement('div');
  document.body.appendChild(el);
  await act(async () => {
    createRoot(el!).render(
      <PlanCalendar sessions={sessions} today="2026-12-15" goalDate="2027-02-09" sportLabel={() => 'Course à pied'}
        detail={(s) => (s.intensityZone === 'Z4' ? 'Allure cible : 4:00 /km' : null)} onToggle={onToggle} onNewProgram={() => {}} />
    );
  });
  return el!;
}
const click = async (node: Element | null | undefined) => { await act(async () => { (node as HTMLElement).click(); }); };
const btn = (r: HTMLElement, text: string) => [...r.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

describe('PlanCalendar', () => {
  it('la prochaine séance tient en une ligne ; la toucher ouvre son détail, « Fermer le détail » le referme', async () => {
    const r = await mount();
    const next = r.querySelector('section[aria-label="À venir"]')!;
    expect(next.querySelectorAll('li').length).toBe(4);
    expect(next.querySelector('li')!.textContent).toContain('Séance a');
    expect(next.textContent).not.toContain('rest'); // la journée de repos n'est jamais une séance
    expect(r.textContent).not.toContain('Allure cible');
    await click(next.querySelector('li button'));
    const top = r.querySelector('section[aria-label^="Séance du"]')!;
    expect(top.textContent).toContain('12:15');
    expect(top.textContent).toContain('Allure cible : 4:00 /km');
    await click(btn(r, 'Fermer le détail'));
    expect(r.querySelector('section[aria-label^="Séance du"]')).toBeNull();
  });
  it('valider demande l’avis puis appelle onToggle avec la séance et l’avis', async () => {
    const toggle = vi.fn();
    const r = await mount(toggle);
    await click(r.querySelector('section[aria-label="À venir"] li button'));
    await click(btn(r, 'Valider la séance'));
    expect(toggle).not.toHaveBeenCalled(); // l'avis est demandé d'abord
    await click(btn(r, 'Trop dure'));
    expect(toggle).toHaveBeenCalledWith('a', 'hard', {});
  });
  it('effort ressenti (1 à 10) et douleur sont transmis avec l’avis', async () => {
    const toggle = vi.fn();
    const r = await mount(toggle);
    await click(r.querySelector('section[aria-label="À venir"] li button'));
    await click(btn(r, 'Valider la séance'));
    await click(btn(r, '7'));
    await click(btn(r, 'Oui'));
    await click(btn(r, 'Adaptée'));
    expect(toggle).toHaveBeenCalledWith('a', 'ok', { rpe: 7, pain: true });
  });
  it('vue mois par défaut, choix mémorisé après passage à Semaine et Année', async () => {
    const r = await mount();
    expect(r.textContent).toContain('Décembre 2026');
    await click(btn(r, 'Semaine'));
    expect(r.textContent).toContain('Semaine 51');
    expect(localStorage.getItem('altyo.planCalView')).toBe('semaine');
    await click(btn(r, 'Année'));
    expect(r.textContent).toContain('Objectif le 9 février');
    expect(localStorage.getItem('altyo.planCalView')).toBe('annee');
  });
  it('toucher un jour montre son détail ; un jour vide le dit, sans rien inventer', async () => {
    const r = await mount();
    await click(r.querySelector('button[aria-label^="Vendredi 18 déc."]') ?? r.querySelector('button[aria-label*="18 déc."]'));
    expect(r.querySelector('section[aria-label^="Séance du"]')?.textContent).toContain('Séance c');
    const ex = [...r.querySelectorAll('section[aria-label^="Séance du"] ul[aria-label="Exercices"] li')].map((l) => l.textContent);
    expect(ex).toEqual(['Squat bulgare : 3 x 8 par jambe', 'Gainage planche : 3 x 40 s']);
    await click(r.querySelector('button[aria-label*="22 déc."]'));
    expect(r.textContent).toContain('Aucune séance prévue ce jour.');
  });
  it('année : les mois vides affichent « — » et un mois ouvre sa grille', async () => {
    const r = await mount();
    await click(btn(r, 'Année'));
    expect(r.textContent).toContain('—');
    await click(r.querySelector('button[aria-label^="Décembre 2026"]'));
    expect(r.querySelectorAll('button[aria-label*="déc."]').length).toBeGreaterThan(20);
  });
});
