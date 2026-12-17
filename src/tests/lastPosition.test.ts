// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { FRANCE_CENTER, initialView, lastPosition, rememberPosition } from '../lib/lastPosition';

describe('centre initial de la carte', () => {
  beforeEach(() => localStorage.clear());
  it('parcours d’abord, puis dernière position, puis dernière sortie, puis la France (jamais un lieu arbitraire)', () => {
    expect(initialView({})).toEqual(FRANCE_CENTER);
    expect(initialView({ activityStart: { lat: 48, lon: -3 } })).toEqual({ lat: 48, lon: -3, zoom: 12 });
    rememberPosition(43.6, 1.44, 1_000_000);
    expect(lastPosition()).toMatchObject({ lat: 43.6, lon: 1.44 });
    expect(initialView({ activityStart: { lat: 48, lon: -3 } })).toEqual({ lat: 43.6, lon: 1.44, zoom: 12 });
    expect(initialView({ guideStart: [6.5, 45], activityStart: { lat: 48, lon: -3 } })).toEqual({ lat: 45, lon: 6.5, zoom: 12 });
  });
  it('n’écrit pas plus d’une fois toutes les 10 s et ignore les valeurs invalides', () => {
    rememberPosition(10, 10, 2_000_000);
    rememberPosition(11, 11, 2_003_000);
    expect(lastPosition()).toMatchObject({ lat: 10, lon: 10 });
    rememberPosition(NaN, 5, 3_000_000);
    expect(lastPosition()).toMatchObject({ lat: 10 });
  });
});
