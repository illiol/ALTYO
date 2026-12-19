import { describe, it, expect } from 'vitest';
import { ecoDecision, fpsFromStamps, type EcoInputs } from '../lib/ecoMode';

const base: EcoInputs = { pref: 'auto', fps: null, battery: null, memoryGb: null };
const stamps = (gapMs: number, n: number, start = 0) => Array.from({ length: n }, (_, i) => start + i * gapMs);

describe('mode économe et dégradation 3D', () => {
  it('images par seconde : mesurées pendant les mouvements, le repos ne compte pas, trop peu de mesures = inconnu', () => {
    expect(fpsFromStamps(stamps(16.7, 40))).toBe(60);
    expect(fpsFromStamps(stamps(100, 30))).toBe(10);
    expect(fpsFromStamps(stamps(16, 10))).toBeNull();
    const withIdle = [...stamps(50, 25), 10_000, ...stamps(50, 25, 10_050)]; // 20 i/s, avec une longue pause au milieu
    expect(fpsFromStamps(withIdle)).toBe(20);
  });
  it('auto : batterie faible, mémoire limitée ou carte lente coupent le 3D ; rien d’anormal : on le garde', () => {
    expect(ecoDecision(base)).toBeNull();
    expect(ecoDecision({ ...base, battery: { level: 0.15, charging: false } })).toMatch(/Batterie faible \(15 %\)/);
    expect(ecoDecision({ ...base, battery: { level: 0.15, charging: true } })).toBeNull();
    expect(ecoDecision({ ...base, battery: { level: 0.5, charging: false } })).toBeNull();
    expect(ecoDecision({ ...base, memoryGb: 2 })).toMatch(/mémoire/);
    expect(ecoDecision({ ...base, memoryGb: 8 })).toBeNull();
    expect(ecoDecision({ ...base, fps: 9 })).toMatch(/9 images/);
    expect(ecoDecision({ ...base, fps: 40 })).toBeNull();
  });
  it('choix de l’utilisateur : « économe » force le plat, « toujours 3D » ne le coupe jamais, le répit n’annule que l’auto', () => {
    expect(ecoDecision({ ...base, pref: 'on' })).toMatch(/économe/);
    expect(ecoDecision({ ...base, pref: 'on', grace: true })).toMatch(/économe/);
    expect(ecoDecision({ ...base, pref: 'off', fps: 3, battery: { level: 0.01, charging: false } })).toBeNull();
    expect(ecoDecision({ ...base, fps: 3, grace: true })).toBeNull();
  });
});
