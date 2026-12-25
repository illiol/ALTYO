import { describe, it, expect } from 'vitest';
import { formatPace } from '../lib/format';
import { vmaFromSixMin, thresholdFromThirtyMin, ftpFromTwentyMin, zoneTarget, needsRef } from '../lib/performance';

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

describe('Repères par zone', () => {
  it('course : allures calculées depuis la VMA, ordre cohérent', () => {
    const z2 = zoneTarget('running', 'Z2', { vmaKmh: 15 })!;
    expect(z2).toContain('5:33 à 6:40 /km');
    expect(z2).toContain('60 à 72 % de ta VMA de 15 km/h');
    expect(zoneTarget('running', 'Z5', { vmaKmh: 15 })).toContain('3:49 à 4:13 /km');
  });
  it('seuil mesuré : sert pour la zone 4', () => {
    expect(zoneTarget('running', 'Z4', { vmaKmh: 15, thresholdPaceSecKm: 300 })).toContain('4:54 à 5:12 /km');
  });
  it('trail : précision sur le plat', () => {
    expect(zoneTarget('trail', 'Z2', { vmaKmh: 15 })).toContain('sur le plat');
  });
  it('vélo : watts depuis la FTP', () => {
    expect(zoneTarget('road_cycling', 'Z4', { ftpWatts: 250 })).toContain('228 à 263 W');
  });
  it('référence absente ou sport sans repère : null', () => {
    expect(zoneTarget('running', 'Z2', {})).toBeNull();
    expect(zoneTarget('road_cycling', 'Z2', { vmaKmh: 15 })).toBeNull();
    expect(zoneTarget('swimming', 'Z2', { vmaKmh: 15, ftpWatts: 200 })).toBeNull();
    expect(needsRef('trail')).toBe('vma');
    expect(needsRef('mtb')).toBe('ftp');
    expect(needsRef('swimming')).toBeNull();
  });
});
