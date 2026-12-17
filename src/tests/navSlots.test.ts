// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_SLOTS, cycleSlot, loadSlots, saveSlots, slotValue, type SlotCtx } from '../lib/navSlots';
import type { NavFix } from '../lib/useGuideNavigation';

const fix = { alongM: 2750, remainingM: 3250, progress: 0.46, offRouteM: 2, nearLat: 0, nearLon: 0, lat: 0, lon: 0, accuracy: 8, heading: null, off: false } as NavFix;
const profile = [{ km: 0, ele: 1000 }, { km: 2, ele: 1000 }, { km: 3.5, ele: 1180 }, { km: 6, ele: 1000 }];
const ctx: SlotCtx = { fix, profile, remGainM: 120, eta: undefined, speedKmh: null, now: new Date(2026, 11, 17, 14, 5) };

describe('bandeau de données', () => {
  beforeEach(() => localStorage.clear());
  it('cycle : saute les mesures déjà affichées, revient au début', () => {
    expect(cycleSlot(DEFAULT_SLOTS, 0)).toEqual(['vitesse', 'dplus', 'eta']); // reste → (dplus, eta pris) → vitesse
    expect(cycleSlot(['heure', 'dplus', 'eta'], 0)).toEqual(['reste', 'dplus', 'eta']);
  });
  it('réglage mémorisé, valeur invalide ignorée', () => {
    saveSlots(['alt', 'pente', 'heure']);
    expect(loadSlots()).toEqual(['alt', 'pente', 'heure']);
    localStorage.setItem('altyo.nav.slots', JSON.stringify(['alt', 'alt', 'heure']));
    expect(loadSlots()).toEqual(DEFAULT_SLOTS);
  });
  it('valeurs : calculées ou « — », jamais inventées', () => {
    expect(slotValue('reste', ctx)).toEqual({ value: '3,3', unit: 'km' });
    expect(slotValue('dplus', ctx).value).toBe('120');
    expect(slotValue('alt', ctx).value).toBe('1090');
    expect(slotValue('pente', ctx).value).toBe('12,0');
    expect(slotValue('vitesse', ctx).value).toBe('—');
    expect(slotValue('eta', ctx).value).toBe('—');
    expect(slotValue('alt', { ...ctx, profile: null }).value).toBe('—');
    expect(slotValue('heure', ctx).value).toMatch(/14.05/);
  });
});
