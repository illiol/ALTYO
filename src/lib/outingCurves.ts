// Courbes d'une sortie : une valeur par tranche de distance, et la part courue dans la cible. Testé par src/tests/outingCurves.test.ts.
import type { TrackPoint } from '../types/altyoMap';
import { formatNumber } from './format';

export interface Bin { km: number; pace: number; hr: number | null; ele: number } // pace : s/km ramené au plat, 0 si inconnu
const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];

/** 120 tranches de même longueur ; la valeur du milieu écarte les sauts du GPS. */
export function binsOf(pts: TrackPoint[], n = 120): Bin[] {
  const total = pts[pts.length - 1]?.distanceKm ?? 0;
  if (!(total > 0)) return [];
  const groups: TrackPoint[][] = Array.from({ length: n }, () => []);
  for (const p of pts) groups[Math.min(n - 1, Math.floor((p.distanceKm / total) * n))].push(p);
  return groups.flatMap((g, i) => {
    if (!g.length) return [];
    const pace = g.map((p) => p.vapSecPerKm).filter((v) => v > 0), hr = g.flatMap((p) => p.heartRateBpm ?? []);
    return [{ km: ((i + 0.5) / n) * total, pace: pace.length ? med(pace) : 0, hr: hr.length ? Math.round(med(hr)) : null, ele: med(g.map((p) => p.altitudeM)) }];
  });
}

/** Une phrase : combien de kilomètres à l'allure demandée. Séance facile : plus lent que la cible convient aussi. */
export function inTarget(bins: Bin[], [fast, slow]: [number, number], zone: string): string | null {
  const known = bins.filter((b) => b.pace > 0), last = bins[bins.length - 1];
  if (known.length < 5) return null;
  const each = last.km / (bins.length - 0.5), easy = zone === 'Z1' || zone === 'Z2', ok = known.filter((b) => (easy ? b.pace >= fast * 0.98 : b.pace <= slow * 1.02)).length * each;
  return easy ? `Cette allure ou plus doucement sur ${formatNumber(ok, 1, 1)} km sur ${formatNumber(known.length * each, 1, 1)}.` : `Cette allure ou plus vite sur ${formatNumber(ok, 1, 1)} km.`;
}
