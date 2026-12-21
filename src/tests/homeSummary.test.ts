import { describe, it, expect } from 'vitest';
import { homePhrase, situationOf, toneOf, type HomeFacts, type HomeSituation } from '../domain/homeSummary';

const base: HomeFacts = { historyDays: 60, acwr: 1.0, tsb: 0, readiness: 'normal', weekHours: 3, targetHours: 6 };
const f = (o: Partial<HomeFacts>): HomeFacts => ({ ...base, ...o });

describe('Accueil : situation selon la charge', () => {
  it.each<[string, Partial<HomeFacts>, HomeSituation]>([
    ['peu d’historique', { historyDays: 5 }, 'peu'],
    ['aucune mesure de charge', { acwr: null, tsb: null }, 'peu'],
    ['charge très haute', { acwr: 1.6 }, 'surcharge'],
    ['récupération demandée par le ressenti', { readiness: 'recuperation' }, 'surcharge'],
    ['objectif de la semaine atteint', { weekHours: 6.5 }, 'objectif'],
    ['charge haute', { acwr: 1.4 }, 'prudence'],
    ['prudence du ressenti', { readiness: 'prudence' }, 'prudence'],
    ['frais', { tsb: 8 }, 'frais'],
    ['charge basse', { acwr: 0.6 }, 'basse'],
    ['régulier', {}, 'regulier']
  ])('%s', (_n, o, s) => expect(situationOf(f(o))).toBe(s));

  it('la surcharge prime sur l’objectif atteint', () => {
    expect(situationOf(f({ acwr: 1.7, weekHours: 9 }))).toBe('surcharge');
  });
});

describe('Accueil : phrases', () => {
  const all: HomeSituation[] = ['peu', 'surcharge', 'objectif', 'prudence', 'frais', 'basse', 'regulier'];
  const facts: Record<HomeSituation, Partial<HomeFacts>> = {
    peu: { historyDays: 3 }, surcharge: { acwr: 1.7 }, objectif: { weekHours: 7 }, prudence: { acwr: 1.4 },
    frais: { tsb: 9 }, basse: { acwr: 0.5 }, regulier: {}
  };

  it('chaque situation a une phrase non vide dans les deux versions et pour tous les styles', () => {
    for (const s of all) {
      for (const style of ['encourageant', 'exigeant', 'analytique', 'bienveillant', 'direct'] as const) {
        const c = homePhrase(f(facts[s]), 'coach', style, 3);
        expect(c.situation).toBe(s);
        expect(c.text.length).toBeGreaterThan(10);
        expect(c.text).not.toMatch(/undefined|NaN/);
      }
      expect(homePhrase(f(facts[s]), 'neutre', 'direct', 0).text).not.toMatch(/undefined|NaN/);
    }
  });

  it('version neutre : deux variantes qui tournent selon le jour, stables dans la journée', () => {
    const a = homePhrase(f({}), 'neutre', 'direct', 10).text;
    const b = homePhrase(f({}), 'neutre', 'direct', 11).text;
    expect(a).not.toBe(b);
    expect(homePhrase(f({}), 'neutre', 'direct', 10).text).toBe(a);
  });

  it('version coach : le ton suit le style', () => {
    expect(toneOf('bienveillant')).toBe('doux');
    expect(toneOf('exigeant')).toBe('direct');
    expect(homePhrase(f({ acwr: 1.7 }), 'coach', 'bienveillant', 0).text).not.toBe(homePhrase(f({ acwr: 1.7 }), 'coach', 'exigeant', 0).text);
  });

  it('ne cite que des chiffres mesurés', () => {
    const t = homePhrase(f({ acwr: 1.7 }), 'coach', 'analytique', 0).text;
    expect(t).toContain('1.7');
    expect(homePhrase(f({ acwr: null, tsb: 9, historyDays: 30 }), 'coach', 'analytique', 0).text).not.toContain('null');
    expect(homePhrase(f({ weekHours: 7, targetHours: 6 }), 'coach', 'analytique', 0).text).toContain('117 %');
  });
});

import { sessionAdvice } from '../domain/homeSummary';
describe('Conseil sur la séance du jour', () => {
  const dure = { title: 'Fractionné', intensityZone: 'Z4' as const, targetDurationMin: 60 };
  it('suit les décisions du moteur selon la situation', () => {
    expect(sessionAdvice('surcharge', dure)).toMatch(/très facile en Z1 ou par du repos/);
    expect(sessionAdvice('prudence', dure)).toMatch(/environ 20 %/);
    expect(sessionAdvice('frais', dure)).toMatch(/en entier/);
    expect(sessionAdvice('prudence', { ...dure, intensityZone: 'Z2' })).toBe('Prévu aujourd’hui : « Fractionné » (60 min, Z2).');
  });
  it('ne dit rien sans séance prévue', () => {
    expect(sessionAdvice('frais', null)).toBeNull();
  });
});
