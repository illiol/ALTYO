import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import colors from 'tailwindcss/colors';

// Script de validation des thèmes (lots 1 et 2) : dans CHAQUE thème de src/themes.css, chaque couleur de texte
// réellement utilisée dans le code doit atteindre le contraste AA (4,5:1) sur les trois fonds (fond de l'appli
// slate-950, cartes slate-900, surfaces slate-800), et l'accent 3:1 sur le fond. Un thème qui échoue est refusé.
const css = readFileSync('src/themes.css', 'utf8');
export const THEMES: Record<string, Record<string, number[]>> = {};
for (const b of css.matchAll(/data-theme="([a-z]+)"\] \{([^}]*)\}/g)) {
  const vars: Record<string, number[]> = {};
  for (const m of b[2].matchAll(/--([a-z]+-\d+|altyo-(?:accent|ok)):\s*(\d+) (\d+) (\d+)/g)) vars[m[1]] = [+m[2], +m[3], +m[4]];
  if (Object.keys(vars).length) THEMES[b[1]] = vars;
}
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbIn = (vars: Record<string, number[]>, name: string) => vars[name] ?? (name === 'white' ? [255, 255, 255] : hex((colors as any)[name.split('-')[0]][name.split('-')[1]]));
const lum = (c: number[]) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === 'tests' ? [] : statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });
// Textes clairs (les textes foncés slate-900/950 sont posés sur des boutons clairs, testés à part si besoin)
const used = new Set<string>();
for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(/\btext-(white|(?:slate|sky|emerald|amber|rose|pink|red|orange|green|cyan|blue|violet|teal|lime)-(\d{2,3}))\b/g)) {
  if (m[1] === 'white' || (m[1].startsWith('slate') ? Number(m[2]) <= 500 : Number(m[2]) <= 600)) used.add(m[1]);
}

// Sur fond clair, index.css remplace le blanc par la couleur du texte du thème et le rose clair par un rose foncé.
const LIGHT_REMAP: Record<string, string> = { white: 'slate-50', 'rose-200': '#BE123C', 'rose-300': '#BE123C', 'rose-400': '#BE123C', 'pink-400': '#BE123C' };
describe.each(Object.keys(THEMES))('Contraste du thème %s', (theme) => {
  const v = THEMES[theme], light = lum(v['slate-950']) > 0.5;
  const rgbT = (c: string) => { const r = light ? LIGHT_REMAP[c] : undefined; return r ? (r.startsWith('#') ? hex(r) : v[r]) : rgbIn(v, c); };
  it.each([...used].sort())('%s lisible sur le fond, les cartes et les surfaces (≥ 4,5:1)', (c) => {
    for (const bg of ['slate-950', 'slate-900', 'slate-800']) expect(ratio(rgbT(c), rgbIn(v, bg)), `${c} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('tendance positive lisible sur sa pilule (≥ 4,5:1)', () => {
    const ok = v['altyo-ok'], pill = v['slate-950'].map((x, i) => x * 0.85 + ok[i] * 0.15);
    expect(ratio(ok, pill)).toBeGreaterThanOrEqual(4.5);
  });
  it('accent visible sur le fond (≥ 3:1)', () => expect(ratio(v['altyo-accent'], v['slate-950'])).toBeGreaterThanOrEqual(3));
});
