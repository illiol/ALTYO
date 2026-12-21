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
import { ratio } from './contraste.test';

describe('filigrane et contraste', () => {
  // Pire cas : un texte secondaire posé pile sur une courbe maîtresse (trait le plus opaque du dessin).
  it.each(Object.entries(STYLE))('%s : le texte secondaire reste AA sur les courbes', (_, st) => {
    const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const bg = [11, 15, 20], muted = [124, 143, 164]; // tech : slate-950 et slate-500
    const mix = (c: number[], a: number) => bg.map((b, i) => b + (c[i] - b) * a);
    for (const [c, a] of [[st.stroke, Math.min(0.95, st.opacity * 1.6)], [st.stroke2, st.opacity * 0.9]] as const)
      expect(ratio(muted, mix(hex(c), a))).toBeGreaterThanOrEqual(4.5);
  });
});
