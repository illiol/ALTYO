import { applyFiligrane } from './filigrane';

export type ThemeId = 'tech' | 'clair' | 'foret' | 'glacier' | 'nuitrouge' | 'papier' | 'soleil';
export type ThemeChoice = ThemeId | 'auto';
export const THEME_LABEL: Record<ThemeChoice, string> = { tech: 'ALTYO Origine (sombre, cyan)', clair: 'Clair', foret: 'Forêt (vert profond)', glacier: 'Glacier (clair, bleu glace)', nuitrouge: 'Nuit rouge (noir et rouge)', papier: 'Papier (beige cartographique)', soleil: 'Plein soleil (blanc, contraste maximal)', auto: 'Suivre le téléphone' };
const KEY = 'altyo.theme';
const BAR: Record<ThemeId, string> = { tech: '#0B1120', clair: '#F1F5FA', foret: '#0A1A12', glacier: '#F3F8FC', nuitrouge: '#000000', papier: '#F2E9D8', soleil: '#FFFFFF' };
const IDS = Object.keys(BAR) as ThemeId[];

export function getTheme(): ThemeChoice {
  try { const v = localStorage.getItem(KEY); return v === 'auto' || IDS.includes(v as ThemeId) ? (v as ThemeChoice) : 'tech'; } catch { return 'tech'; }
}
/** Thème réellement affiché : « auto » suit le réglage clair/sombre du téléphone. */
export const resolveTheme = (c: ThemeChoice, systemLight: boolean): ThemeId => (c === 'auto' ? (systemLight ? 'clair' : 'tech') : c);

export function applyTheme(c: ThemeChoice = getTheme()) {
  const light = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;
  const t = resolveTheme(c, light);
  document.documentElement.dataset.theme = t;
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
  try { const v = localStorage.getItem(PREV_KEY); if (v === 'auto' || (v && v !== 'soleil' && v in BAR)) back = v as ThemeChoice; } catch { /* défaut */ }
  setTheme(back);
  return back;
}
