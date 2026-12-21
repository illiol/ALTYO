import { describe, it, expect } from 'vitest';
import { contours, topoSvg, topoKey } from '../lib/topo';

const pr = { style: 'origine' as const, seed: 42.3, opacity: 0.16, levels: 40, roughness: 0.55, stroke: '#00D4FF', stroke2: '#0072FF' };

describe('filigrane topographique', () => {
  it('produit des courbes fines et maîtresses, toujours les mêmes pour un même secteur', () => {
    const a = contours(42.3, 40, 0.55);
    expect(a.minor.length).toBeGreaterThan(1000);
    expect(a.major.length).toBeGreaterThan(100);
    expect(contours(42.3, 40, 0.55)).toEqual(a);
    expect(contours(7.1, 40, 0.55).minor).not.toBe(a.minor);
  });
  it("reste décoratif : aucun texte ni cote d'altitude dans le dessin", () => {
    expect(topoSvg(pr)).not.toMatch(/<text/);
  });
  it('clé de cache = secteur, thème, opacité, équidistance, érosion', () => {
    expect(topoKey('44.6,6.5', 'tech', pr)).toBe('44.6,6.5|tech|0.16|40|0.55');
  });
});

import { STYLE } from '../lib/filigrane';
import { ratio, THEMES } from './contraste.test';

describe('filigrane et contraste', () => {
  // Pire cas : un texte secondaire (slate-500) posé pile sur le trait le plus opaque du dessin, sur le fond du thème.
  it.each(Object.keys(STYLE))('%s : le texte secondaire reste AA sur chaque trait', (theme) => {
    const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const v = THEMES[theme], bg = v['slate-950'], muted = v['slate-500'];
    const svg = topoSvg({ ...STYLE[theme], seed: 42.3 });
    const strokes = [...svg.matchAll(/stroke="(#[0-9A-Fa-f]{6})"[^>]*opacity="([\d.]+)"/g)];
    expect(strokes.length).toBeGreaterThan(1);
    for (const [, c, a] of strokes) expect(ratio(muted, bg.map((b, i) => b + (hex(c)[i] - b) * +a)), `${c} à ${a}`).toBeGreaterThanOrEqual(4.5);
  });
});
