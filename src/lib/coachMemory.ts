import { toIso } from '../domain/planCalendar';
// Mémoire sportive contrôlable : préférences, contraintes, blessures/douleurs, consignes. Locale (espace de travail et sauvegarde
// JSON), jamais synchronisée au cloud. Chaque élément se consulte, se modifie, se désactive et se supprime. Seuls les éléments
// ACTIFS sont envoyés au coach IA, et seulement quand l'utilisateur le consulte. La mémoire ne modifie jamais un plan.
// Testé par src/tests/coachMemory.test.ts.

export type MemoryKind = 'preference' | 'contrainte' | 'blessure' | 'consigne';
export const MEMORY_KIND_LABEL: Record<MemoryKind, string> = {
  preference: 'Préférence', contrainte: 'Contrainte', blessure: 'Blessure / douleur', consigne: 'Consigne'
};
export const MEMORY_MAX_ITEMS = 20;
export const MEMORY_MAX_CHARS = 200;

export interface CoachMemoryItem {
  id: string;
  kind: MemoryKind;
  text: string;
  active: boolean;
  createdAt: string; // AAAA-MM-JJ
  updatedAt: string;
}

export interface MemoryResult { items: CoachMemoryItem[]; error?: string }

const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
const checkText = (t: string): string | undefined =>
  !t ? 'Le texte est vide.' : t.length > MEMORY_MAX_CHARS ? `Texte trop long (${MEMORY_MAX_CHARS} caractères au plus).` : undefined;

export function addMemory(items: CoachMemoryItem[], kind: MemoryKind, text: string, now = new Date()): MemoryResult {
  const t = clean(text);
  const error = checkText(t) ?? (items.length >= MEMORY_MAX_ITEMS ? `Mémoire pleine (${MEMORY_MAX_ITEMS} éléments) : supprimes-en un d’abord.` : undefined);
  if (error) return { items, error };
  const day = toIso(now);
  return { items: [...items, { id: `mem_${now.getTime()}_${items.length}`, kind, text: t, active: true, createdAt: day, updatedAt: day }] };
}

export function updateMemory(items: CoachMemoryItem[], id: string, patch: Partial<Pick<CoachMemoryItem, 'kind' | 'text' | 'active'>>, now = new Date()): MemoryResult {
  const text = patch.text === undefined ? undefined : clean(patch.text);
  const error = text === undefined ? undefined : checkText(text);
  if (error) return { items, error };
  return {
    items: items.map((m) => (m.id === id ? { ...m, ...patch, ...(text !== undefined ? { text } : {}), updatedAt: toIso(now) } : m))
  };
}

export const removeMemory = (items: CoachMemoryItem[], id: string): CoachMemoryItem[] => items.filter((m) => m.id !== id);

/** Ce qui part chez l'IA : uniquement les éléments actifs, texte et type (ni identifiant, ni date). */
export function memoryForAi(items: CoachMemoryItem[] | undefined): { kind: string; text: string }[] {
  return (items ?? [])
    .filter((m) => m.active && m.text.trim())
    .slice(0, MEMORY_MAX_ITEMS)
    .map((m) => ({ kind: MEMORY_KIND_LABEL[m.kind], text: m.text.slice(0, MEMORY_MAX_CHARS) }));
}
