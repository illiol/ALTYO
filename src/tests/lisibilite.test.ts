import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Critère du lot 1 : aucun texte sous 12 px (lisibilité en extérieur). Le test lit le code source :
// classes Tailwind text-[Npx] / text-[Nrem] et font-size des feuilles de style.
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (f === 'tests') return [];
    return statSync(p).isDirectory() ? files(p) : /\.(tsx|ts|css)$/.test(f) ? [p] : [];
  });

describe('Lisibilité', () => {
  it('aucune taille de texte sous 12 px dans le code', () => {
    const bad: string[] = [];
    for (const f of files('src')) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(/text-\[(\d+(?:\.\d+)?)(px|rem)\]|font-size:\s*(\d+(?:\.\d+)?)(px|rem)/g)) {
          const v = Number(m[1] ?? m[3]) * ((m[2] ?? m[4]) === 'rem' ? 16 : 1);
          if (v < 12) bad.push(`${f}:${i + 1} ${m[0]}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });
  it('texte courant (paragraphes) à 14 px au moins ; 12 px réservé aux libellés en majuscules', () => {
    const bad: string[] = [];
    for (const f of files('src').filter((x) => x.endsWith('.tsx'))) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(/<p className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
          const cls = m[1] ?? m[2];
          if (/\btext-xs\b/.test(cls) && !/\buppercase\b/.test(cls)) bad.push(`${f}:${i + 1}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });
});
