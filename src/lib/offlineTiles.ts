// Cartes hors ligne : l'utilisateur enregistre, pour UN parcours, les tuiles IGN d'un couloir autour du tracé (Cache API de l'appareil).
// Limites volontaires : tuiles de l'IGN seulement (les CGU de la Géoplateforme ne limitent pas le WMTS et ne parlent pas du stockage
// local ; elles interdisent de nuire au service), téléchargement lancé par l'utilisateur, 4 requêtes en parallèle, 3 000 tuiles au plus.
import { resample, type LonLat } from './routePlanner';

const CACHE_PREFIX = 'altyo-tiles-';
/** Un cache par zone : l'effacer est un simple `caches.delete`, sans toucher aux tuiles des autres zones. */
export const cacheName = (zoneId: string) => `${CACHE_PREFIX}${zoneId}`;
export const SCHEME = 'altyo-tile';
export const MAX_TILES = 3000;
export const AVG_TILE_KB = 35; // ordre de grandeur pour annoncer la taille (plan et photo IGN)
const ZONES_KEY = 'altyo.offline.v1';

export interface Tile { z: number; x: number; y: number }
export const tileOf = (lon: number, lat: number, z: number): Tile => {
  const n = 2 ** z, rad = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { z, x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
};

/**
 * Tuiles d'un couloir autour du tracé, du zoom `zmin` à `zmax` (aux grands zooms, la tuile voisine aussi : environ 1 km de chaque côté).
 * Si le total dépasse `cap`, le zoom maximal baisse jusqu'à tenir ; `zmax` renvoyé est celui retenu.
 */
export function planTiles(line: LonLat[], zmin: number, zmax: number, cap = MAX_TILES): { tiles: Tile[]; zmax: number } {
  const pts = resample(line, 120);
  const byZoom = new Map<number, Map<string, Tile>>();
  for (let z = zmin; z <= zmax; z++) {
    const m = new Map<string, Tile>();
    const r = z >= 15 ? 1 : 0;
    for (const [lon, lat] of pts) {
      const t = tileOf(lon, lat, z);
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        const n = 2 ** z, x = t.x + dx, y = t.y + dy;
        if (x >= 0 && y >= 0 && x < n && y < n) m.set(`${z}/${x}/${y}`, { z, x, y });
      }
    }
    byZoom.set(z, m);
  }
  let top = zmax, total = 0;
  for (let z = zmin; z <= zmax; z++) total += byZoom.get(z)!.size;
  while (total > cap && top > zmin) { total -= byZoom.get(top)!.size; top--; }
  const tiles: Tile[] = [];
  for (let z = zmin; z <= top; z++) tiles.push(...byZoom.get(z)!.values());
  return { tiles, zmax: top };
}

export const tileUrl = (template: string, t: Tile) => template.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y));
export const wrapUrl = (url: string) => `${SCHEME}://${url}`;

/** Lit la tuile dans l'appareil, sinon sur le réseau (protocole MapLibre `altyo-tile://<url>`). */
export async function tileHandler(params: { url: string }, abort?: AbortController): Promise<{ data: ArrayBuffer }> {
  const url = params.url.slice(SCHEME.length + 3);
  try {
    const hit = await caches.match(url); // cherche dans toutes les zones enregistrées
    if (hit) return { data: await hit.arrayBuffer() };
  } catch { /* cache indisponible : on passe par le réseau */ }
  const res = await fetch(url, { signal: abort?.signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { data: await res.arrayBuffer() };
}

export interface Zone { id: string; guideId: string; guideName: string; layer: string; tiles: number; bytes: number; zmax: number; date: string }
export const loadZones = (): Zone[] => { try { const v = JSON.parse(localStorage.getItem(ZONES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const saveZones = (z: Zone[]) => { try { localStorage.setItem(ZONES_KEY, JSON.stringify(z)); } catch { /* non conservé */ } };

export interface DownloadResult { ok: number; failed: number; bytes: number; cancelled: boolean }
/** Télécharge les tuiles (4 en parallèle) dans le cache de l'appareil. Une tuile en échec est comptée, pas devinée. */
export async function downloadTiles(zoneId: string, urls: string[], onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<DownloadResult> {
  const cache = await caches.open(cacheName(zoneId));
  let next = 0, done = 0, ok = 0, failed = 0, bytes = 0;
  const worker = async () => {
    while (!signal.aborted) {
      const i = next++;
      if (i >= urls.length) return;
      try {
        const res = await fetch(urls[i], { signal });
        if (!res.ok) throw new Error(String(res.status));
        const buf = await res.arrayBuffer();
        await cache.put(urls[i], new Response(buf, { headers: { 'content-type': res.headers.get('content-type') ?? 'image/png' } }));
        ok++; bytes += buf.byteLength;
      } catch { if (!signal.aborted) failed++; }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { ok, failed, bytes, cancelled: signal.aborted };
}

export function rememberZone(z: Zone) { saveZones([...loadZones().filter((x) => x.id !== z.id), z]); }

/** Efface une zone et ses tuiles. */
export async function forgetZone(id: string): Promise<void> {
  try { await caches.delete(cacheName(id)); } catch { /* déjà absent */ }
  saveZones(loadZones().filter((x) => x.id !== id));
}
