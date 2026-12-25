// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { profileFromBackup, settingsOf, settingsPatch } from '../lib/accountSettings';
import type { AthleteProfile } from '../types/altyo';

const profile = { id: 'u', email: 'a@test.fr', fullName: 'A', birthYear: 1985, weeklyHoursTarget: 6, weeklyHoursSet: true, bodyAsked: true, theme: 'sentier', maxHr: 186 } as AthleteProfile;

describe('Réglages retrouvés après une réinstallation', () => {
  beforeEach(() => localStorage.clear());
  it('aller-retour : année de naissance, heures (même 6 h), questions déjà posées, thème', () => {
    expect(settingsPatch(settingsOf(profile))).toEqual({ birthYear: 1985, weeklyHoursTarget: 6, weeklyHoursSet: true, bodyAsked: true, theme: 'sentier' });
  });
  it('une valeur jamais choisie n’est pas envoyée ; une valeur illisible est ignorée', () => {
    expect(settingsOf({ ...profile, weeklyHoursSet: false, birthYear: undefined, theme: undefined }).map((x) => x.id)).toEqual(['bodyAsked']);
    expect(settingsPatch([{ id: 'birthYear', value: 'abc' }, { id: 'theme', value: 'toString' }, { id: 'inconnu', value: 1 }, { id: 'bodyAsked' }])).toEqual({});
  });
  it('« Plein soleil » n’est pas retenu comme thème du compte', () => {
    localStorage.setItem('altyo.theme', 'soleil');
    expect(settingsOf({ ...profile, theme: undefined }).some((x) => x.id === 'theme')).toBe(false);
  });
  it('sauvegarde : les réglages reviennent, l’identité du compte ouvert reste', () => {
    expect(profileFromBackup(profile)).toMatchObject({ birthYear: 1985, maxHr: 186, theme: 'sentier' });
    expect(profileFromBackup(profile)).not.toHaveProperty('id');
    expect(profileFromBackup(profile)).not.toHaveProperty('email');
    expect(profileFromBackup(undefined)).toEqual({});
  });
});
