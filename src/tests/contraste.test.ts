import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import colors from 'tailwindcss/colors';

// Critère du lot 1 : contraste WCAG AA (4,5:1 pour le texte) dans le thème par défaut « tech ».
// Chaque couleur de texte claire réellement utilisée dans le code est testée sur les trois fonds sombres
// (fond de l'appli slate-950, cartes slate-900, surfaces slate-800).
const css = readFileSync('src/themes.css', 'utf8');
const vars: Record<string, number[]> = {};
for (const m of css.slice(0, css.indexOf('}')).matchAll(/--([a-z]+-\d+):\s*(\d+) (\d+) (\d+)/g)) vars[m[1]] = [+m[2], +m[3], +m[4]];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb = (name: string) => vars[name] ?? (name === 'white' ? [255, 255, 255] : hex((colors as any)[name.split('-')[0]][name.split('-')[1]]));
const lum = (c: number[]) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === 'tests' ? [] : statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });
// Textes clairs (les textes foncés slate-900/950 sont posés sur des boutons clairs, testés à part si besoin)
const used = new Set<string>();
for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(/\btext-(white|(?:slate|sky|emerald|amber|rose|pink|red|orange|green|cyan|blue|violet|teal|lime)-(\d{2,3}))\b/g)) {
  if (m[1] === 'white' || (m[1].startsWith('slate') ? Number(m[2]) <= 500 : Number(m[2]) <= 600)) used.add(m[1]);
}

describe('Contraste du thème par défaut', () => {
  it.each([...used].sort())('%s lisible sur les fonds sombres (≥ 4,5:1)', (c) => {
    for (const bg of ['slate-950', 'slate-900', 'slate-800']) expect(ratio(rgb(c), rgb(bg)), `${c} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
});
