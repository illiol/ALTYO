// Couches superposables à la carte du replay : pentes de montagne et courbes de niveau (IGN, France), ombrage du relief.
// Les couches IGN viennent du même service public sans clé que les fonds de carte (voir basemaps.ts).
import { isPlan, type MapBase } from './basemaps';
export type OverlayId = 'pentes' | 'courbes' | 'ombrage';

const IGN_PNG = (layer: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png`;

export interface OverlayDef { id: OverlayId; label: string; hint: string; franceOnly: boolean; url?: string; attribution?: string }

export const OVERLAYS: OverlayDef[] = [
  {
    id: 'pentes', label: 'Pentes de montagne', franceOnly: true, url: IGN_PNG('GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN'), attribution: '© IGN – Géoplateforme',
    hint: 'Terrain de plus de 30° d’inclinaison, du jaune au violet quand il se raidit. Un repère de relief, pas un bulletin d’avalanche : consultez le BERA et jugez sur place.'
  },
  { id: 'courbes', label: 'Courbes de niveau', franceOnly: true, url: IGN_PNG('ELEVATION.CONTOUR.LINE'), attribution: '© IGN – Géoplateforme', hint: 'Lignes d’altitude égale : plus elles sont serrées, plus le terrain est raide.' },
  { id: 'ombrage', label: 'Ombrage du relief', franceOnly: false, hint: 'Donne du volume au plan. Sans effet sur la photo, qui a déjà ses ombres.' }
];

export interface OverlayPrefs { on: Record<OverlayId, boolean>; opacity: number }
export const DEFAULT_OVERLAYS: OverlayPrefs = { on: { pentes: false, courbes: false, ombrage: true }, opacity: 0.7 };
const KEY = 'altyo.map.overlays.v1';

export function loadOverlays(): OverlayPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!v || typeof v !== 'object') return DEFAULT_OVERLAYS;
    const on = { ...DEFAULT_OVERLAYS.on };
    for (const id of Object.keys(on) as OverlayId[]) if (typeof v.on?.[id] === 'boolean') on[id] = v.on[id];
    const o = Number(v.opacity);
    return { on, opacity: Number.isFinite(o) ? Math.min(1, Math.max(0.2, o)) : DEFAULT_OVERLAYS.opacity };
  } catch { return DEFAULT_OVERLAYS; }
}
export const saveOverlays = (p: OverlayPrefs) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* non conservé */ } };

/** Une couche n'est proposée que là où elle existe : IGN en France (quel que soit le fond), ombrage sur les plans. */
export const overlayAvailable = (o: OverlayDef, base: MapBase, france: boolean): boolean =>
  o.franceOnly ? france : o.id === 'ombrage' ? isPlan(base) : true;
