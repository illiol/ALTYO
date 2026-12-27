import { useSyncExternalStore } from 'react';
import { applyFiligrane } from './filigrane';
import { V6, cleanBlocks, isV6, type BlockId, type Blocks, type V6Id } from './templates';

/** Habillages de décembre 2026 (avant la v6) : palette, image de tête, icônes et barre flottante (TemplateHero, index.css). */
export const TEMPLATES = ['sentier', 'courbes', 'crepuscule', 'maquette', 'crete'] as const;
export type TemplateId = (typeof TEMPLATES)[number];
export type ThemeId = 'tech' | 'jour' | 'balisage' | 'meleze' | 'etatmajor' | 'soleil' | TemplateId | V6Id;
export type ThemeChoice = ThemeId | 'auto';
export const THEME_LABEL: Record<ThemeChoice, string> = {
  tech: 'ALTYO Origine (sombre, cyan)', jour: 'Origine Jour (clair, bleu)', balisage: 'Balisage GR (blanc, rouge)', meleze: 'Mélèze d’automne (brun, ambre)', etatmajor: 'Carte d’état-major (papier, sépia)',
  sentier: 'Sentier (vert forêt, relief)', courbes: 'Courbes (sauge, courbes de niveau)', crepuscule: 'Crépuscule (prune, pêche)', maquette: 'Maquette (bleu clair, relief 3D)', crete: 'Ligne de crête (noir, citron)',
  topographie: 'Topographie (vert nuit, orange)', releve: 'Relevé (papier clair, rouge)', carbone: 'Carbone (noir, vert acide)', fibre: 'Fibre (gris clair, orange)', glacierbleu: 'Glacier (bleu clair, neige)',
  serac: 'Sérac (bleu nuit, or)', obsidienne: 'Obsidienne (noir, laiton)', calcaire: 'Calcaire (pierre, brun)', filon: 'Filon (noir chaud, or)', neve: 'Névé (blanc, orange)',
  soleil: 'Plein soleil (mode terrain, contraste maximal)', auto: 'Suivre le téléphone'
};
const KEY = 'altyo.theme', BLOCKS_KEY = 'altyo.blocs';
const BAR: Record<Exclude<ThemeId, V6Id>, string> = { tech: '#0B1120', jour: '#0B0F14', balisage: '#0B0F14', meleze: '#16120E', etatmajor: '#0B0F14', sentier: '#0F1A14', courbes: '#E6ECE1', crepuscule: '#1B101F', maquette: '#E4EAF1', crete: '#0B100C', soleil: '#FFFFFF' };
const isTheme = (v: string): v is ThemeId => Object.keys(BAR).includes(v) || isV6(v);
/** Thèmes retirés au lot 2 (décembre 2026) : chaque ancien choix passe au thème le plus proche. « glacier » reste cet ancien choix ; le template v6 est « glacierbleu ». */
const RENAMED: Record<string, ThemeId> = { clair: 'jour', glacier: 'jour', foret: 'meleze', papier: 'etatmajor', nuitrouge: 'tech' };

/** Thème enregistré (un aperçu en cours n'y change rien). */
export function getTheme(): ThemeChoice {
  try { const v = localStorage.getItem(KEY) ?? ''; return v === 'auto' || isTheme(v) ? (v as ThemeChoice) : RENAMED[v] ?? 'tech'; } catch { return 'tech'; }
}
export function getBlocks(): Blocks {
  try { return cleanBlocks(JSON.parse(localStorage.getItem(BLOCKS_KEY) ?? '{}')); } catch { return {}; }
}
/** Thème réellement affiché : « auto » suit le réglage clair/sombre du téléphone. */
export const resolveTheme = (c: ThemeChoice, systemLight: boolean): ThemeId => (c === 'auto' ? (systemLight ? 'jour' : 'tech') : c);

// --- Apparence affichée : celle enregistrée, ou l'aperçu en cours (jamais écrit tant qu'il n'est pas appliqué) ---
export interface Look { theme: ThemeChoice; blocks: Blocks }
let preview: Look | null = null;
let rev = 0;
const subs = new Set<() => void>();
const emit = () => { rev++; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const shownLook = (): Look => preview ?? { theme: getTheme(), blocks: getBlocks() };
export const isPreview = () => preview !== null;
/** Redessine le composant quand l'apparence change. */
export function useLook(): Look & { preview: boolean } { useSyncExternalStore(subscribe, () => rev, () => 0); return { ...shownLook(), preview: isPreview() }; }

/** Présentation d'un écran : le choix de l'utilisateur, sinon celle du template, sinon « classique ». */
export function blockOf({ theme, blocks }: Look, id: BlockId): string { return blocks[id] ?? (isV6(theme) ? V6[theme].blocks[id] : 'classique'); }
export const useBlock = (id: BlockId): string => blockOf(useLook(), id);

/** Habillage d'avant la v6 affiché, ou null. */
export function currentTemplate(): TemplateId | null { const t = shownLook().theme; return (TEMPLATES as readonly string[]).includes(t) ? (t as TemplateId) : null; }

export function applyTheme(c: ThemeChoice = shownLook().theme) {
  const light = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;
  const t = resolveTheme(c, light), root = document.documentElement;
  root.dataset.theme = t;
  root.toggleAttribute('data-template', (TEMPLATES as readonly string[]).includes(t));
  if (isV6(t)) root.dataset.forme = V6[t].forme; else delete root.dataset.forme;
  root.toggleAttribute('data-clair', isV6(t) && !!V6[t].light);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isV6(t) ? V6[t].bar : BAR[t]);
  applyFiligrane(t);
}
/** Enregistre l'apparence et ferme l'aperçu. `blocks` absent : les présentations choisies ne changent pas. */
export function setTheme(c: ThemeChoice, blocks?: Blocks) {
  try { localStorage.setItem(KEY, c); if (blocks) localStorage.setItem(BLOCKS_KEY, JSON.stringify(blocks)); } catch { /* non conservé : appliqué pour cette session */ }
  preview = null;
  applyTheme(c);
  emit();
}
/** Essai sans enregistrement ; null : retour à l'apparence enregistrée. */
export function setPreview(look: Look | null) { preview = look; applyTheme(); emit(); }

export function initTheme() {
  applyTheme();
  if (isV6(getTheme())) void import('../features/templates/tout').catch(() => undefined); // prêt avant le premier écran
  if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (shownLook().theme === 'auto') applyTheme('auto'); });
}

/** Couleur d'un tracé posé sur une carte : celle du template v6 affiché, sinon `fallback` (MapLibre ne lit pas les variables CSS). */
export function mapColor(name: '--trace' | '--c1' | '--c2' | '--c3' | '--c4' | '--z2' | '--z3' | '--z4' | '--z5', fallback: string): string {
  if (typeof document === 'undefined' || !document.documentElement.dataset.forme) return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return !v ? fallback : name === '--trace' ? `rgb(${v.split(/\s+/).join(',')})` : v;
}

const PREV_KEY = 'altyo.theme.beforeSun';
/** Bascule rapide « plein soleil » depuis la carte : se souvient du thème d'avant pour y revenir. Renvoie le thème appliqué. */
export function toggleSunMode(): ThemeChoice {
  const cur = getTheme();
  if (cur !== 'soleil') {
    try { localStorage.setItem(PREV_KEY, cur); } catch { /* non conservé */ }
    setTheme('soleil');
    return 'soleil';
  }
  let back: ThemeChoice = 'tech';
  try { const v = localStorage.getItem(PREV_KEY); if (v === 'auto' || (v && v !== 'soleil' && isTheme(v))) back = v as ThemeChoice; else if (v && RENAMED[v]) back = RENAMED[v]; } catch { /* défaut */ }
  setTheme(back);
  return back;
}
