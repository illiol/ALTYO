import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, formatNumber, formatPace } from '../lib/format';

const lisible = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('écritures communes', () => {
  it('durée : jamais « 60 min » ni « 1 h 60 »', () => {
    expect([0, 45, 2700, 3599, 3600, 7190, 9360, 2.3 * 3600].map((s) => lisible(formatDuration(s))))
      .toEqual(['0 min', '45 s', '45 min', '59 min', '1 h', '1 h 59', '2 h 36', '2 h 18']);
    for (let s = 0; s < 4 * 3600; s++) expect(formatDuration(s)).not.toMatch(/\b60\b/);
  });
  it('chronomètre : à la seconde, heures seulement si besoin', () => {
    expect([45, 2700, 3599.9, 7190].map(formatClock)).toEqual(['0:45', '45:00', '59:59', '1:59:50']);
  });
  it('allure : jamais « 5:60 », « — » si inconnue', () => {
    expect([5.42, 5.9999, 6.5, 0, NaN, Infinity, null, undefined].map(formatPace)).toEqual(['5:25', '6:00', '6:30', '—', '—', '—', '—', '—']);
  });
  it('nombre : virgule, milliers séparés, décimales fixes sur demande', () => {
    expect([formatNumber(1240), formatNumber(7.5), formatNumber(7, 1, 1), formatNumber(14.256)].map(lisible)).toEqual(['1 240', '7,5', '7,0', '14,26']);
  });
});
