import { describe, it, expect } from 'vitest';
import { homePhrase, situationOf, toneOf, type HomeFacts, type HomeSituation } from '../domain/homeSummary';

const base: HomeFacts = { historyDays: 60, acwr: 1.0, tsb: 0, readiness: 'normal', weekHours: 3, recentHours: 5, targetHours: 6 };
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
    ['aucune séance en 7 jours, charge non mesurable', { acwr: null, weekHours: 0, recentHours: 0 }, 'basse'],
    ['lundi matin : semaine à zéro, mais des sorties les jours d’avant', { weekHours: 0 }, 'regulier'],
    ['régulier', {}, 'regulier']
  ])('%s', (_n, o, s) => expect(situationOf(f(o))).toBe(s));

  it('la surcharge prime sur l’objectif atteint', () => {
    expect(situationOf(f({ acwr: 1.7, weekHours: 9 }))).toBe('surcharge');
  });
});

describe('Accueil : phrases', () => {
  const all: HomeSituation[] = ['peu', 'surcharge', 'objectif', 'prudence', 'frais', 'basse', 'regulier'];
  const facts: Partial<Record<HomeSituation, Partial<HomeFacts>>> = {
    peu: { historyDays: 3 }, surcharge: { acwr: 1.7 }, objectif: { weekHours: 7 }, prudence: { acwr: 1.4 },
    frais: { tsb: 9 }, basse: { acwr: 0.5 }, regulier: {}
  };

  it('chaque situation a une phrase non vide dans les deux versions et pour tous les styles', () => {
    for (const s of all) {
      for (const style of ['encourageant', 'exigeant', 'analytique', 'bienveillant', 'direct'] as const) {
        const c = homePhrase(f(facts[s]!), 'coach', style, 3);
        expect(c.situation).toBe(s);
        expect(c.text.length).toBeGreaterThan(10);
        expect(c.text).not.toMatch(/undefined|NaN/);
      }
      expect(homePhrase(f(facts[s]!), 'neutre', 'direct', 0).text).not.toMatch(/undefined|NaN/);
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
    expect(t).toContain('1,7');
    expect(homePhrase(f({ acwr: null, weekHours: 0, recentHours: 0 }), 'coach', 'analytique', 0).text).toBe('Aucune séance enregistrée ces 7 derniers jours.');
    expect(homePhrase(f({ acwr: null, tsb: 9, historyDays: 30 }), 'coach', 'analytique', 0).text).not.toContain('null');
    expect(homePhrase(f({ weekHours: 7, targetHours: 6 }), 'coach', 'analytique', 0).text).toContain('117 %');
  });
});

import { sessionAdvice } from '../domain/homeSummary';
describe('Conseil sur la séance du jour', () => {
  const dure = { title: 'Fractionné', intensityZone: 'Z4' as const, targetDurationMin: 60 };
  it('suit les décisions du moteur selon la situation', () => {
    expect(sessionAdvice('surcharge', dure)).toMatch(/très facile en Z1 ou par du repos/);
    expect(sessionAdvice('prudence', dure)).toMatch(/zone 2, sans intensité/);
    expect(sessionAdvice('frais', dure)).toMatch(/en entier/);
    expect(sessionAdvice('prudence', { ...dure, intensityZone: 'Z2' })).toBe('Prévu aujourd’hui : « Fractionné » (60 min, Z2).');
  });
  it('ne dit rien sans séance prévue', () => {
    expect(sessionAdvice('frais', null)).toBeNull();
  });
});

describe('Accueil : la phrase du haut suit le conseil du jour', () => {
  const dure = { title: 'Fractionné en côte', intensityZone: 'Z4' as const, targetDurationMin: 55 };
  const styles = ['encourageant', 'exigeant', 'analytique', 'bienveillant', 'direct'] as const;
  const POSITIF = /gardes? le cap|bien dosée|continue|bonnes jambes|Tu es frais|séance dure\. Va|ajouter une séance|On tient le plan|Bravo/i;
  // Pires cas : la charge seule donnerait une phrase positive
  const charges: Partial<HomeFacts>[] = [{}, { tsb: 9 }, { acwr: 0.5 }, { weekHours: 7 }, { historyDays: 5 }];
  it.each(['sync', 'douleur', 'surcharge', 'reprise', 'denivele', 'prudence'] as const)('%s : jamais de phrase qui pousse à continuer', (advice) => {
    for (const c of charges) for (const style of styles) for (const v of ['neutre', 'coach'] as const) for (const day of [0, 1]) {
      const r = homePhrase(f({ ...c, advice }), v, style, day);
      expect(r.situation).toBe(advice);
      expect(r.text).not.toMatch(POSITIF);
      expect(r.text).not.toMatch(/undefined|NaN|null/);
      if (advice !== 'sync') expect(sessionAdvice(r.situation, dure)).toMatch(/Remplace-la|zone 2|peu de montée/);
    }
  });
  it('la douleur n’est jamais écrite : cette phrase peut partir vers Gemini', () => {
    expect(homePhrase(f({ advice: 'douleur' }), 'coach', 'direct', 0).text + sessionAdvice('douleur', dure)).not.toMatch(/douleur|mal\b|bless/i);
  });
  it('dénivelé : rien à dire sur la montée pour une séance de natation', () => {
    expect(sessionAdvice('denivele', { ...dure, sport: 'swimming' })).toMatch(/Z4\)\.$/);
  });
  it('sans alerte, la charge décide comme avant', () => {
    expect(situationOf(f({ advice: 'seance' }))).toBe('regulier');
    expect(situationOf(f({ advice: 'frais', tsb: 8 }))).toBe('frais');
  });
});
