// Tracé qui suit les sentiers et les routes : entre deux points posés, le service d'itinéraire piéton de l'IGN (Géoplateforme,
// données BD TOPO, sans clé, France) rend le chemin le plus court. Sans réponse ou loin de tout chemin : ligne droite, et on le dit.
// Paramètres repris du client officiel de l'IGN (geoportal-access-lib 4). Testé par src/tests/pathSnap.test.ts.
import { haversineKm } from './gpxParser';
import { inFrance } from './basemaps';
import type { LonLat } from './routePlanner';

const ROUTE_URL = 'https://data.geopf.fr/navigation/itineraire';
/** Au-delà de cette distance entre le point posé et le chemin le plus proche, on ne déplace pas le point : il est hors sentier. */
export const SNAP_MAX_M = 150;

export type SnapMiss = 'reseau' | 'aucun' | 'etranger';
export const MISS_TEXT: Record<SnapMiss, string> = {
  reseau: 'Le service de l’IGN n’a pas répondu : dernière étape en ligne droite. Annule ce point et repose-le pour réessayer.',
  aucun: 'Aucun chemin connu de l’IGN ne passe assez près : dernière étape en ligne droite.',
  etranger: 'Les sentiers ne sont suivis qu’en France (données IGN) : dernière étape en ligne droite.'
};
export type SnapResult = { line: LonLat[] } | { why: SnapMiss };

/** Étape du tracé. `leg` : points à ajouter depuis l'étape précédente (le point seul = ligne droite). */
export interface PlanNode { id: number; pt: LonLat; leg: LonLat[]; state: 'depart' | 'attente' | 'sentier' | 'droit'; why?: SnapMiss }

const distM = (a: LonLat, b: LonLat) => haversineKm(a[1], a[0], b[1], b[0]) * 1000;
const isLonLat = (c: any): c is LonLat => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;

/** Chemin de `from` à `to`. Ne lève jamais : un échec est une raison affichable. */
export async function snapLeg(from: LonLat, to: LonLat, signal?: AbortSignal, fetchFn: typeof fetch = fetch, timeoutMs = 10000): Promise<SnapResult> {
  const none: SnapResult = { why: inFrance(to[1], to[0]) ? 'aucun' : 'etranger' };
  const xy = (p: LonLat) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  const q = new URLSearchParams({ resource: 'bdtopo-valhalla', profile: 'pedestrian', optimization: 'shortest', start: xy(from), end: xy(to), crs: 'EPSG:4326', geometryFormat: 'geojson', getSteps: 'false' });
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, timeoutMs);
  try {
    const res = await fetchFn(`${ROUTE_URL}?${q}`, { signal: ctl.signal });
    if (res.status === 404 || res.status === 400) return none; // pas de chemin, ou point hors de la zone couverte
    if (!res.ok) return { why: 'reseau' };
    const g = (await res.json())?.geometry;
    if (g?.type !== 'LineString' || !Array.isArray(g.coordinates) || !g.coordinates.every(isLonLat)) return { why: 'reseau' };
    const line = g.coordinates.map((c: number[]) => [c[0], c[1]] as LonLat);
    if (line.length < 2 || distM(from, line[0]) > SNAP_MAX_M || distM(to, line[line.length - 1]) > SNAP_MAX_M) return none;
    return { line };
  } catch { return { why: 'reseau' }; } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
}

export const newNode = (id: number, pt: LonLat, first: boolean, snap: boolean): PlanNode => ({ id, pt, leg: [pt], state: first ? 'depart' : snap ? 'attente' : 'droit' });

/** Range la réponse : l'étape se pose sur le chemin ; le départ aussi, à la première étape. Une étape annulée entre-temps est ignorée. */
export function applyLeg(nodes: PlanNode[], id: number, r: SnapResult): PlanNode[] {
  const i = nodes.findIndex((n) => n.id === id);
  if (i < 1) return nodes;
  const out = nodes.slice();
  if ('why' in r) { out[i] = { ...out[i], state: 'droit', why: r.why }; return out; }
  if (i === 1) out[0] = { ...out[0], pt: r.line[0], leg: [r.line[0]] };
  out[i] = { ...out[i], pt: r.line[r.line.length - 1], leg: r.line, state: 'sentier' };
  return out;
}

/** Tracé complet, sans point répété aux jonctions. */
export function lineOf(nodes: PlanNode[]): LonLat[] {
  const out: LonLat[] = [];
  for (const p of nodes.flatMap((n) => n.leg)) { const l = out[out.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p); }
  return out;
}

/** Pastille d'une étape : verte au départ, orange si elle est rejointe en ligne droite. */
export const nodePinClass = (n: PlanNode) => (n.state === 'depart' ? 'bg-emerald-500 text-white' : n.state === 'droit' ? 'bg-amber-400 text-slate-950' : 'bg-slate-950 text-slate-100');
