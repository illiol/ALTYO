// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MEMORY_MAX_CHARS, MEMORY_MAX_ITEMS, addMemory, memoryForAi, removeMemory, updateMemory, type CoachMemoryItem } from '../lib/coachMemory';
import { CoachMemoryPanel } from '../components/CoachMemoryPanel';

const NOW = new Date('2026-06-01T10:00:00Z');

describe('Mémoire du coach', () => {
  it('ajout : texte nettoyé, actif par défaut, daté', () => {
    const r = addMemory([], 'blessure', '  genou   droit sensible  ', NOW);
    expect(r.error).toBeUndefined();
    expect(r.items[0]).toMatchObject({ kind: 'blessure', text: 'genou droit sensible', active: true, createdAt: '2026-06-01', updatedAt: '2026-06-01' });
  });

  it('refus : texte vide, trop long, mémoire pleine (la liste reste intacte)', () => {
    expect(addMemory([], 'consigne', '   ').error).toMatch(/vide/);
    expect(addMemory([], 'consigne', 'x'.repeat(MEMORY_MAX_CHARS + 1)).error).toMatch(/trop long/);
    let items: CoachMemoryItem[] = [];
    for (let i = 0; i < MEMORY_MAX_ITEMS; i++) items = addMemory(items, 'preference', `p${i}`, new Date(NOW.getTime() + i)).items;
    const full = addMemory(items, 'preference', 'de trop');
    expect(full.error).toMatch(/pleine/);
    expect(full.items).toBe(items);
  });

  it('modifier, désactiver, supprimer', () => {
    const a = addMemory([], 'preference', 'matin', NOW).items;
    const later = new Date('2026-06-05T10:00:00Z');
    const edited = updateMemory(a, a[0].id, { text: 'soir', kind: 'contrainte' }, later).items;
    expect(edited[0]).toMatchObject({ text: 'soir', kind: 'contrainte', createdAt: '2026-06-01', updatedAt: '2026-06-05' });
    expect(updateMemory(a, a[0].id, { text: '' }).error).toMatch(/vide/);
    expect(updateMemory(a, a[0].id, { active: false }).items[0].active).toBe(false);
    expect(removeMemory(a, a[0].id)).toEqual([]);
  });

  it('envoi à l’IA : seulement les éléments actifs, texte et type sans identifiant ni date', () => {
    let items = addMemory([], 'blessure', 'mollet gauche', NOW).items;
    items = addMemory(items, 'preference', 'pas de séance le jeudi', new Date(NOW.getTime() + 1)).items;
    items = updateMemory(items, items[0].id, { active: false }).items;
    expect(memoryForAi(items)).toEqual([{ kind: 'Préférence', text: 'pas de séance le jeudi' }]);
    expect(memoryForAi(undefined)).toEqual([]);
    expect(JSON.stringify(memoryForAi(items))).not.toMatch(/mem_|2026/);
  });

  it('panneau : prévient de ce qui part chez l’IA, et ne promet rien quand tout est désactivé', () => {
    const html0 = renderToStaticMarkup(<CoachMemoryPanel items={[]} onChange={() => {}} />);
    expect(html0).toContain('Aucun élément actif');
    let items = addMemory([], 'blessure', 'mollet gauche', NOW).items;
    expect(renderToStaticMarkup(<CoachMemoryPanel items={items} onChange={() => {}} />)).toContain('1 élément actif : envoi au Coach Gemini');
    items = updateMemory(items, items[0].id, { active: false }).items;
    const html1 = renderToStaticMarkup(<CoachMemoryPanel items={items} onChange={() => {}} />);
    expect(html1).toContain('Aucun élément actif');
    expect(html1).toContain('mollet gauche'); // reste consultable
  });
});
