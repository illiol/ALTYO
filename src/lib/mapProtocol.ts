// Protocole « altyo-tile:// » : toutes les tuiles (fonds IGN, relief DEM, couches) passent par le cache hors ligne d'ALTYO
// (voir offlineTiles.ts) avant le réseau. Sans addProtocol (tests, vieux moteur), les URL restent directes.
import maplibregl from 'maplibre-gl';
import { SCHEME, tileHandler, wrapUrl } from './offlineTiles';

let on = false;
export function ensureTileProtocol(): boolean {
  if (on) return true;
  const m = maplibregl as unknown as { addProtocol?: (s: string, h: unknown) => void };
  if (typeof m.addProtocol !== 'function') return false;
  try { m.addProtocol(SCHEME, tileHandler); on = true; } catch { /* déjà enregistré ou refusé : URL directes */ }
  return on;
}
export const tileSrc = (url: string): string => (on ? wrapUrl(url) : url);
