import { describe, it, expect } from 'vitest';
import { parseBody, estimatedMaxHr } from '../lib/bodyProfile';

const ok = { birthYear: '1985', weightKg: '72,5', heightCm: '178', gender: 'homme' };

describe('Données corporelles', () => {
  it('valeurs valides et virgule décimale', () => {
    const r = parseBody(ok, 2026);
    expect(r).toEqual({ ok: true, value: { birthYear: 1985, weightKg: 72.5, heightCm: 178, gender: 'homme' } });
  });
  it('tout est facultatif', () => {
    expect(parseBody({ birthYear: '', weightKg: '', heightCm: '', gender: '' }, 2026)).toEqual({ ok: true, value: { birthYear: undefined, weightKg: undefined, heightCm: undefined, gender: undefined } });
  });
  it.each([
    [{ ...ok, birthYear: '1850' }, /naissance/], [{ ...ok, birthYear: '2025' }, /naissance/], [{ ...ok, weightKg: '5' }, /Poids/],
    [{ ...ok, heightCm: '20' }, /Taille/], [{ ...ok, weightKg: 'abc' }, /Poids/]
  ])('refuse les valeurs absurdes %#', (i, re) => {
    const r = parseBody(i, 2026);
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.error).toMatch(re);
  });
  it('FC max indicative', () => {
    expect(estimatedMaxHr(1986, 2026)).toBe(180);
    expect(estimatedMaxHr(undefined)).toBeUndefined();
  });
});
