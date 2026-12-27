// Parcours de guidage : un GPX importé (Komoot, Visorando, IGN…) affiché en pointillés sur la carte.
// Il reste sur l'appareil (espace de travail et sauvegarde JSON). Rien n'est inventé : sans altitudes, le dénivelé est « indisponible ».
// Testé par src/tests/guide.test.ts.
import { analyseRoute, parseRouteGpx, type RoutePoint } from '../domain/targetRace';
import { toIso } from '../domain/planCalendar';
import { M_LAT, buildRouteIndex, distM } from './guideNav';

export interface GuideRoute {
  id: string;
  name: string;
  addedAt: string;           // AAAA-MM-JJ
  distanceKm: number;
  gainM: number | null;
  /** Descente cumulée et profil d'altitude (km depuis le départ) : absents des parcours enregistrés avant la v4.29. */
  lossM?: number | null;
  profile?: { km: number; ele: number }[] | null;
  line: [number, number][];  // [longitude, latitude], au plus 800 points
}

export const GUIDE_MAX = 10; // au-delà, l'utilisateur en supprime un (le stockage reste léger)

export const GUIDE_ACCEPT = '.gpx,.kml,.tcx,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/geo+json,application/json,text/xml';

const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : null; };
const toPoint = (lon: unknown, lat: unknown, ele?: unknown): RoutePoint | null => {
  const la = num(lat), lo = num(lon);
  return la === null || lo === null || Math.abs(la) > 90 || Math.abs(lo) > 180 ? null : { lat: la, lon: lo, ele: num(ele) };
};

/** GeoJSON : lignes (LineString, MultiLineString) de toute Feature ou collection, mises bout à bout. Les points isolés sont ignorés. */
function parseGeoJson(text: string) {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('Fichier GeoJSON invalide ou corrompu.'); }
  const lines: any[][] = [];
  let name = '';
  const walk = (o: any) => {
    if (!o || typeof o !== 'object') return;
    if (!name && typeof o.properties?.name === 'string') name = o.properties.name;
    if (o.type === 'FeatureCollection') o.features?.forEach(walk);
    else if (o.type === 'Feature') walk(o.geometry);
    else if (o.type === 'GeometryCollection') o.geometries?.forEach(walk);
    else if (o.type === 'LineString') lines.push(o.coordinates);
    else if (o.type === 'MultiLineString') o.coordinates?.forEach((c: any[]) => lines.push(c));
  };
  walk(j);
  const points = lines.flat().map((c) => toPoint(c?.[0], c?.[1], c?.[2])).filter((p): p is RoutePoint => p !== null);
  if (points.length < 2) throw new Error('Le fichier GeoJSON ne contient aucune ligne (LineString).');
  return { name: name || 'Course cible', points, waypoints: [] };
}

/** KML (Google Earth, Komoot, Gaia…) : coordonnées des LineString et des gx:Track. */
function parseKml(text: string) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Fichier KML invalide ou corrompu.');
  const points: RoutePoint[] = [];
  for (const el of Array.from(doc.getElementsByTagName('coordinates'))) {
    if (el.parentElement?.localName !== 'LineString') continue;
    for (const t of (el.textContent ?? '').trim().split(/\s+/)) { const [lo, la, e] = t.split(','); const p = toPoint(lo, la, e); if (p) points.push(p); }
  }
  if (points.length < 2) for (const el of Array.from(doc.getElementsByTagName('gx:coord'))) { const [lo, la, e] = (el.textContent ?? '').trim().split(/\s+/); const p = toPoint(lo, la, e); if (p) points.push(p); }
  if (points.length < 2) throw new Error('Le fichier KML ne contient aucun tracé (LineString).');
  return { name: doc.querySelector('Placemark > name')?.textContent?.trim() || doc.querySelector('Document > name')?.textContent?.trim() || 'Course cible', points, waypoints: [] };
}

/** TCX (parcours Garmin) : les Trackpoint avec position. */
function parseTcx(text: string) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Fichier TCX invalide ou corrompu.');
  const points = Array.from(doc.getElementsByTagName('Trackpoint')).map((t) =>
    toPoint(t.getElementsByTagName('LongitudeDegrees')[0]?.textContent, t.getElementsByTagName('LatitudeDegrees')[0]?.textContent, t.getElementsByTagName('AltitudeMeters')[0]?.textContent)
  ).filter((p): p is RoutePoint => p !== null);
  if (points.length < 2) throw new Error('Le fichier TCX ne contient pas de trace (moins de 2 points).');
  return { name: doc.querySelector('Course > Name, Activity > Id')?.textContent?.trim() || 'Course cible', points, waypoints: [] };
}

/** Détecte le format d'après le contenu (le nom du fichier ne fait pas foi : les appareils le changent). */
export function parseRouteFile(text: string) {
  const t = text.trimStart();
  if (t.startsWith('{') || t.startsWith('[')) return parseGeoJson(t);
  if (/<kml[\s>]/i.test(t.slice(0, 2000))) return parseKml(t);
  if (/<TrainingCenterDatabase[\s>]/.test(t.slice(0, 2000))) return parseTcx(t);
  return parseRouteGpx(t);
}

/** Lecture d'un fichier de parcours (GPX, KML, TCX, GeoJSON) : lève une erreur lisible si le fichier est invalide ou sans tracé. */
export function buildGuide(xml: string, now = new Date()): GuideRoute {
  const route = parseRouteFile(xml);
  const r = analyseRoute(route);
  return {
    id: `guide_${now.getTime()}`,
    // le lecteur de GPX nomme « Course cible » un fichier sans nom
    name: !r.name?.trim() || r.name === 'Course cible' ? 'Parcours sans nom' : r.name.trim(),
    addedAt: toIso(now),
    distanceKm: r.distanceKm,
    gainM: r.gainM,
    lossM: r.lossM,
    profile: r.profile,
    line: r.line
  };
}

export function addGuide(list: GuideRoute[], g: GuideRoute): { list: GuideRoute[]; error?: string } {
  if (list.length >= GUIDE_MAX) return { list, error: `${GUIDE_MAX} parcours au maximum : supprimes-en un d’abord.` };
  return { list: [...list, g] };
}

/** Refaire une de mes sorties : sa trace devient un parcours à suivre. */
export function guideFromActivity(a: { title: string; points: { lat: number; lon: number; ele?: number | null }[]; distanceKm: number; elevationGainM?: number | null }, now = new Date()): GuideRoute {
  if (a.points.length < 2) throw new Error('Cette sortie n’a pas de trace GPS.');
  const step = Math.max(1, Math.ceil(a.points.length / 800));
  const line = a.points.filter((_, i) => i % step === 0 || i === a.points.length - 1).map((p) => [Math.round(p.lon * 1e6) / 1e6, Math.round(p.lat * 1e6) / 1e6] as [number, number]);
  // Profil recalculé comme pour un fichier importé (même lissage) ; sans altitudes, il reste absent
  const r = analyseRoute({ name: 'sortie', points: a.points.map((p) => ({ lat: p.lat, lon: p.lon, ele: p.ele ?? null })), waypoints: [] });
  return { id: `guide_${now.getTime()}`, name: a.title?.trim() || 'Sortie sans titre', addedAt: toIso(now), distanceKm: Math.round(a.distanceKm * 100) / 100, gainM: a.elevationGainM || r.gainM, lossM: r.lossM, profile: r.profile, line };
}

const REVERSED = ' (sens inverse)';
/** Même parcours dans l'autre sens : départ et arrivée, montée et descente, profil. Deux fois de suite rend l'original ; l'identifiant reste, donc les cartes hors ligne aussi. */
export function reverseGuide(g: GuideRoute): GuideRoute {
  const end = g.profile?.length ? g.profile[g.profile.length - 1].km : 0;
  return {
    ...g,
    name: g.name.endsWith(REVERSED) ? g.name.slice(0, -REVERSED.length) : g.name + REVERSED,
    line: [...g.line].reverse(),
    gainM: g.lossM ?? null,
    lossM: g.gainM,
    profile: g.profile && [...g.profile].reverse().map((p) => ({ km: Math.round((end - p.km) * 1000) / 1000, ele: p.ele }))
  };
}

const SAME_PLACE_M = 8;
/** Chemin utile du départ à la position : quand on repasse au même endroit (impasse, demi-tour, boucle), le détour est retiré. */
function withoutDetours<T extends { lat: number; lon: number }>(pts: T[]): T[] {
  const out: T[] = [], cum: number[] = [];
  for (const p of pts) {
    const last = out[out.length - 1], here = last ? cum[cum.length - 1] + distM(last.lat, last.lon, p.lat, p.lon) : 0;
    // 50 m de chemin entre les deux passages : les points voisins d'une marche lente ne sont pas un retour
    const i = out.findIndex((q, k) => here - cum[k] > 50 && Math.abs(q.lat - p.lat) * M_LAT < SAME_PLACE_M && distM(q.lat, q.lon, p.lat, p.lon) < SAME_PLACE_M);
    if (i >= 0) { out.length = i + 1; cum.length = i + 1; continue; }
    out.push(p); cum.push(here);
  }
  return out;
}

/** Retour au départ par le chemin déjà parcouru, sans refaire les détours. Parcours temporaire : il n'est pas ajouté à la liste. */
export function backToStart(walked: { lat: number; lon: number; ele?: number | null }[], now = new Date()): GuideRoute {
  const g = guideFromActivity({ title: '', points: withoutDetours(walked), distanceKm: 0 }, now);
  return { ...reverseGuide(g), name: 'Retour au départ', distanceKm: Math.round(buildRouteIndex(g.line).totalM / 10) / 100 };
}
