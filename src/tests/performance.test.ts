import { describe, it, expect } from 'vitest';
import { formatPace } from '../lib/format';
import { vmaFromSixMin, thresholdFromThirtyMin, ftpFromTwentyMin, needsRef } from '../lib/performance';

describe('Tests de terrain', () => {
  it('VMA : 1 800 m en 6 min = 18 km/h ; valeurs absurdes refusées', () => {
    expect(vmaFromSixMin('1800')).toEqual({ ok: true, value: { vmaKmh: 18 } });
    expect(vmaFromSixMin('1 650,5'.replace(' ', ''))).toMatchObject({ ok: true });
    expect(vmaFromSixMin('300').ok).toBe(false);
    expect(vmaFromSixMin('abc').ok).toBe(false);
  });
  it('seuil : 6 km en 30 min = 5:00 /km, FC facultative et contrôlée', () => {
    expect(thresholdFromThirtyMin('6000', '168')).toEqual({ ok: true, value: { paceSecKm: 300, hr: 168 } });
    expect(thresholdFromThirtyMin('6000')).toEqual({ ok: true, value: { paceSecKm: 300, hr: undefined } });
    expect(thresholdFromThirtyMin('6000', '300').ok).toBe(false);
    expect(thresholdFromThirtyMin('500').ok).toBe(false);
  });
  it('FTP : 95 % de la puissance moyenne sur 20 min', () => {
    expect(ftpFromTwentyMin('250')).toEqual({ ok: true, value: { ftpWatts: 238 } });
    expect(ftpFromTwentyMin('5').ok).toBe(false);
  });
  it('format d’allure', () => {
    expect(formatPace(300 / 60)).toBe('5:00');
    expect(formatPace(299.7 / 60)).toBe('5:00');
    expect(formatPace(245 / 60)).toBe('4:05');
  });
});

describe('Référence manquante', () => {
  it('chaque sport invite à renseigner la bonne', () => {
    expect(needsRef('trail')).toBe('vma');
    expect(needsRef('mtb')).toBe('ftp');
    expect(needsRef('swimming')).toBeNull();
  });
});
