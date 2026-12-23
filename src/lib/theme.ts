import { applyFiligrane } from './filigrane';

/** Un template change aussi l'image de tête de l'accueil, les titres, les icônes et la barre du bas (TemplateHero, index.css). */
export const TEMPLATES = ['sentier', 'courbes', 'crepuscule', 'maquette', 'crete'] as const;
export type TemplateId = (typeof TEMPLATES)[number];
export type ThemeId = 'tech' | 'jour' | 'balisage' | 'meleze' | 'etatmajor' | 'soleil' | TemplateId;
export type ThemeChoice = ThemeId | 'auto';
export const THEME_LABEL: Record<ThemeChoice, string> = { tech: 'ALTYO Origine (sombre, cyan)', jour: 'Origine Jour (clair, bleu)', balisage: 'Balisage GR (blanc, rouge)', meleze: 'Mélèze d’automne (brun, ambre)', etatmajor: 'Carte d’état-major (papier, sépia)', sentier: 'Sentier (vert forêt, relief)', courbes: 'Courbes (sauge, courbes de niveau)', crepuscule: 'Crépuscule (prune, pêche)', maquette: 'Maquette (bleu clair, relief 3D)', crete: 'Ligne de crête (noir, citron)', soleil: 'Plein soleil (mode terrain, contraste maximal)', auto: 'Suivre le téléphone' };
const KEY = 'altyo.theme';
const BAR: Record<ThemeId, string> = { tech: '#0B1120', jour: '#0B0F14', balisage: '#0B0F14', meleze: '#16120E', etatmajor: '#0B0F14', sentier: '#0F1A14', courbes: '#E6ECE1', crepuscule: '#1B101F', maquette: '#E4EAF1', crete: '#0B100C', soleil: '#FFFFFF' };
const IDS = Object.keys(BAR) as ThemeId[];
/** Thèmes retirés au lot 2 (décembre 2026) : chaque ancien choix passe au thème le plus proche. */
const RENAMED: Record<string, ThemeId> = { clair: 'jour', glacier: 'jour', foret: 'meleze', papier: 'etatmajor', nuitrouge: 'tech' };

export function getTheme(): ThemeChoice {
  try { const v = localStorage.getItem(KEY) ?? ''; return v === 'auto' || IDS.includes(v as ThemeId) ? (v as ThemeChoice) : RENAMED[v] ?? 'tech'; } catch { return 'tech'; }
}
/** Thème réellement affiché : « auto » suit le réglage clair/sombre du téléphone. */
export const resolveTheme = (c: ThemeChoice, systemLight: boolean): ThemeId => (c === 'auto' ? (systemLight ? 'jour' : 'tech') : c);

/** Template affiché, ou null pour un thème de couleurs. */
export function currentTemplate(): TemplateId | null { const t = getTheme(); return (TEMPLATES as readonly string[]).includes(t) ? (t as TemplateId) : null; }

export function applyTheme(c: ThemeChoice = getTheme()) {
  const light = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;
  const t = resolveTheme(c, light);
  document.documentElement.dataset.theme = t;
  document.documentElement.toggleAttribute('data-template', (TEMPLATES as readonly string[]).includes(t));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
  applyFiligrane(t);
}
export function setTheme(c: ThemeChoice) {
  try { localStorage.setItem(KEY, c); } catch { /* non conservé : appliqué pour cette session */ }
  applyTheme(c);
}
export function initTheme() {
  applyTheme();
  if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (getTheme() === 'auto') applyTheme('auto'); });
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
  try { const v = localStorage.getItem(PREV_KEY); if (v === 'auto' || (v && v !== 'soleil' && v in BAR)) back = v as ThemeChoice; else if (v && RENAMED[v]) back = RENAMED[v]; } catch { /* défaut */ }
  setTheme(back);
  return back;
}
