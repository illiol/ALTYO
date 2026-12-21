// Recherche de tronçons adaptés à une séance (ex. « côte à 15 % sur au moins 400 m »).
//  - Dans VOS traces enregistrées : pente mesurée (altitude de la montre/GPS, lissée).
//  - Sur des sentiers OpenStreetMap proches (Overpass) : la pente est ESTIMÉE avec le relief chargé sur la carte (précision
//    inférieure), et affichée comme telle. Rien n'est lancé sans clic de l'utilisateur.
// Pur, déterministe, testé (src/tests/segmentSearch.test.ts) avec un faux serveur Overpass.
import { RACE, cumulativeM, elevationGrid } from '../domain/targetRace';

export interface SearchCriteria {
  slopePct: number;     // pente moyenne visée (en montée : valeur positive)
  tolPct: number;       // tolérance ± sur la pente moyenne
  minLengthM: number;   // longueur continue minimale
}

export interface FoundSegment {
  source: 'trace' | 'osm';
  title: string;
  activityId?: string;
  startKm: number;
  endKm: number;
  lengthM: number;
  avgSlopePct: number;
  gainM: number;
  durationSec: number | null; // temps réellement mis sur une trace chronométrée ; null sinon
  slopeEstimated: boolean;    // true : pente tirée d'un modèle de terrain, pas d'une mesure
  coords: [number, number][]; // [lon, lat]
}

export interface GeoPoint { lat: number; lon: number; ele: number; time?: string }

/** Meilleurs tronçons continus dont la pente moyenne est dans [cible ± tolérance] et la longueur ≥ minimum (sans chevauchement). */
export function findSlopeSegments(
  pts: GeoPoint[],
  c: SearchCriteria,
  meta: { title: string; source: FoundSegment['source']; activityId?: string; slopeEstimated: boolean },
  max = 3
): FoundSegment[] {
  if (pts.length < 3) return [];
  const cum = cumulativeM(pts);
  const totalM = cum[cum.length - 1];
  if (totalM < c.minLengthM) return [];
  const { n, es } = elevationGrid(cum, pts.map((p) => p.ele), totalM);
  const minSteps = Math.max(1, Math.ceil(c.minLengthM / RACE.STEP_M));
  const slopeOf = (i: number, j: number) => ((es[j] - es[i]) / ((j - i) * RACE.STEP_M)) * 100;
  const ok = (s: number) => Math.abs(s - c.slopePct) <= c.tolPct;

  const cands: { i: number; j: number; s: number }[] = [];
  for (let i = 0; i + minSteps < n; i++) {
    let j = i + minSteps;
    if (!ok(slopeOf(i, j))) continue;
    while (j + 1 < n && ok(slopeOf(i, j + 1))) j++; // plus long tronçon encore dans la tolérance
    cands.push({ i, j, s: slopeOf(i, j) });
  }
  cands.sort((a, b) => Math.abs(a.s - c.slopePct) - Math.abs(b.s - c.slopePct) || (b.j - b.i) - (a.j - a.i));

  const taken: { i: number; j: number }[] = [];
  const out: FoundSegment[] = [];
  for (const k of cands) {
    if (out.length >= max) break;
    if (taken.some((t) => k.i < t.j && t.i < k.j)) continue;
    taken.push(k);
    const aM = k.i * RACE.STEP_M, bM = Math.min(totalM, k.j * RACE.STEP_M);
    let gain = 0;
    for (let x = k.i; x < k.j; x++) if (es[x + 1] > es[x]) gain += es[x + 1] - es[x];
    const inside = pts.map((p, idx) => ({ p, d: cum[idx] })).filter((q) => q.d >= aM && q.d <= bM);
    const t0 = inside[0]?.p.time ? Date.parse(inside[0].p.time) : NaN;
    const t1 = inside.length ? Date.parse(inside[inside.length - 1].p.time ?? '') : NaN;
    out.push({
      ...meta,
      startKm: Math.round(aM / 10) / 100,
      endKm: Math.round(bM / 10) / 100,
      lengthM: Math.round(bM - aM),
      avgSlopePct: Math.round(slopeOf(k.i, k.j) * 10) / 10,
      gainM: Math.round(gain),
      durationSec: Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0 ? Math.round((t1 - t0) / 1000) : null,
      coords: inside.map((q) => [q.p.lon, q.p.lat] as [number, number])
    });
  }
  return out;
}

/** Recherche dans les traces de l'utilisateur ; renvoie aussi le nombre de traces inutilisables (altitudes absentes). */
export function searchOwnTracks(
  acts: { id: string; title: string; date: string; points: GeoPoint[] }[],
  c: SearchCriteria
): { found: FoundSegment[]; unusable: number } {
  const found: FoundSegment[] = [];
  let unusable = 0;
  for (const a of acts) {
    const eles = a.points.map((p) => p.ele);
    if (a.points.length < 3 || Math.max(...eles) - Math.min(...eles) < 1) { unusable++; continue; }
    found.push(...findSlopeSegments(a.points, c, { title: `${a.title} (${a.date.slice(0, 10)})`, source: 'trace', activityId: a.id, slopeEstimated: false }, 1));
  }
  found.sort((x, y) => Math.abs(x.avgSlopePct - c.slopePct) - Math.abs(y.avgSlopePct - c.slopePct) || y.lengthM - x.lengthM);
  return { found, unusable };
}

// --- OpenStreetMap (Overpass) ---------------------------------------------------------------------------------------

export interface OsmWay { id: number; name?: string; kind: string; geometry: { lat: number; lon: number }[] }

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

/** Un seul appel, déclenché par l'utilisateur : coordonnées du centre et rayon envoyés à Overpass. Erreurs explicites. */
export async function fetchOsmTrails(
  lat: number, lon: number, radiusM: number,
  fetchFn: typeof fetch = fetch, timeoutMs = 25000
): Promise<OsmWay[]> {
  const q = `[out:json][timeout:20];way(around:${Math.round(radiusM)},${lat.toFixed(5)},${lon.toFixed(5)})["highway"~"^(path|track|bridleway)$"];out geom 200;`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: q }), signal: ctl.signal });
    if (res.status === 429 || res.status === 504) throw new Error('Le serveur OpenStreetMap est surchargé. Réessayez dans une minute.');
    if (!res.ok) throw new Error(`Le serveur OpenStreetMap a répondu ${res.status}.`);
    const json = await res.json();
    return (json.elements ?? [])
      .filter((e: any) => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length >= 2)
      .map((e: any) => ({ id: e.id, name: e.tags?.name, kind: e.tags?.highway ?? 'path', geometry: e.geometry.map((g: any) => ({ lat: g.lat, lon: g.lon })) }));
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Pas de réponse du serveur OpenStreetMap (délai dépassé).');
    if (e instanceof TypeError) throw new Error('Réseau indisponible : impossible de joindre OpenStreetMap.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Points tous les `stepM` mètres le long d'un tracé (les sommets d'origine d'OSM sont parfois espacés de 100 m). */
export function densify(geom: { lat: number; lon: number }[], stepM = RACE.STEP_M): { lat: number; lon: number }[] {
  const cum = cumulativeM(geom);
  const total = cum[cum.length - 1];
  const out: { lat: number; lon: number }[] = [];
  for (let d = 0, j = 0; d <= total; d += stepM) {
    while (j < geom.length - 2 && cum[j + 1] < d) j++;
    const span = cum[j + 1] - cum[j], t = span > 0 ? (d - cum[j]) / span : 0;
    out.push({ lat: geom[j].lat + (geom[j + 1].lat - geom[j].lat) * t, lon: geom[j].lon + (geom[j + 1].lon - geom[j].lon) * t });
  }
  return out;
}

/** Tronçons OSM satisfaisant le critère. `getEle` donne l'altitude du modèle de terrain (null si pas encore chargée) :
 *  un sentier dont une altitude manque est compté dans `noElevation`, jamais deviné. */
export function searchOsmTrails(
  ways: OsmWay[], getEle: (lat: number, lon: number) => number | null, c: SearchCriteria
): { found: FoundSegment[]; noElevation: number } {
  const found: FoundSegment[] = [];
  let noElevation = 0;
  for (const w of ways) {
    const dense = densify(w.geometry);
    const withEle: GeoPoint[] = [];
    for (const p of dense) {
      const e = getEle(p.lat, p.lon);
      if (e === null || !Number.isFinite(e)) break;
      withEle.push({ ...p, ele: e });
    }
    if (withEle.length < dense.length || withEle.length < 3) { noElevation++; continue; }
    const forward = findSlopeSegments(withEle, c, { title: w.name ? `Sentier « ${w.name} » (OSM)` : `Sentier OSM n°${w.id}`, source: 'osm', slopeEstimated: true }, 1);
    // dans le sens inverse, une descente à -15 % est une montée à +15 % : on teste aussi le tracé retourné
    const backward = forward.length ? [] : findSlopeSegments([...withEle].reverse(), c, { title: w.name ? `Sentier « ${w.name} » (OSM)` : `Sentier OSM n°${w.id}`, source: 'osm', slopeEstimated: true }, 1);
    found.push(...forward, ...backward);
  }
  found.sort((x, y) => Math.abs(x.avgSlopePct - c.slopePct) - Math.abs(y.avgSlopePct - c.slopePct) || y.lengthM - x.lengthM);
  return { found: found.slice(0, 8), noElevation };
}
