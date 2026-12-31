// Recherche globale (sommets, itinéraires, sorties) et fiche sommet.
// Sommets : nœuds OpenStreetMap natural=peak nommés autour de la dernière position (Overpass), chargés à la demande,
// gardés 30 jours sur l'appareil. Tout le reste est calculé sur les données de l'utilisateur, sans rien inventer :
// une altitude ou un dénivelé inconnu reste « inconnu ». Testé par src/tests/summits.test.ts.
import { fetchWithin } from './fetchWithin';
import { knownGain } from './elevation';
import type { ActivityRecord } from '../types/altyo';
import type { GuideRoute } from './guide';
import { haversineKm } from './gpxParser';

export interface Peak { id: number; name: string; ele: number | null; lat: number; lon: number }

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const CACHE_KEY = 'altyo.peaks.v1';
const TTL = 30 * 86_400_000;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** « Mont-Guillaume » ≈ « mont guillaume » : minuscules, sans accents ni tirets. */
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-'’_]/g, ' ').replace(/\s+/g, ' ').trim();

export function overpassError(res: Response) {
  if (res.status === 429 || res.status === 504) throw new Error('Le serveur OpenStreetMap est surchargé. Réessaie dans une minute.');
  if (!res.ok) throw new Error(`Le serveur OpenStreetMap a répondu ${res.status}.`);
}

export function parsePeaks(json: any): Peak[] {
  return (json?.elements ?? [])
    .filter((e: any) => e.type === 'node' && e.tags?.name && Number.isFinite(e.lat) && Number.isFinite(e.lon))
    .map((e: any) => {
      const ele = parseFloat(String(e.tags.ele ?? '').replace(',', '.'));
      return { id: e.id, name: e.tags.name, ele: Number.isFinite(ele) ? Math.round(ele) : null, lat: e.lat, lon: e.lon };
    });
}

/** Sommets nommés dans un rayon de 25 km autour de la position arrondie à 0,1° (≈ 10 km) ; cache 30 jours par zone. */
export async function loadPeaks(lat: number, lon: number, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<Peak[]> {
  const key = `${round1(lat)},${round1(lon)}`;
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c?.key === key && now - c.at < TTL) return c.peaks;
  } catch { /* cache illisible : nouvelle requête */ }
  const q = `[out:json][timeout:25];node(around:25000,${round1(lat)},${round1(lon)})["natural"="peak"]["name"];out body 1500;`;
  const res = await fetchWithin(35_000, OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: q }) }, fetchFn); // le serveur se donne 25 s
  overpassError(res);
  const peaks = parsePeaks(await res.json());
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ key, at: now, peaks })); } catch { /* non conservé */ }
  return peaks;
}

export interface SearchResults { peaks: Peak[]; guides: GuideRoute[]; activities: ActivityRecord[] }

/** Recherche dans les trois sources ; les noms qui commencent par la saisie passent devant. 8 résultats par groupe. */
export function searchAll(query: string, src: SearchResults, max = 8): SearchResults {
  const q = norm(query);
  if (q.length < 2) return { peaks: [], guides: [], activities: [] };
  const pick = <T,>(items: T[], name: (t: T) => string) =>
    items.map((t) => ({ t, n: norm(name(t)) })).filter((x) => x.n.includes(q))
      .sort((a, b) => Number(!a.n.startsWith(q)) - Number(!b.n.startsWith(q)) || a.n.localeCompare(b.n)).slice(0, max).map((x) => x.t);
  return {
    peaks: pick(src.peaks, (p) => p.name),
    guides: pick(src.guides, (g) => g.name),
    activities: pick(src.activities, (a) => `${a.title} ${a.date.slice(0, 10)}`)
  };
}

export interface Visit { activity: ActivityRecord; start: { lat: number; lon: number; ele: number | null } }

/** Sorties dont la trace passe à moins de `radiusM` du sommet, les plus récentes d'abord. */
export function summitVisits(peak: Pick<Peak, 'lat' | 'lon'>, activities: ActivityRecord[], radiusM = 150): Visit[] {
  return activities
    .filter((a) => a.points.length >= 2 && a.points.some((p) => haversineKm(p.lat, p.lon, peak.lat, peak.lon) * 1000 <= radiusM))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((a) => ({ activity: a, start: { lat: a.points[0].lat, lon: a.points[0].lon, ele: Number.isFinite(a.points[0].ele) ? Math.round(a.points[0].ele as number) : null } }));
}

export interface UsualStart { label: string; count: number; startEle: number | null; climbM: number | null; medianGainM: number | null }

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/**
 * Départs habituels vers ce sommet : sorties regroupées quand leurs départs sont à moins de 500 m.
 * climbM = altitude du sommet − altitude médiane du départ (si les deux sont connues) ; medianGainM = D+ médian réel.
 */
export function usualStarts(peak: Pick<Peak, 'ele'>, visits: Visit[]): UsualStart[] {
  const groups: Visit[][] = [];
  for (const v of visits) {
    const g = groups.find((x) => haversineKm(x[0].start.lat, x[0].start.lon, v.start.lat, v.start.lon) <= 0.5);
    if (g) g.push(v); else groups.push([v]);
  }
  return groups
    .map((g) => {
      const eles = g.map((v) => v.start.ele).filter((e): e is number => e != null);
      const gains = g.map((v) => knownGain(v.activity)).filter((x): x is number => x !== null).map(Math.round);
      const startEle = eles.length ? median(eles) : null;
      return {
        label: `Départ de « ${g[g.length - 1].activity.title} »`, // la plus ancienne sortie du groupe nomme le départ
        count: g.length,
        startEle,
        climbM: peak.ele != null && startEle != null ? peak.ele - startEle : null,
        medianGainM: gains.length ? median(gains) : null
      };
    })
    .sort((a, b) => b.count - a.count);
}
