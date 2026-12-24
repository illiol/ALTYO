// Repères saisis dans le profil : bornes vraisemblables. Hors bornes, la valeur est refusée : elle fausserait zones, allures et charge.
// Testé par src/tests/profileRefs.test.ts.
import type { AthleteProfile } from '../types/altyo';

export type RefField = 'birthYear' | 'weeklyHoursTarget' | 'maxHr' | 'restingHr' | 'vmaKmh' | 'ftpWatts';
interface Limit { label: string; unit: string; min: number; max: number; decimals: 0 | 1 }

const year = new Date().getFullYear();
export const REF_LIMITS: Record<RefField, Limit> = {
  birthYear: { label: 'Année de naissance', unit: '', min: year - 100, max: year - 10, decimals: 0 },
  weeklyHoursTarget: { label: 'Heures visées par semaine', unit: 'h', min: 1, max: 40, decimals: 1 },
  maxHr: { label: 'FC max', unit: 'bpm', min: 120, max: 230, decimals: 0 },
  restingHr: { label: 'FC de repos', unit: 'bpm', min: 25, max: 110, decimals: 0 },
  vmaKmh: { label: 'VMA', unit: 'km/h', min: 8, max: 26, decimals: 1 },
  ftpWatts: { label: 'FTP vélo', unit: 'W', min: 50, max: 600, decimals: 0 }
};

/** Champ vide accepté (repère effacé) ; valeur hors bornes : message, rien à enregistrer. */
export function parseRef(field: RefField, text: string): { value?: number; error?: string } {
  if (!text.trim()) return {};
  const { label, unit, min, max, decimals } = REF_LIMITS[field];
  const n = Number(text.trim().replace(',', '.'));
  if (!(n >= min && n <= max)) return { error: `${label} : entre ${min} et ${max}${unit && ` ${unit}`}.` };
  return { value: Number(n.toFixed(decimals)) };
}

export const refText = (value?: number) => (value ? String(value).replace('.', ',') : '');

/** Le profil garde 0 heure visée tant que l'utilisateur n'a rien choisi. */
export const refPatch = (field: RefField, value?: number): Partial<AthleteProfile> =>
  field === 'weeklyHoursTarget' ? { weeklyHoursTarget: value ?? 0, weeklyHoursSet: value !== undefined } : { [field]: value };

/** FC max indicative (220 − âge) : une estimation grossière, à remplacer par la valeur mesurée. */
export const estimatedMaxHr = (birthYear: number | undefined, nowYear = new Date().getFullYear()) =>
  birthYear ? 220 - (nowYear - birthYear) : undefined;
