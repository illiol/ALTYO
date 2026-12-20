// Fusion d'un espace local (compte local_… de ce téléphone) dans l'espace du compte en ligne :
// rien n'est écrasé, les doublons sont écartés, l'espace local reste intact.
import type { ActivityRecord } from '../types/altyo';
import { isSameActivity } from './dedup';

const LISTS = ['activities', 'sessions', 'programs', 'goals', 'recommendations', 'wellness', 'pois', 'coachMemory', 'gear', 'guides'] as const;
type ListKey = (typeof LISTS)[number];
type Mergeable = Partial<Record<ListKey, any[]>>;

/** Un élément est déjà présent s'il a le même id (ou, pour le journal du jour, la même date). Les sorties sont aussi comparées par heure et trace. */
export function mergeWorkspaces<T extends Mergeable>(target: T, source: Mergeable): { merged: T; added: Partial<Record<ListKey, number>> } {
  const merged: any = { ...target };
  const added: Partial<Record<ListKey, number>> = {};
  for (const k of LISTS) {
    const mine = target[k] ?? [];
    const theirs = source[k] ?? [];
    const key = (x: any) => x?.id ?? x?.date;
    const known = new Set(mine.map(key));
    const fresh = theirs.filter((x) =>
      !known.has(key(x)) && (k !== 'activities' || !mine.some((a: ActivityRecord) => isSameActivity(a, x))));
    if (fresh.length) { merged[k] = [...mine, ...fresh]; added[k] = fresh.length; }
  }
  return { merged, added };
}
