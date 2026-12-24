// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { flushProfile, isProfileDirty, markProfileDirty } from '../sync/profileQueue';
import { profileFromRow } from '../sync/cloudSync';
import type { AthleteProfile } from '../types/altyo';

const p = { id: 'u1', maxHr: 186 } as AthleteProfile;
beforeEach(() => localStorage.clear());

it('envoi réussi : plus rien en attente ; sans changement, rien n’est envoyé', async () => {
  const send = vi.fn(async () => true);
  await flushProfile(p, send); expect(send).not.toHaveBeenCalled();
  markProfileDirty('u1'); await flushProfile(p, send);
  expect(send).toHaveBeenCalledWith(p); expect(isProfileDirty('u1')).toBe(false);
});
it('envoi raté, ou profil modifié pendant l’envoi : reste en attente', async () => {
  markProfileDirty('u1'); await flushProfile(p, async () => false); expect(isProfileDirty('u1')).toBe(true);
  await flushProfile(p, async () => { markProfileDirty('u1'); return true; }); expect(isProfileDirty('u1')).toBe(true);
});
it('ligne du serveur : une colonne vide n’efface rien, l’objectif d’heures fixé d’office est ignoré', () => {
  expect(profileFromRow({ full_name: 'Fictif', max_hr: null, vma_kmh: '15.5', weekly_hours_target: 6 })).toEqual({ fullName: 'Fictif', vmaKmh: 15.5 });
  expect(profileFromRow({ weekly_hours_target: 8 })).toEqual({ weeklyHoursTarget: 8, weeklyHoursSet: true });
});
