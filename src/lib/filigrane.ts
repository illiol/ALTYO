import { topoKey, topoSvg, type TopoParams } from './topo';
import { lastPosition } from './lastPosition';

// Filigrane par thème (les thèmes absents d'ici n'en ont pas, notamment les modes terrain).
export const STYLE: Record<string, Omit<TopoParams, 'seed'>> = {
  tech: { style: 'origine', opacity: 0.08, levels: 40, roughness: 0.55, stroke: '#00D4FF', stroke2: '#0072FF' },
  jour: { style: 'fin', opacity: 0.12, levels: 40, roughness: 0.55, stroke: '#0099E0', stroke2: '#0068B8' },
  balisage: { style: 'balisage', opacity: 0.12, levels: 40, roughness: 0.55, stroke: '#141414', stroke2: '#C8102E' },
  meleze: { style: 'grave', opacity: 0.1, levels: 40, roughness: 0.55, stroke: '#F3E7D7', stroke2: '#E3A04A' },
  etatmajor: { style: 'hachures', opacity: 0.1, levels: 40, roughness: 0.55, stroke: '#5A3A1E', stroke2: '#8A3B1E' },
};
const CACHE_KEY = 'altyo.topo.v1';
let worker: Worker | null = null;

/** Secteur = position connue arrondie à 0,1° (≈ 10 km), sinon « defaut » ; il ne sert qu'à varier le dessin. */
export function sector(): { id: string; seed: number } {
  const p = lastPosition();
  if (!p) return { id: 'defaut', seed: 42.3 };
  const id = `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`;
  return { id, seed: Math.abs(Math.round(p.lat * 10) * 31 + Math.round(p.lon * 10) * 17) % 997 / 10 };
}

const toCss = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
function set(css: string) { document.documentElement.style.setProperty('--altyo-topo', css); }

export function applyFiligrane(theme: string) {
  const st = STYLE[theme];
  if (!st) return set('none');
  const s = sector(), params = { ...st, seed: s.seed }, key = topoKey(s.id, theme, params);
  try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c?.key === key) return set(toCss(c.svg)); } catch { /* recalcul */ }
  const done = (svg: string) => { set(toCss(svg)); try { localStorage.setItem(CACHE_KEY, JSON.stringify({ key, svg })); } catch { /* non conservé */ } };
  if (typeof Worker === 'undefined') return done(topoSvg(params));
  worker ??= new Worker(new URL('./topo.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { if (e.data.key === key) done(e.data.svg); }; // une réponse périmée (thème changé entre-temps) est ignorée
  worker.postMessage({ key, params });
}
