// Bulletin d'estimation du risque d'avalanche (BRA) de Météo-France, API « DonneesPubliquesBRA ».
// Le massif est trouvé à partir de la position (contours fournis par /liste-massifs) ; le bulletin XML est réduit
// aux éléments affichés, sans rien interpréter : niveau de risque tel que publié, pentes, résumé, dates.
// Testé par bera.test.mjs.

export const BRA_API = 'https://public-api.meteofrance.fr/public/DPBRA/v1';

type Ring = number[][];
/** Point dans un polygone (règle pair-impair), anneaux intérieurs compris. */
function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolygon = (lon: number, lat: number, poly: Ring[]) => inRing(lon, lat, poly[0]) && !poly.slice(1).some((h) => inRing(lon, lat, h));

/** Massif contenant la position, d'après la liste GeoJSON des massifs ; null hors des massifs couverts. */
export function findMassif(geo: any, lat: number, lon: number): { id: number; name: string } | null {
  for (const f of geo?.features ?? []) {
    const g = f.geometry;
    const polys: Ring[][] = g?.type === 'MultiPolygon' ? g.coordinates : g?.type === 'Polygon' ? [g.coordinates] : [];
    if (polys.some((p) => inPolygon(lon, lat, p))) return { id: Number(f.properties.code), name: String(f.properties.title) };
  }
  return null;
}

const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(lt|gt|amp|quot|apos);/g, (_, e) => ENT[e]);
const attr = (xml: string, tag: string, name: string) => decode(xml.match(new RegExp(`<${tag}\\b[^>]*\\b${name}="([^"]*)"`))?.[1] ?? '');
const cdata = (xml: string, tag: string) => (xml.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1] ?? '').trim();
const level = (v: string) => (/^[1-5]$/.test(v) ? Number(v) : null);

export interface Bera {
  massif: string; bulletinDate: string; validUntil: string;
  riskMax: number | null; risk1: number | null; risk2: number | null; altitude: string; loc1: string; loc2: string;
  riskJ2: number | null; dateJ2: string; comment: string; slopes: string[]; summary: string;
}

export function parseBera(xml: string): Bera {
  const slopes = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].filter((d) => attr(xml, 'PENTE', d) === 'true');
  return {
    massif: attr(xml, 'BULLETINS_NEIGE_AVALANCHE', 'MASSIF'),
    bulletinDate: attr(xml, 'BULLETINS_NEIGE_AVALANCHE', 'DATEBULLETIN'),
    validUntil: attr(xml, 'BULLETINS_NEIGE_AVALANCHE', 'DATEVALIDITE'),
    riskMax: level(attr(xml, 'RISQUE', 'RISQUEMAXI')),
    risk1: level(attr(xml, 'RISQUE', 'RISQUE1')), risk2: level(attr(xml, 'RISQUE', 'RISQUE2')),
    altitude: attr(xml, 'RISQUE', 'ALTITUDE'), loc1: attr(xml, 'RISQUE', 'LOC1'), loc2: attr(xml, 'RISQUE', 'LOC2'),
    riskJ2: level(attr(xml, 'RISQUE', 'RISQUEMAXIJ2')), dateJ2: attr(xml, 'RISQUE', 'DATE_RISQUE_J2'),
    comment: attr(xml, 'RISQUE', 'COMMENTAIRE'),
    slopes,
    summary: cdata(xml, 'RESUME').split(/\s*\n\s*/).filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 600)
  };
}
