import { describe, it, expect } from 'vitest';
import { poiTypeFromText, slopeBandColor, sunPosition } from '../lib/mapLayers';

describe('Position du soleil', () => {
  it('Paris, solstice d’été, midi solaire (~11 h 52 UTC) : plein sud, hauteur ≈ 64,6°', () => {
    const p = sunPosition(new Date('2026-06-21T11:52:00Z'), 48.85, 2.35);
    expect(p.altitudeDeg).toBeGreaterThan(63.6);
    expect(p.altitudeDeg).toBeLessThan(65.6);
    expect(Math.abs(p.azimuthDeg - 180)).toBeLessThan(5);
  });
  it('le matin le soleil est à l’est, le soir à l’ouest', () => {
    expect(sunPosition(new Date('2026-06-21T05:00:00Z'), 48.85, 2.35).azimuthDeg).toBeLessThan(120);
    expect(sunPosition(new Date('2026-06-21T17:00:00Z'), 48.85, 2.35).azimuthDeg).toBeGreaterThan(240);
  });
  it('en pleine nuit d’hiver : sous l’horizon (hauteur négative)', () => {
    expect(sunPosition(new Date('2026-12-21T00:00:00Z'), 45, 6).altitudeDeg).toBeLessThan(0);
  });
});

describe('Tranches de pente', () => {
  it('couleurs par tranche, sans tenir compte du sens', () => {
    expect(slopeBandColor(5)).toBe('#00D2FF');
    expect(slopeBandColor(-15)).toBe('#FF9500');
    expect(slopeBandColor(25)).toBe('#FF6B00');
    expect(slopeBandColor(-35)).toBe('#ef4444');
    expect(slopeBandColor(15, [20, 30, 40])).toBe('#00D2FF');
  });
});

describe('Type de point d’un GPX', () => {
  it('reconnaît les mots courants, sinon null (pas de type inventé)', () => {
    expect(poiTypeFromText('Ravitaillement')).toBe('ravitaillement');
    expect(poiTypeFromText('Barrière horaire')).toBe('barriere');
    expect(poiTypeFromText('summit')).toBe('sommet');
    expect(poiTypeFromText('Col')).toBe('col');
    expect(poiTypeFromText('Flag, Blue')).toBeNull();
    expect(poiTypeFromText(null)).toBeNull();
  });
});
