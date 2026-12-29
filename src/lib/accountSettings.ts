// Réglages du profil qui suivent le compte (réinstallation, second téléphone) : ceux que la table des profils ne porte pas.
// Ils voyagent dans le document `altyo_extras`, un élément par réglage. Testé par src/tests/accountSettings.test.ts.
import type { AthleteProfile } from '../types/altyo';
import { getLocal } from './localStore';
import { supabase } from './supabase';
import { cleanBlocks } from './templates';
import { getTheme, THEME_LABEL, type ThemeChoice } from './theme';

export interface Setting { id: string; value: string | number | boolean }
const NUMBERS = ['birthYear', 'weeklyHoursTarget', 'thresholdPaceSecKm', 'thresholdHr', 'easyPaceSecKm', 'climbMh'] as const;

/** Thème choisi avant que le profil ne le retienne ; « Plein soleil » est un mode de terrain, pas un choix durable. */
const themeHere = (): ThemeChoice | undefined => { const t = getLocal('altyo.theme') === null ? undefined : getTheme(); return t === 'soleil' ? undefined : t; };

export function settingsOf(p: AthleteProfile): Setting[] {
  const v: Record<string, Setting['value'] | undefined> = {
    birthYear: p.birthYear, weeklyHoursTarget: p.weeklyHoursSet ? p.weeklyHoursTarget : undefined,
    thresholdPaceSecKm: p.thresholdPaceSecKm, thresholdHr: p.thresholdHr, easyPaceSecKm: p.easyPaceSecKm, climbMh: p.climbMh, refsAt: p.refsAt, bodyAsked: p.bodyAsked, theme: p.theme ?? themeHere(),
    blocks: p.blocks && JSON.stringify(p.blocks) // un objet vide part aussi : il remet les présentations du template
  };
  return Object.entries(v).flatMap(([id, value]) => (value === undefined ? [] : [{ id, value }]));
}

/** Réglages reçus → profil. Une valeur absente ou illisible est ignorée : elle n'efface rien. */
export function settingsPatch(items: { id: string; value?: unknown }[]): Partial<AthleteProfile> {
  const v = Object.fromEntries(items.map((x) => [x.id, x.value])), out: Partial<AthleteProfile> = {};
  for (const k of NUMBERS) if (typeof v[k] === 'number' && Number.isFinite(v[k]) && (v[k] as number) > 0) out[k] = v[k] as number;
  if (out.weeklyHoursTarget) out.weeklyHoursSet = true;
  if (typeof v.refsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.refsAt)) out.refsAt = v.refsAt;
  if (v.bodyAsked === true) out.bodyAsked = true;
  if (typeof v.theme === 'string' && Object.keys(THEME_LABEL).includes(v.theme)) out.theme = v.theme as ThemeChoice;
  if (typeof v.blocks === 'string') try { out.blocks = cleanBlocks(JSON.parse(v.blocks)); } catch { /* illisible : ignoré */ }
  return out;
}

/** Nouveau téléphone : ces réglages seuls, tout de suite, pour ne pas reposer les questions. Pas de réponse en 5 s : les questions reviennent. */
export async function fetchSettings(userId: string): Promise<Setting[]> {
  if (!supabase) return [];
  const read = supabase.from('altyo_extras').select('settings:data->settings').eq('user_id', userId).maybeSingle()
    .then(({ data }) => (Array.isArray(data?.settings) ? (data!.settings as unknown as Setting[]) : []), () => []);
  return Promise.race([read, new Promise<Setting[]>((r) => setTimeout(() => r([]), 5000))]);
}

const BACKUP_KEYS = ['primarySport', 'level', 'weeklyHoursTarget', 'weeklyHoursSet', 'maxHr', 'restingHr', 'vmaKmh', 'thresholdPaceSecKm', 'thresholdHr', 'easyPaceSecKm', 'climbMh', 'refsAt', 'ftpWatts', 'coachStyle',
  'physicalLimitations', 'birthYear', 'weightKg', 'heightCm', 'gender', 'bodyAsked', 'equipment', 'theme', 'blocks'] as const;
/** Réglages d'un fichier de sauvegarde. Le compte ouvert garde son identité (nom, e-mail, identifiant). */
export const profileFromBackup = (p: Partial<AthleteProfile> | undefined): Partial<AthleteProfile> =>
  Object.fromEntries(BACKUP_KEYS.filter((k) => p?.[k] != null).map((k) => [k, p![k]]));
