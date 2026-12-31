// Eau, refuges et abris le long d'un parcours, d'après OpenStreetMap (Overpass). Chargés sur demande seulement : le tracé simplifié part au
// serveur, et l'écran le dit avant. Ils deviennent des points de la carte, lisibles ensuite sans réseau. Testé par src/tests/usefulPoints.test.ts.
import { fetchWithin } from './fetchWithin';
import { distM } from './guideNav';
import type { PointOfInterest } from './mapLayers';
import { OVERPASS_URL, overpassError } from './summits';

export const OSM = 'OpenStreetMap';
export const USEFUL = { RADIUS_M: 300, MAX: 40, LINE_POINTS: 80 };

const WATER = '["amenity"="drinking_water"]', TAP = '["man_made"="water_tap"]["drinking_water"!="no"]', SPRING = '["natural"="spring"]["drinking_water"!="no"]';
const HUT = '["tourism"~"^(alpine_hut|wilderness_hut)$"]', SHELTER = '["amenity"="shelter"]["shelter_type"!~"^(public_transport|picnic_shelter|gazebo)$"]';

/** Tracé envoyé : 80 points au plus, arrondis à 10 m environ. */
export function usefulQuery(line: [number, number][]): string {
  const step = Math.max(1, Math.ceil(line.length / USEFUL.LINE_POINTS));
  const around = `(around:${USEFUL.RADIUS_M},${line.filter((_, i) => i % step === 0 || i === line.length - 1).map(([lon, lat]) => `${lat.toFixed(4)},${lon.toFixed(4)}`).join(',')})`;
  return `[out:json][timeout:25];(${[WATER, TAP, SPRING, HUT, SHELTER].map((f) => `nwr${f}${around};`).join('')});out center meta 300;`;
}

const nameOf = (t: Record<string, string>): string => {
  if (t.amenity === 'drinking_water') return t.name || 'Eau potable';
  if (t.man_made === 'water_tap') return `${t.name || 'Robinet'}${t.drinking_water === 'yes' ? '' : ', potabilité inconnue'}`;
  if (t.natural === 'spring') return `${t.name || 'Source'}${t.drinking_water === 'yes' ? '' : ', eau non contrôlée'}`;
  if (t.tourism === 'alpine_hut') return t.name || 'Refuge';
  if (t.tourism === 'wilderness_hut') return `${t.name || 'Cabane'}, non gardée`;
  return t.name ? `Abri ${t.name}`.replace(/^Abri abri/i, 'Abri') : 'Abri';
};

/** Réponse d'Overpass → points de la carte, les plus proches du tracé d'abord. `date` : dernière modification de la fiche dans OpenStreetMap. */
export function parseUseful(json: any, line: [number, number][]): PointOfInterest[] {
  const seen = new Set<string>();
  return (json?.elements ?? []).flatMap((e: any) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, t = e.tags;
    if (!t || !Number.isFinite(lat) || !Number.isFinite(lon) || /^(no|private)$/.test(t.access ?? '') || seen.has(`${e.type}${e.id}`)) return [];
    seen.add(`${e.type}${e.id}`);
    const water = t.amenity === 'drinking_water' || t.man_made === 'water_tap' || t.natural === 'spring', date = String(t.check_date ?? e.timestamp ?? '').slice(0, 10);
    const note = [t.seasonal === 'yes' && 'Saisonnier', t.opening_hours && `Ouverture : ${t.opening_hours}`, t.phone && `Tél. ${t.phone}`].filter(Boolean).join('. ');
    const p: PointOfInterest = { id: `osm_${e.type}_${e.id}`, name: nameOf(t).slice(0, 60), type: water ? 'eau' : 'refuge', lat, lon, source: OSM, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null, ...(note ? { note: note.slice(0, 200) } : {}) };
    return [{ p, d: Math.min(...line.map(([x, y]) => distM(lat, lon, y, x))) }];
  }).sort((a: { d: number }, b: { d: number }) => a.d - b.d).slice(0, USEFUL.MAX).map((x: { p: PointOfInterest }) => x.p);
}

export async function loadUseful(line: [number, number][], fetchFn: typeof fetch = fetch): Promise<PointOfInterest[]> {
  const res = await fetchWithin(35_000, OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: usefulQuery(line) }) }, fetchFn);
  overpassError(res);
  return parseUseful(await res.json(), line);
}

/** Remplace les points OpenStreetMap déjà connus par leur version fraîche ; les points saisis à la main ne bougent pas. */
export const refreshUseful = (all: PointOfInterest[], found: PointOfInterest[]) => { const ids = new Set(found.map((p) => p.id)); return [...all.filter((p) => !ids.has(p.id)), ...found]; };
