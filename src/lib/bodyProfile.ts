// Données corporelles de la première connexion : toutes facultatives, validées avant d'être gardées (une valeur absurde est refusée).
// Testé par src/tests/bodyProfile.test.ts.
import type { AthleteProfile } from '../types/altyo';

export type BodyFields = Pick<AthleteProfile, 'birthYear' | 'weightKg' | 'heightCm' | 'gender'>;
export interface BodyInput { birthYear: string; weightKg: string; heightCm: string; gender: string }

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));

/** Champs vides acceptés (facultatif) ; une valeur hors plage donne une erreur lisible. */
export function parseBody(i: BodyInput, nowYear = new Date().getFullYear()): { ok: true; value: BodyFields } | { ok: false; error: string } {
  const by = num(i.birthYear), w = num(i.weightKg), h = num(i.heightCm);
  if (by !== undefined && !(Number.isInteger(by) && by >= nowYear - 100 && by <= nowYear - 10)) return { ok: false, error: `Année de naissance : entre ${nowYear - 100} et ${nowYear - 10}.` };
  if (w !== undefined && !(w >= 30 && w <= 250)) return { ok: false, error: 'Poids : entre 30 et 250 kg.' };
  if (h !== undefined && !(h >= 120 && h <= 230)) return { ok: false, error: 'Taille : entre 120 et 230 cm.' };
  const gender = i.gender === 'femme' || i.gender === 'homme' || i.gender === 'autre' ? i.gender : undefined;
  return { ok: true, value: { birthYear: by, weightKg: w !== undefined ? Math.round(w * 10) / 10 : undefined, heightCm: h !== undefined ? Math.round(h) : undefined, gender } };
}

/** FC max indicative (220 − âge) : une estimation grossière, à remplacer par la valeur mesurée. */
export const estimatedMaxHr = (birthYear: number | undefined, nowYear = new Date().getFullYear()) =>
  birthYear ? 220 - (nowYear - birthYear) : undefined;
