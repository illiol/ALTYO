import { expect, it } from 'vitest';
import { pluriel } from '../lib/pluriel';

it('accorde avec le dernier nombre, zéro et un au singulier', () => {
  expect(pluriel('3 séance(s) ajoutée(s), 1 doublon(s) ignoré(s)')).toBe('3 séances ajoutées, 1 doublon ignoré');
  expect(pluriel('0 objet(s)')).toBe('0 objet');
  expect(pluriel('2 créneau(x)')).toBe('2 créneaux');
});
const files = import.meta.glob(['../**/*.{ts,tsx}', '!../tests/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
it('plus aucun « (s) » affiché tel quel', () => {
  const bad: string[] = [];
  for (const [f, src] of Object.entries(files)) {
    if (/\.test\.|lib\/pluriel/.test(f)) continue;
    const lines = src.split('\n');
    // « 3 séance(s) » : marque précédée d'une valeur, hors d'un appel à pluriel() ouvert dans les 4 lignes du dessus
    lines.forEach((l, i) => {
      if (/[}\d] ?[a-zéèà’ ]*[a-zéè]\((s|x)\)/i.test(l) && !lines.slice(Math.max(0, i - 4), i + 1).some((x) => x.includes('pluriel('))) bad.push(`${f}:${i + 1}`);
    });
  }
  expect(bad).toEqual([]);
});
