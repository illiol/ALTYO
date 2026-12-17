import { poiTypeFromText, type PointOfInterest } from './mapLayers';
import { haversineKm } from './gpxParser';

export const POI_MAX = 300; // au-delà, la carte et la sauvegarde s'alourdissent : l'utilisateur en supprime

/** Points nommés (balises <wpt>) d'un GPX : refuges, ravitaillements, points d'eau… Les traces du fichier sont ignorées. */
export function poisFromGpx(xml: string, fileName: string): PointOfInterest[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Fichier GPX illisible.');
  const today = new Date().toISOString().slice(0, 10);
  const out: PointOfInterest[] = [];
  doc.querySelectorAll('wpt').forEach((el, i) => {
    const lat = Number(el.getAttribute('lat')), lon = Number(el.getAttribute('lon'));
    const name = el.querySelector('name')?.textContent?.trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
    const hint = [el.querySelector('type')?.textContent, el.querySelector('sym')?.textContent, name].join(' ');
    const note = el.querySelector('desc, cmt')?.textContent?.trim();
    out.push({ id: `poi_${Date.now()}_${i}`, name: name.slice(0, 60), type: poiTypeFromText(hint) ?? 'autre', lat, lon, note: note ? note.slice(0, 200) : undefined, source: `Import GPX : ${fileName}`, date: today });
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
