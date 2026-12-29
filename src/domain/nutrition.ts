// Manger et boire autour d'une séance : repères généraux selon la durée et l'intensité, jamais de calories, de poids ni de régime.
// Fourchettes usuelles en sport d'endurance (voir docs/DECISIONS.md). Testé par src/tests/nutrition.test.ts.
import type { PlannedSession } from '../types/altyo';

type S = Pick<PlannedSession, 'sport' | 'targetDurationMin' | 'intensityZone'>;
export interface Fuel {
  before: string[]; during: string[]; after: string[];
  /** À emporter ; null quand une gourde suffit. */
  bring: { waterL: [number, number]; carbsG: [number, number] | null } | null;
}

const INDOOR = ['strength', 'ppg', 'fitness'];
const WATER_L_H = [0.4, 0.8] as const;
const half = (l: number) => Math.round(l * 2) / 2;
const ten = (g: number) => Math.round(g / 10) * 10;

/** Ce que donnent 25 g de glucides environ : à varier selon ce que l'estomac accepte. */
export const CARBS_25 = ['1 gel', '1 banane', '3 dattes', '2 pâtes de fruits', '1 petite barre de céréales', '40 cl de boisson d’effort'];
/** Ce qui apporte 20 g de protéines environ. */
export const PROTEIN_20 = ['3 œufs', '100 g de viande ou de poisson', '200 g de fromage blanc', '250 g de lentilles cuites et du pain', '150 g de tofu ferme'];

/** Glucides par heure d'effort, en grammes ; null : inutile sur cette durée. */
export function carbsPerHour({ sport, targetDurationMin: d }: S): [number, number] | null {
  if (INDOOR.includes(sport) || d < 75) return null;
  return d < 150 ? [30, 60] : [60, 90];
}

export function fuelFor(s: S): Fuel {
  const d = s.targetDurationMin, h = d / 60, intense = s.intensityZone === 'Z4' || s.intensityZone === 'Z5', perHour = carbsPerHour(s);
  if (INDOOR.includes(s.sport)) return {
    before: ['Pas besoin de manger exprès si ton dernier repas a moins de 3 à 4 h. Sinon, une petite collation 1 h avant.'],
    during: ['De l’eau, à ta soif.'],
    after: ['Un repas ou une collation avec environ 20 g de protéines dans les 2 h aide les muscles à se réparer.'],
    bring: null
  };
  const before = d >= 90 || intense
    ? ['Repas complet 2 à 4 h avant : pâtes, riz, pain ou semoule, peu de gras et de fibres.', 'Départ tôt : une banane ou une tartine 1 h avant, et mange plus tôt pendant la sortie.']
    : ['Un repas normal dans les 4 h suffit. Au réveil et si la sortie est facile, une petite collation si tu en as envie.'];
  const during = ['Bois à ta soif, souvent 40 à 80 cl par heure. Plus s’il fait chaud, mais ne te force pas à boire.'];
  if (perHour) {
    during.push(`Vise ${d >= 150 ? '60 g de glucides par heure, jusqu’à 90 si ton estomac y est entraîné' : `${perHour[0]} à ${perHour[1]} g de glucides par heure`}, dès les 30 à 45 premières minutes, puis un peu toutes les 20 à 30 min.`);
    if (d >= 150) during.push('Au-delà de 60 g par heure, il faut un mélange de sucres (glucose et fructose) : augmente petit à petit, en sortie longue.', 'Ajoute du salé : biscuits, soupe ou boisson avec du sodium, surtout par temps chaud.');
  } else during.push('Pas besoin de manger sur cette durée.');
  const after = d >= 90 || intense
    ? ['Dans les 2 h : des féculents ou des fruits, avec environ 20 g de protéines.', 'Rebois par petites quantités, avec un repas ou un encas salé.']
    : ['Ton repas habituel suffit.'];
  const waterL: [number, number] = [Math.max(0.5, half(h * WATER_L_H[0])), Math.max(0.5, half(h * WATER_L_H[1]))];
  return { before, during, after, bring: d >= 75 ? { waterL, carbsG: perHour && [ten(perHour[0] * h), ten(perHour[1] * h)] } : null };
}

const range = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a} à ${b}`).replace(/\./g, ',');
/** « 1 à 2 L d’eau · 80 à 150 g de glucides (4 à 6 portions de 25 g) » */
export function bringText({ bring }: Fuel): string | null {
  if (!bring) return null;
  const c = bring.carbsG;
  return `${range(bring.waterL)} L d’eau${c ? ` · ${range(c)} g de glucides (${range([Math.ceil(c[0] / 25), Math.ceil(c[1] / 25)])} portions)` : ''}`;
}
