import { describe, it, expect } from 'vitest';
import { parseReps, sessionSteps, zoneCue } from '../domain/sessionSteps';

// Séances tirées du catalogue (description du modèle) : déroulé recalculé sur la durée
const TPL: Record<string, [string, string]> = { Z1: ['EF', 'Footing souple en aisance respiratoire (65-75% FCmax).'], Z2: ['EF', 'Footing souple en aisance respiratoire (65-75% FCmax).'], Z3: ['Allure', '4x2000m allure objectif avec récupération 90s.'], Z4: ['Seuil', '20 min EF + 3x8 min allure semi-marathon (r=2 min) + 10 min calme.'], Z5: ['VMA', '20 min échauffement + 12x30s/30s à 100% VMA + 10 min retour au calme.'] };
const run = (o: any) => { const z = o.intensityZone ?? 'Z2'; return { sport: 'running', title: 'Séance', sessionType: TPL[z][0], description: TPL[z][1], intensityZone: z, targetDurationMin: 50, ...o }; };
const total = (st: any[] | null) => st!.reduce((t, s) => t + s.min, 0);

describe('Déroulé précis des séances', () => {
  it('cale toujours le déroulé sur la durée réelle', () => {
    for (const z of ['Z1', 'Z2', 'Z3', 'Z4', 'Z5']) for (const d of [25, 35, 45, 60, 90, 120]) {
      const st = sessionSteps(run({ intensityZone: z, targetDurationMin: d }), {});
      expect(total(st)).toBe(d);
      expect(st!.every((s) => s.min > 0)).toBe(true);
    }
  });
  it('seuil de 60 min : 20 min d’échauffement, 3 × 8 min récup 2 min, 10 min de calme', () => {
    const st = sessionSteps(run({ intensityZone: 'Z4', targetDurationMin: 60, sessionType: 'Seuil' }), { vmaKmh: 15 })!;
    expect(st.map((s) => s.min)).toEqual([22, 28, 10]);
    expect(st[1].label).toBe('3 répétitions de 8 min');
    expect(st[1].detail).toBe('≈ 1,7 km par répétition · Récupération 2 min trottinés entre chaque'); // 8 min à 87 % de 15 km/h
    expect(st[1].target).toBe('4:21 à 4:53 /km'); // 82 à 92 % de 15 km/h
  });
  it('distance visée par répétition quand la VMA est connue', () => {
    const st = sessionSteps(run({ intensityZone: 'Z5', targetDurationMin: 55 }), { vmaKmh: 15 })!;
    expect(st[1].detail).toBe('≈ 130 m par répétition · Récupération 3 min trottinés entre chaque'); // 30 s à 100 % de 15 km/h = 125 m
  });
  it('VMA : séries de 30 s / 30 s', () => {
    const st = sessionSteps(run({ intensityZone: 'Z5', targetDurationMin: 55 }), {})!;
    expect(st[1].label).toBe('2 séries de 10 × (30 s vite / 30 s trottinés)');
    expect(st[1].target).toBe('très difficile, impossible de parler'); // sans référence : la sensation, aucun chiffre inventé
  });
  it('sortie longue progressive : fin plus rapide', () => {
    const st = sessionSteps(run({ title: 'Sortie longue progressive', targetDurationMin: 90 }), {})!;
    expect(st.map((s) => [s.label, s.min])).toEqual([['Mise en route', 10], ['Endurance', 65], ['Fin progressive', 15]]);
  });
  it('séance personnalisée : garde les répétitions écrites, l’échauffement comble le reste', () => {
    const st = sessionSteps({ sport: 'trail', title: 'Fractionné en côte 8 x 2 min', sessionType: 'Côtes', intensityZone: 'Z4', targetDurationMin: 55,
      description: 'Échauffement 20 min, 8 x 2 min en montée à allure soutenue, récupération en descente trottinée.' }, {})!;
    expect(st.map((s) => [s.label, s.min])).toEqual([['Échauffement', 20], ['8 × 2 min', 30], ['Retour au calme', 5]]);
    expect(st[1].detail).toBe('Récupération ≈ 2 min trottinés entre chaque'); // non écrite : estimée égale à l'effort, signalée par ≈
  });
  it('lit les formats courants de répétitions', () => {
    expect(parseReps('12x30s/30s à 100% VMA')).toMatchObject({ n: 12, effort: 0.5, rest: 0.5 });
    expect(parseReps('3x8 min allure semi (r=2 min)')).toMatchObject({ n: 3, effort: 8, rest: 2 });
    expect(parseReps('6 × 1000 m récupération 90s')).toBeNull(); // en mètres : pas de durée, la description fait foi
    expect(parseReps('Sortie pour 3 min de plus')).toBeNull();
  });
  it('séance intense personnalisée sans structure lisible : rien n’est inventé', () => {
    expect(sessionSteps({ sport: 'running', title: 'Fartlek libre', sessionType: 'Fartlek', intensityZone: 'Z4', targetDurationMin: 50, description: 'Au feeling.' }, {})).toBeNull();
  });
  it('cibles : FC si FC max connue, puissance au vélo, rien pour le renforcement', () => {
    expect(zoneCue('running', 'Z2', { maxHr: 190 })).toBe('FC 114 à 133');
    expect(zoneCue('road_cycling', 'Z4', { ftpWatts: 250 })).toBe('228 à 263 W');
    expect(sessionSteps(run({ sport: 'strength', exercises: ['Squat'] }), {})).toBeNull();
  });
});
