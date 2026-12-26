// Barre d'état unique des écrans carte : GPS, réseau, carte hors ligne là où l'on est. Pur et testé.
// Le fond indisponible garde sa bannière (elle explique quoi faire) : pas de pastille en double.
import { useEffect, useState } from 'react';
import { loadZones, zoneContains, type Zone } from './offlineTiles';

export type Tone = 'ok' | 'warn' | 'bad' | 'info';
export interface Chip { key: string; text: string; tone: Tone }
export type GpsState = 'off' | 'searching' | 'error' | { accuracyM: number | null };
export type Coverage = 'here' | 'outside' | 'none';

/** Couverture hors ligne à cet endroit : une zone enregistrée la contient, hors de toute zone, ou aucune zone. */
export function coverageAt(zones: Zone[], lon: number, lat: number): Coverage {
  if (!zones.length) return 'none';
  return zones.some((z) => zoneContains(z, lon, lat)) ? 'here' : 'outside';
}

/** Ce fond est-il enregistré ici ? Alors seules des tuiles du pourtour manquent : pas de message « fond indisponible ». */
export const baseSavedAt = (label: string, c: { lng: number; lat: number }) => coverageAt(loadZones().filter((z) => z.layer.startsWith(label)), c.lng, c.lat) === 'here';

export function statusChips(o: { online: boolean; gps: GpsState; coverage?: Coverage | null }): Chip[] {
  const out: Chip[] = [];
  if (o.gps === 'searching') out.push({ key: 'gps', text: 'GPS : recherche…', tone: 'warn' });
  else if (o.gps === 'error') out.push({ key: 'gps', text: 'GPS indisponible', tone: 'bad' });
  else if (o.gps !== 'off') {
    const a = o.gps.accuracyM;
    if (a === null) out.push({ key: 'gps', text: 'GPS actif', tone: 'info' });
    else out.push({ key: 'gps', text: `GPS ±${Math.round(a)} m${a > 50 ? ' (imprécis)' : ''}`, tone: a <= 20 ? 'ok' : a <= 50 ? 'warn' : 'bad' });
  }
  if (!o.online) out.push({ key: 'net', text: 'Hors ligne', tone: 'warn' });
  if (o.coverage === 'here') out.push({ key: 'cov', text: 'Carte enregistrée ici', tone: 'ok' });
  else if (!o.online && o.coverage === 'outside') out.push({ key: 'cov', text: 'Carte non enregistrée ici', tone: 'bad' });
  else if (!o.online && o.coverage === 'none') out.push({ key: 'cov', text: 'Aucune carte hors ligne', tone: 'bad' });
  return out;
}

/** Réseau de l'appareil (événements online / offline). */
export function useOnline(): boolean {
  const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return on;
}
