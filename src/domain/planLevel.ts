import type { ActivityRecord } from '../types/altyo';
import { formatNumber } from '../lib/format';

export const LEVEL_WEEKS = 4;
/** Règle du coach : on ne démarre pas plus de 10 % au-dessus de ce qu'on fait réellement. */
export const MAX_START_RISE = 0.1;

export interface RecentLevel { count: number; kmPerWeek: number; gainPerWeek: number; hoursPerWeek: number }

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Moyenne hebdomadaire des 4 dernières semaines pour ce sport ; null sans aucune sortie (rien n'est inventé). */
export function recentLevel(acts: ActivityRecord[], sport: string, now = new Date()): RecentLevel | null {
  const to = now.getTime(), from = to - LEVEL_WEEKS * 7 * 86400000;
  const rows = acts.filter((a) => { const t = Date.parse(a.date); return a.sport === sport && t >= from && t <= to; });
  if (!rows.length) return null;
  const sum = (f: (a: ActivityRecord) => number) => rows.reduce((t, a) => t + (f(a) || 0), 0) / LEVEL_WEEKS;
  return { count: rows.length, kmPerWeek: r1(sum((a) => a.distanceKm)), gainPerWeek: Math.round(sum((a) => a.elevationGainM)), hoursPerWeek: r1(sum((a) => a.durationSec) / 3600) };
}

/** Message d'alerte si le volume de départ dépasse de plus de 10 % le niveau réel ; null sinon (ou sans niveau connu). */
export function startGuard(planned: number, base: number | undefined, unit: 'km' | 'h'): string | null {
  if (!base || base <= 0 || planned <= base * (1 + MAX_START_RISE) + 1e-9) return null;
  const rise = Math.round((planned / base - 1) * 100);
  const max = unit === 'km' ? Math.floor(base * (1 + MAX_START_RISE)) : Math.floor(base * (1 + MAX_START_RISE) * 2) / 2;
  return `Ton volume de départ (${formatNumber(planned)} ${unit}) ${rise > 200 ? `représente ${formatNumber(planned / base, 0)} fois` : `dépasse de ${rise} %`} ta moyenne réelle des ${LEVEL_WEEKS} dernières semaines (${formatNumber(base)} ${unit}). La règle est +${Math.round(MAX_START_RISE * 100)} % au plus : vise ${formatNumber(max)} ${unit}, ou accepte ce risque.`;
}
