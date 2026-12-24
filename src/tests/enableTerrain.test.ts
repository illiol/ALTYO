// La Maquette 3D restait vide (24/12/2026) : relief activé pendant une animation = boucle d'affichage de MapLibre arrêtée sans message.
import { describe, expect, it, vi } from 'vitest';

vi.mock('maplibre-gl', () => ({ default: {} }));
import { enableTerrain } from '../lib/mapProtocol';

const fake = () => {
  let easing = false, terrain: any = null, end: (() => void) | null = null;
  return {
    start: () => { easing = true; }, finish: () => { easing = false; const f = end; end = null; f?.(); },
    isEasing: () => easing, getTerrain: () => terrain, getSource: (id: string) => (id === 'dem' ? {} : undefined),
    setTerrain: vi.fn((t: any) => { if (easing && !terrain) throw new Error('boucle d’affichage arrêtée'); terrain = t; }),
    once: (_: string, f: () => void) => { end = f; }
  };
};
const spec = { source: 'dem', exaggeration: 1.5 };

describe('relief 3D', () => {
  it('attend la fin de l’animation de caméra', () => {
    const m = fake(); m.start();
    enableTerrain(m as any, () => spec);
    expect(m.setTerrain).not.toHaveBeenCalled();
    m.finish();
    expect(m.getTerrain()).toEqual(spec);
  });
  it('tout de suite sans animation ; rien si le relief a été coupé entre-temps ou si la source manque', () => {
    const a = fake(); enableTerrain(a as any, () => spec); expect(a.getTerrain()).toEqual(spec);
    const b = fake(); let on = true; b.start(); enableTerrain(b as any, () => (on ? spec : null)); on = false; b.finish(); expect(b.getTerrain()).toBeNull();
    const c = fake(); enableTerrain(c as any, () => ({ source: 'absente' })); expect(c.setTerrain).not.toHaveBeenCalled();
  });
});
