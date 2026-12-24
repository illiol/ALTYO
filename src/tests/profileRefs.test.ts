import { expect, it } from 'vitest';
import { estimatedMaxHr, parseRef, refPatch, refText } from '../lib/profileRefs';

it('valeurs vraisemblables, virgule décimale, champ vide', () => {
  expect(parseRef('maxHr', '186')).toEqual({ value: 186 });
  expect(parseRef('vmaKmh', '16,5')).toEqual({ value: 16.5 });
  expect(parseRef('ftpWatts', ' ')).toEqual({});
  expect(refText(16.5)).toBe('16,5');
});
it.each([['maxHr', '18'], ['vmaKmh', '165'], ['restingHr', '4'], ['ftpWatts', '9000'], ['birthYear', '1850'], ['weeklyHoursTarget', '-3'], ['maxHr', 'abc']] as const)('refuse %s = %s', (f, v) => {
  const r = parseRef(f, v);
  expect(r.value).toBeUndefined();
  expect(r.error).toMatch(/entre/);
});
it('objectif d’heures : compte seulement s’il est choisi', () => {
  expect(refPatch('weeklyHoursTarget', 8)).toEqual({ weeklyHoursTarget: 8, weeklyHoursSet: true });
  expect(refPatch('weeklyHoursTarget', undefined)).toEqual({ weeklyHoursTarget: 0, weeklyHoursSet: false });
});
it('FC max indicative', () => {
  expect(estimatedMaxHr(1986, 2026)).toBe(180);
  expect(estimatedMaxHr(undefined)).toBeUndefined();
});
