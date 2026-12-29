import { describe, expect, it } from 'vitest';
import { bringText, carbsPerHour, fuelFor } from '../domain/nutrition';

const s = (targetDurationMin: number, intensityZone: 'Z2' | 'Z4' = 'Z2', sport: 'trail' | 'strength' = 'trail') => ({ sport, targetDurationMin, intensityZone });
describe('manger et boire', () => {
  it('rien à manger pendant une séance courte, et rien à emporter', () => {
    expect(carbsPerHour(s(60))).toBeNull(); expect(bringText(fuelFor(s(60)))).toBeNull();
    expect(fuelFor(s(60)).during.join()).toContain('Pas besoin de manger');
  });
  it('les quantités suivent la durée', () => {
    expect(bringText(fuelFor(s(120)))).toBe('1 à 1,5 L d’eau · 60 à 120 g de glucides (3 à 5 portions)');
    expect(bringText(fuelFor(s(180)))).toBe('1 à 2,5 L d’eau · 180 à 270 g de glucides (8 à 11 portions)');
  });
  it('au-delà de 60 g par heure, prévient qu’il faut s’y entraîner', () => {
    expect(fuelFor(s(180)).during.join()).toContain('ton estomac y est entraîné'); expect(fuelFor(s(120)).during.join()).not.toContain('ton estomac y est entraîné');
  });
  it('séance courte mais intense : repas avant et récupération après ; renforcement : protéines, rien à emporter', () => {
    expect(fuelFor(s(55, 'Z4')).before[0]).toContain('2 à 4 h avant'); expect(fuelFor(s(55, 'Z4')).after[0]).toContain('protéines');
    expect(fuelFor(s(100, 'Z4', 'strength')).bring).toBeNull(); expect(fuelFor(s(40, 'Z4', 'strength')).after[0]).toContain('20 g de protéines');
  });
  it('jamais de calories ni de poids', () => {
    for (const d of [30, 75, 120, 300]) expect(JSON.stringify(fuelFor(s(d)))).not.toMatch(/calori|kcal|poids|maigrir/i);
  });
});
