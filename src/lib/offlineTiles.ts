// Cartes hors ligne : l'utilisateur enregistre, pour UN parcours, les tuiles IGN et le relief d'un couloir autour du tracé (Cache API de l'appareil).
// Limites volontaires : fonds de l'IGN et relief Terrarium (données ouvertes) seulement (les CGU de la Géoplateforme ne limitent pas le WMTS et ne parlent pas du stockage
// local ; elles interdisent de nuire au service), téléchargement lancé par l'utilisateur, 4 requêtes en parallèle, 3 000 tuiles de fond au plus.
import { fetchWithin } from './fetchWithin';
import { DEM_URL, DEM_ZMAX, resample, type LonLat } from './routePlanner';
import { getLocal, setLocal } from './localStore';

const CACHE_PREFIX = 'altyo-tiles-';
/** Un cache par zone : l'effacer est un simple `caches.delete`, sans toucher aux tuiles des autres zones. */
export const cacheName = (zoneId: string) => `${CACHE_PREFIX}${zoneId}`;
export const SCHEME = 'altyo-tile';
export const MAX_TILES = 3000;
export const AVG_TILE_KB = 35; // ordre de grandeur pour annoncer la taille (plan et photo IGN)
const AVG_DEM_KB = 100; // idem, relief de montagne : l'altitude se compresse mal
const DEM_ZMIN = 8;     // vue d'ensemble inclinée : la carte demande aussi des tuiles larges, il en faut très peu
const ZONES_KEY = 'altyo.offline.v1';

export interface Tile { z: number; x: number; y: number }
export const tileOf = (lon: number, lat: number, z: number): Tile => {
  const n = 2 ** z, rad = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { z, x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
};

/**
 * Tuiles d'un couloir autour du tracé, du zoom `zmin` à `zmax` : la tuile traversée et ses voisines à chaque zoom, soit au moins une
 * tuile de chaque côté (430 m au zoom 16 à nos latitudes, le double à chaque zoom en dessous). Sans les voisines, un tracé qui longe un
 * bord de tuile laisse la moitié de l'écran vide.
 * Si le total dépasse `cap`, le zoom maximal baisse jusqu'à tenir ; `zmax` renvoyé est celui retenu.
 */
export function planTiles(line: LonLat[], zmin: number, zmax: number, cap = MAX_TILES): { tiles: Tile[]; zmax: number } {
  const pts = resample(line, 120);
  const byZoom = new Map<number, Map<string, Tile>>();
  for (let z = zmin; z <= zmax; z++) {
    const m = new Map<string, Tile>();
    for (const [lon, lat] of pts) {
      const t = tileOf(lon, lat, z);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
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

/**
 * Tuiles d'un rectangle [ouest, sud, est, nord] (zone libre : ce que montre l'écran), du zoom `zmin` à `zmax`.
 * Le zoom maximal baisse jusqu'à tenir sous `cap` ; `tooBig` si même le zoom `zmin` dépasse (zone à réduire). Comptage avant création : pas d'explosion mémoire.
 */
export function planRect(bbox: [number, number, number, number], zmin: number, zmax: number, cap = MAX_TILES): { tiles: Tile[]; zmax: number; tooBig: boolean } {
  const [w, s, e, n] = bbox;
  const span = (z: number) => { const a = tileOf(w, n, z), b = tileOf(e, s, z); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, count: (b.x - a.x + 1) * (b.y - a.y + 1) }; };
  let top = zmax, total = 0;
  for (let z = zmin; z <= zmax; z++) total += span(z).count;
  while (total > cap && top > zmin) { total -= span(top).count; top--; }
  if (total > cap) return { tiles: [], zmax: zmin, tooBig: true };
  const tiles: Tile[] = [];
  for (let z = zmin; z <= top; z++) { const r = span(z); for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) tiles.push({ z, x, y }); }
  return { tiles, zmax: top, tooBig: false };
}

export const tileUrl = (template: string, t: Tile) => template.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y));
/** Tuiles de relief d'une zone : celles du fond jusqu'au zoom 14, et leurs parentes jusqu'au zoom 8. */
export function reliefTiles(tiles: Tile[]): Tile[] {
  const m = new Map<string, Tile>();
  for (const t of tiles) {
    if (t.z > DEM_ZMAX) continue;
    for (let { z, x, y } = t; z >= DEM_ZMIN && !m.has(`${z}/${x}/${y}`); z--, x >>= 1, y >>= 1) m.set(`${z}/${x}/${y}`, { z, x, y });
  }
  return [...m.values()];
}
/** Adresses à garder pour une zone (fond, couches, puis relief) et taille annoncée. */
export function zoneContent(tiles: Tile[], templates: string[]): { urls: string[]; estMo: number } {
  const base = tiles.flatMap((t) => templates.map((tpl) => tileUrl(tpl, t))), relief = reliefTiles(tiles).map((t) => tileUrl(DEM_URL, t));
  return { urls: [...base, ...relief], estMo: Math.round((base.length * AVG_TILE_KB + relief.length * AVG_DEM_KB) / 1024) };
}
/** Le relief est-il gardé à cet endroit ? C'est le cache qui répond : les zones enregistrées avant le 27/12/2026 n'en ont pas. */
export async function reliefSaved(lon: number, lat: number): Promise<boolean> {
  try { return !!(await caches.match(tileUrl(DEM_URL, tileOf(lon, lat, 12)))); } catch { return false; }
}
export const wrapUrl = (url: string) => `${SCHEME}://${url}`;

/** Lit la tuile dans l'appareil, sinon sur le réseau (protocole MapLibre `altyo-tile://<url>`). */
export async function tileHandler(params: { url: string }, abort?: AbortController): Promise<{ data: ArrayBuffer }> {
  const url = params.url.slice(SCHEME.length + 3);
  try {
    const hit = await caches.match(url); // cherche dans toutes les zones enregistrées
    if (hit) return { data: await hit.arrayBuffer() };
  } catch { /* cache indisponible : on passe par le réseau */ }
  const res = await fetchWithin(20_000, url, { signal: abort?.signal }).catch((e) => {
    // MapLibre tait un abandon : seul le sien doit l'être, un délai dépassé est une vraie erreur
    throw abort?.signal.aborted || e?.name !== 'AbortError' ? e : new Error('Tuile non reçue à temps.');
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { data: await res.arrayBuffer() };
}

/** `planned` : tuiles prévues au dernier téléchargement ; absent sur les zones d'avant la v4.39 (réputées complètes). */
export interface Zone { id: string; guideId: string; guideName: string; layer: string; tiles: number; bytes: number; zmax: number; date: string; planned?: number; bbox?: [number, number, number, number] }
/** Emprise [ouest, sud, est, nord] d'un tracé avec une marge d'environ 1 km (le couloir téléchargé). */
export function bboxOf(line: LonLat[], marginDeg = 0.012): [number, number, number, number] {
  const lons = line.map((p) => p[0]), lats = line.map((p) => p[1]);
  return [Math.min(...lons) - marginDeg, Math.min(...lats) - marginDeg, Math.max(...lons) + marginDeg, Math.max(...lats) + marginDeg];
}
/** Une zone sans emprise (enregistrée avant la v4.40) ne dit rien : elle ne prétend pas couvrir l'endroit. */
export const zoneContains = (z: Zone, lon: number, lat: number) => !!z.bbox && lon >= z.bbox[0] && lon <= z.bbox[2] && lat >= z.bbox[1] && lat <= z.bbox[3];
/** Part des tuiles prévues réellement gardées (0 à 1). */
export const zoneCoverage = (z: Zone) => (z.planned && z.planned > 0 ? Math.min(1, z.tiles / z.planned) : 1);
export const loadZones = (key = ZONES_KEY): Zone[] => { try { const v = JSON.parse(getLocal(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const saveZones = (z: Zone[]) => setLocal(ZONES_KEY, JSON.stringify(z));

export interface DownloadResult { ok: number; failed: number; bytes: number; cancelled: boolean; reused: number }
/**
 * Télécharge les tuiles (4 en parallèle) dans le cache de l'appareil. Une tuile en échec est comptée, pas devinée.
 * Les tuiles déjà gardées ne sont pas retéléchargées : relancer pour la même zone ne fait que compléter (reprise après pause ou échec).
 */
export async function downloadTiles(zoneId: string, urls: string[], onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<DownloadResult> {
  const cache = await caches.open(cacheName(zoneId));
  let next = 0, done = 0, ok = 0, failed = 0, bytes = 0, reused = 0;
  const worker = async () => {
    while (!signal.aborted) {
      const i = next++;
      if (i >= urls.length) return;
      try {
        const hit = await cache.match(urls[i]);
        if (hit) { bytes += (await hit.blob()).size; ok++; reused++; onProgress(++done, urls.length); continue; }
        const res = await fetchWithin(20_000, urls[i], { signal });
        if (!res.ok) throw new Error(String(res.status));
        const buf = await res.arrayBuffer();
        await cache.put(urls[i], new Response(buf, { headers: { 'content-type': res.headers.get('content-type') ?? 'image/png' } }));
        ok++; bytes += buf.byteLength;
      } catch { if (!signal.aborted) failed++; }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { ok, failed, bytes, cancelled: signal.aborted, reused };
}

export function rememberZone(z: Zone) { saveZones([...loadZones().filter((x) => x.id !== z.id), z]); }

/** Efface une zone et ses tuiles. */
export async function forgetZone(id: string): Promise<void> {
  try { await caches.delete(cacheName(id)); } catch { /* déjà absent */ }
  saveZones(loadZones().filter((x) => x.id !== id));
}

export type ZoneCheck = 'ok' | 'partial' | 'missing' | 'unknown';

/**
 * Contrôle une zone dans le cache de l'appareil : nombre de tuiles réellement présentes, et relecture d'un échantillon.
 * La liste des zones (localStorage) peut mentir si le système a vidé le cache : c'est le cache qui fait foi.
 */
export async function verifyZone(z: Zone, sample = 20): Promise<{ cached: number; sampleOk: number; sampled: number } | null> {
  try {
    if (!(await caches.has(cacheName(z.id)))) return { cached: 0, sampleOk: 0, sampled: 0 };
    const cache = await caches.open(cacheName(z.id));
    const keys = await cache.keys();
    const picks = keys.length <= sample ? keys : Array.from({ length: sample }, (_, i) => keys[Math.floor((i * keys.length) / sample)]);
    let ok = 0;
    for (const k of picks) { const r = await cache.match(k); if (r && (await r.blob()).size > 0) ok++; }
    return { cached: keys.length, sampleOk: ok, sampled: picks.length };
  } catch { return null; } // Cache API indisponible : on ne sait pas
}

/** Verdict d'une zone d'après le contrôle ; « unknown » sans contrôle possible. */
export function zoneCheck(z: Zone, v: Awaited<ReturnType<typeof verifyZone>>): ZoneCheck {
  if (!v) return 'unknown';
  if (v.cached === 0) return 'missing';
  if (v.sampleOk < v.sampled || v.cached < (z.planned ?? z.tiles)) return 'partial';
  return 'ok';
}

/** Recale la liste des zones sur le contenu réel du cache (tuiles perdues → zone partielle) et rend le verdict de chacune. */
export async function reconcileZones(): Promise<{ zones: Zone[]; checks: Record<string, ZoneCheck> }> {
  const checks: Record<string, ZoneCheck> = {};
  for (const z of loadZones()) {
    const v = await verifyZone(z);
    checks[z.id] = zoneCheck(z, v);
    if (v && v.cached !== z.tiles) rememberZone({ ...z, tiles: v.cached, bytes: z.tiles > 0 ? Math.round((z.bytes * v.cached) / z.tiles) : 0, planned: z.planned ?? z.tiles });
  }
  return { zones: loadZones(), checks };
}

/** Octets libres estimés par le navigateur ; null si inconnu. */
export async function storageFreeBytes(): Promise<number | null> {
  try { const e = await navigator.storage?.estimate?.(); return e && e.quota != null && e.usage != null ? Math.max(0, e.quota - e.usage) : null; } catch { return null; }
}
