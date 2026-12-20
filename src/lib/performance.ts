// Tests de terrain pour calculer sa VMA, son allure de seuil et sa FTP, et repères d'allure ou de puissance par zone.
// Formules classiques et indicatives : test de 6 min (VMA ≈ distance en m / 100 en km/h), test de 30 min (allure et
// fréquence cardiaque de seuil, protocole de Friel : FC moyenne des 20 dernières minutes), test de 20 min (FTP = 95 % de la
// puissance moyenne, Coggan). Une valeur hors plage vraisemblable est refusée au lieu d'être calculée.
// Testé par src/tests/performance.test.ts.
import type { SportId } from '../types/altyo';

const num = (s: string | number) => (typeof s === 'number' ? s : s.trim() === '' ? NaN : Number(s.replace(',', '.')));
type Res<T> = { ok: true; value: T } | { ok: false; error: string };

export function vmaFromSixMin(distanceM: string | number): Res<{ vmaKmh: number }> {
  const d = num(distanceM);
  if (!(d >= 800 && d <= 2600)) return { ok: false, error: 'Distance parcourue en 6 minutes : entre 800 et 2600 m.' };
  return { ok: true, value: { vmaKmh: Math.round((d / 100) * 10) / 10 } };
}

export function thresholdFromThirtyMin(distanceM: string | number, avgHrLast20?: string | number): Res<{ paceSecKm: number; hr?: number }> {
  const d = num(distanceM);
  if (!(d >= 3000 && d <= 11000)) return { ok: false, error: 'Distance parcourue en 30 minutes : entre 3000 et 11000 m.' };
  const hrRaw = avgHrLast20 === undefined ? NaN : num(avgHrLast20);
  if (!Number.isNaN(hrRaw) && !(hrRaw >= 90 && hrRaw <= 220)) return { ok: false, error: 'Fréquence cardiaque moyenne : entre 90 et 220 bpm.' };
  return { ok: true, value: { paceSecKm: Math.round(1800 / (d / 1000)), hr: Number.isNaN(hrRaw) ? undefined : Math.round(hrRaw) } };
}

export function ftpFromTwentyMin(avgPowerW: string | number): Res<{ ftpWatts: number }> {
  const p = num(avgPowerW);
  if (!(p >= 60 && p <= 600)) return { ok: false, error: 'Puissance moyenne sur 20 minutes : entre 60 et 600 W.' };
  return { ok: true, value: { ftpWatts: Math.round(p * 0.95) } };
}

export const paceFmt = (secPerKm: number) => `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, '0')}`.replace(/^(\d+):60$/, (_m, a) => `${Number(a) + 1}:00`);

/** Allure de footing de référence pour convertir distance et durée (min/km) ; absent pour les sports sans distance. */
export function paceMinPerKm(sport: SportId): number | undefined {
  if (sport === 'running' || sport === 'trail') return 6.2;
  if (sport === 'road_cycling' || sport === 'gravel') return 2.4;
  return undefined;
}

type Zone = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
export const RUN_PCT_VMA: Record<Zone, [number, number]> = { Z1: [0.5, 0.6], Z2: [0.6, 0.72], Z3: [0.72, 0.82], Z4: [0.82, 0.92], Z5: [0.95, 1.05] };
export const BIKE_PCT_FTP: Record<Zone, [number, number]> = { Z1: [0.4, 0.55], Z2: [0.56, 0.75], Z3: [0.76, 0.9], Z4: [0.91, 1.05], Z5: [1.06, 1.2] };

export interface Refs { vmaKmh?: number; ftpWatts?: number; thresholdPaceSecKm?: number }

/** Repère indicatif pour une séance : allure (course) ou puissance (vélo). null si la référence manque : rien n'est inventé. */
export function zoneTarget(sport: SportId, zone: Zone, refs: Refs): string | null {
  if (sport === 'running' || sport === 'trail') {
    const flat = sport === 'trail' ? ' sur le plat (en côte, guidez-vous à l’effort)' : '';
    if (zone === 'Z4' && refs.thresholdPaceSecKm) {
      return `Allure cible : ${paceFmt(refs.thresholdPaceSecKm * 0.98)} à ${paceFmt(refs.thresholdPaceSecKm * 1.04)} /km, autour de votre allure de seuil${flat}.`;
    }
    if (!refs.vmaKmh) return null;
    const [lo, hi] = RUN_PCT_VMA[zone];
    return `Allure cible : ${paceFmt(3600 / (refs.vmaKmh * hi))} à ${paceFmt(3600 / (refs.vmaKmh * lo))} /km (${Math.round(lo * 100)} à ${Math.round(hi * 100)} % de votre VMA de ${refs.vmaKmh} km/h)${flat}.`;
  }
  if (sport === 'road_cycling' || sport === 'gravel' || sport === 'mtb') {
    if (!refs.ftpWatts) return null;
    const [lo, hi] = BIKE_PCT_FTP[zone];
    return `Puissance cible : ${Math.round(refs.ftpWatts * lo)} à ${Math.round(refs.ftpWatts * hi)} W (${Math.round(lo * 100)} à ${Math.round(hi * 100)} % de votre FTP de ${refs.ftpWatts} W).`;
  }
  return null;
}

/** Sports pour lesquels un repère existe : permet d'inviter à renseigner la référence quand elle manque. */
export const needsRef = (sport: SportId): 'vma' | 'ftp' | null =>
  sport === 'running' || sport === 'trail' ? 'vma' : sport === 'road_cycling' || sport === 'gravel' || sport === 'mtb' ? 'ftp' : null;
