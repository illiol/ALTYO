// Compte en ligne : objectifs, programmes, parcours, points marqués, matériel, liste des suppressions et réglages, dans un seul document par compte (table altyo_extras).
// Le journal bien-être et la mémoire du coach (données de santé) n'y sont pas : ils restent sur le téléphone.
// Testé par src/tests/extrasSync.test.ts.
import { supabase } from '../lib/supabase';
import { getLocal, setLocal } from '../lib/localStore';

export const EXTRAS_KEYS = ['goals', 'programs', 'guides', 'pois', 'gear', 'deleted', 'settings'] as const;
/** Tout sauf les réglages, qui vivent dans le profil et non dans l'espace de travail. */
export const WORKSPACE_KEYS = EXTRAS_KEYS.filter((k): k is Exclude<(typeof EXTRAS_KEYS)[number], 'settings'> => k !== 'settings');
type Item = { id: string };
export type Extras = Record<(typeof EXTRAS_KEYS)[number], Item[]>;

export const extrasOf = (ws: Partial<Record<keyof Extras, unknown>>): Extras =>
  Object.fromEntries(EXTRAS_KEYS.map((k) => [k, Array.isArray(ws[k]) ? ws[k] : []])) as Extras;

/** Dernier état commun au téléphone et au serveur. `print` : empreinte du contenu, `at` : date du document sur le serveur. */
interface Seen { at: string; print: string }
const seenKey = (userId: string) => `altyo.extras.seen.${userId}`;
const readSeen = (userId: string): Seen | null => { try { return JSON.parse(getLocal(seenKey(userId)) || 'null'); } catch { return null; } };
/** Empreinte courte (FNV-1a) : assez pour savoir si le contenu a changé, sans garder une seconde copie des parcours. */
const print = (e: Extras) => { const s = JSON.stringify(e); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return `${s.length}:${h >>> 0}`; };
const sameTime = (a?: string, b?: string) => !!a && !!b && Date.parse(a) === Date.parse(b);

/**
 * Changé sur le serveur seulement depuis la dernière synchro : sa version. Changé ici seulement : celle du téléphone. Changé des deux
 * côtés (ou premier passage sur ce téléphone) : les deux réunies, le téléphone gagnant sur un même élément. Rien n'est perdu ; au
 * pire, un élément supprimé pendant que l'autre téléphone était modifié réapparaît.
 */
export function mergeExtras(local: Extras, remote: Extras | null, changedHere: boolean, changedThere: boolean): Extras {
  if (!remote || !changedThere) return local;
  if (!changedHere) return remote;
  return Object.fromEntries(EXTRAS_KEYS.map((k) => {
    const ids = new Set(local[k].map((x) => x.id));
    return [k, [...local[k], ...remote[k].filter((x) => !ids.has(x.id))]];
  })) as Extras;
}

/** Reste-t-il quelque chose que le serveur n'a pas ? */
export const extrasPending = (userId: string, local: Extras) => readSeen(userId)?.print !== print(local);

/** Lit le serveur, réunit, renvoie si besoin. Rend le contenu à garder sur le téléphone. Lève une erreur si le serveur ne répond pas. */
export async function syncExtras(userId: string, local: Extras): Promise<Extras> {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data: row, error } = await supabase.from('altyo_extras').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  const seen = readSeen(userId), changedHere = seen?.print !== print(local);
  const merged = mergeExtras(local, row ? extrasOf(row.data) : null, changedHere, !sameTime(row?.updated_at, seen?.at));
  let at: string = row?.updated_at;
  if (changedHere || !row) {
    at = new Date().toISOString();
    const res = await supabase.from('altyo_extras').upsert({ user_id: userId, data: merged, updated_at: at });
    if (res.error) throw new Error(res.error.message);
  }
  setLocal(seenKey(userId), JSON.stringify({ at, print: print(merged) }));
  return merged;
}
