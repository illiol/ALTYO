import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { generateMultiWeekProgram } from '../domain/coachingEngine';
import { mapFitSport } from '../lib/fitParser';
import { SPORTS_CATALOG, getSportById } from '../data/sportsCatalog';
import { paceMinPerKm } from '../lib/performance';

const plan = (sport: 'ski_nordic' | 'ski_touring', daysPerWeek = 4) =>
  generateMultiWeekProgram({
    userId: 'u', title: 'Prépa', sport, experienceYears: 2, goalDate: '2027-03-14',
    daysPerWeek, weeklyHours: 6, preferences: '', constraints: '', strength: true
  }).sessions;

// Du lundi 4 janvier au dimanche 14 mars : 10 semaines entières, quel que soit le jour où les tests tournent
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-04T10:00:00')); });
afterEach(() => { vi.useRealTimers(); });

describe('Ski de fond et ski de randonnée', () => {
  it('le ski de fond est un sport du catalogue, sans allure de référence inventée', () => {
    expect(getSportById('ski_nordic').label).toBe('Ski de fond');
    expect(SPORTS_CATALOG.ski_nordic.sessionTypes.length).toBeGreaterThanOrEqual(4);
    expect(paceMinPerKm('ski_nordic')).toBeUndefined(); // le plan se règle en heures, pas en km
  });
  it('FIT : tout le ski de fond (classique, skating) devient ski_nordic ; le ski de rando et le ski de piste restent distincts', () => {
    expect(mapFitSport('cross_country_skiing', undefined, 'trail')).toBe('ski_nordic');
    expect(mapFitSport('cross_country_skiing', 'skate_skiing', 'trail')).toBe('ski_nordic');
    expect(mapFitSport('alpine_skiing', 'backcountry', 'trail')).toBe('ski_touring');
    expect(mapFitSport('alpine_skiing', undefined, 'trail')).toBe('trail');
  });
  it.each([['ski_nordic', 'Sortie longue en ski de fond'], ['ski_touring', 'Sortie longue en montagne']] as const)('plan %s : séances du sport, sortie longue chaque semaine de développement, renforcement', (sport, longTitle) => {
    const s = plan(sport);
    const own = s.filter((x) => x.sport === sport);
    const titles = new Set(SPORTS_CATALOG[sport].sessionTypes.map((t) => t.title));
    expect(own.length).toBeGreaterThan(20);
    expect(own.every((x) => [...titles].some((t) => x.title.startsWith(t)))).toBe(true);
    // 10 semaines de plan : 1 d'affûtage et 2 allégées (semaines 4 et 8), donc 7 semaines de développement, une sortie longue chacune
    expect(own.filter((x) => x.title.startsWith(longTitle) && x.phase === 'developpement').length).toBe(7);
    expect(s.some((x) => x.sport === 'strength' && x.exercises?.length)).toBe(true);
  });
  it('séance de force du ski de fond : exercices affichés dans le plan', () => {
    const s = plan('ski_nordic', 5).find((x) => x.title === 'Poussée de bâtons et haut du corps');
    expect(s?.exercises).toContain('Tirage vertical 3x10');
  });
});
