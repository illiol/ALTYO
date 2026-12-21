import { describe, it, expect } from 'vitest';
import { acwrVerdict, tsbVerdict } from '../domain/formeVerdict';

describe('Verdicts de forme', () => {
  it('valeur absente : aucun verdict', () => {
    expect(tsbVerdict(null)).toBeNull();
    expect(acwrVerdict(null)).toBeNull();
  });
  it('fraîcheur : bornes', () => {
    expect([11, 10, -10, -11, -30, -31].map((v) => tsbVerdict(v)!.label)).toEqual(['Très frais', 'Équilibré', 'Équilibré', 'Fatigué', 'Fatigué', 'Très fatigué']);
  });
  it('montée de charge : mêmes bornes 1,3 et 1,5 que l’état de forme', () => {
    expect([0.79, 0.8, 1.3, 1.31, 1.5, 1.51].map((v) => acwrVerdict(v)!.label)).toEqual(['Sous-charge', 'Zone idéale', 'Zone idéale', 'Prudence', 'Prudence', 'Risque de surcharge']);
  });
});
