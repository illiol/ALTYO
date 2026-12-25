import { poiTypeFromText, type PointOfInterest } from './mapLayers';
import { haversineKm } from './gpxParser';
import { pluriel } from './pluriel';
import { toIso } from '../domain/planCalendar';

export const POI_MAX = 300; // au-delà, la carte et la sauvegarde s'alourdissent : l'utilisateur en supprime

/** Points (balises <wpt>) d'un GPX : refuges, ravitaillements, points d'eau… Un point sans nom prend sa description, son symbole ou son numéro. */
export function poisFromGpx(xml: string, fileName: string): PointOfInterest[] {
  if (!/<wpt\b/.test(xml)) return [];
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Fichier GPX illisible.');
  const today = toIso();
  const out: PointOfInterest[] = [];
  doc.querySelectorAll('wpt').forEach((el, i) => {
    const lat = parseFloat(el.getAttribute('lat') ?? ''), lon = parseFloat(el.getAttribute('lon') ?? '');
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return; // NaN compris
    const text = (tag: string) => el.querySelector(tag)?.textContent?.trim() || '';
    const note = text('desc') || text('cmt');
    const name = text('name') || note || text('sym') || `Point ${i + 1}`;
    out.push({ id: `poi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name: name.slice(0, 60), type: poiTypeFromText([text('type'), text('sym'), name].join(' ')) ?? 'autre', lat, lon, note: note && note !== name ? note.slice(0, 200) : undefined, source: `Import GPX : ${fileName}`, date: today });
  });
  return out;
}

/** Ajoute les nouveaux points ; un point du même nom à moins de 100 m d'un point existant est ignoré. */
export function mergePois(existing: PointOfInterest[], incoming: PointOfInterest[]): { list: PointOfInterest[]; added: number; skipped: number; full: number } {
  const list = [...existing];
  let added = 0, skipped = 0, full = 0;
  for (const p of incoming) {
    if (list.some((q) => q.name.toLowerCase() === p.name.toLowerCase() && haversineKm(q.lat, q.lon, p.lat, p.lon) < 0.1)) { skipped++; continue; }
    if (list.length >= POI_MAX) { full++; continue; }
    list.push(p); added++;
  }
  return { list, added, skipped, full };
}

/** Bilan d'un import de points, en une phrase. */
export const importedPoisText = (r: { added: number; skipped: number; full: number }) =>
  pluriel(`${r.added} point(s) ajouté(s) à la carte${r.skipped ? `, ${r.skipped} déjà présent(s)` : ''}${r.full ? `, ${r.full} refusé(s) : limite de ${POI_MAX} atteinte` : ''}.`);

/** Un GPX sans trace enregistrée mais avec un itinéraire (<rtept>) : un parcours à suivre, pas une sortie. */
export const isRouteOnlyGpx = (xml: string) => !/<trkpt\b/.test(xml) && (xml.match(/<rtept\b/g)?.length ?? 0) >= 2;
