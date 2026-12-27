import { formatNumber } from './format';
// Prochaine côte d'après le profil du parcours, et fenêtre de profil devant vous. Pur et testé (src/tests/nextClimb.test.ts).
// shortcut: seuils de détection fixes (40 m de D+, 3 % de moyenne, replat toléré 12 m) ; à rendre réglables par sport si besoin.
export type ProfilePt = { km: number; ele: number };
export interface Climb { startKm: number; endKm: number; gainM: number; avgPct: number; inProgress: boolean }

const STEP_KM = 0.05;
const fr1 = (n: number) => formatNumber(n, 1, 1);

/** Altitude au kilomètre `km` (interpolée) ; null hors profil. */
export function eleAtKm(profile: ProfilePt[] | null | undefined, km: number): number | null {
  if (!profile || profile.length < 2 || km < profile[0].km || km > profile[profile.length - 1].km) return null;
  for (let i = 1; i < profile.length; i++) {
    if (profile[i].km >= km) {
      const a = profile[i - 1], b = profile[i], span = b.km - a.km;
      return span <= 0 ? b.ele : a.ele + ((b.ele - a.ele) * (km - a.km)) / span;
    }
  }
  return null;
}

/** Pente (%) sur ±`halfKm` autour de `km` ; null sans profil. */
export function gradeAtKm(profile: ProfilePt[] | null | undefined, km: number, halfKm = 0.05): number | null {
  const a = eleAtKm(profile, Math.max(profile?.[0]?.km ?? 0, km - halfKm)), b = eleAtKm(profile, Math.min(profile?.[profile.length - 1]?.km ?? 0, km + halfKm));
  if (a === null || b === null) return null;
  const d = Math.min(profile![profile!.length - 1].km, km + halfKm) - Math.max(profile![0].km, km - halfKm);
  return d > 0 ? Math.round(((b - a) / (d * 1000)) * 1000) / 10 : null;
}

/**
 * Prochaine côte devant `alongKm` : montée continue (replats et petites descentes tolérés) d'au moins `minGainM` mètres
 * à `minAvgPct` % de moyenne. Si vous êtes déjà dedans, `inProgress` est vrai et le D+ est celui qui reste (au moins 15 m).
 */
export function nextClimb(profile: ProfilePt[] | null | undefined, alongKm: number, o: { minGainM?: number; dipM?: number; minAvgPct?: number } = {}): Climb | null {
  const { minGainM = 40, dipM = 12, minAvgPct = 3 } = o;
  if (!profile || profile.length < 2) return null;
  const endKm = profile[profile.length - 1].km;
  const raw: number[] = [];
  for (let km = alongKm; km <= endKm + 1e-9; km += STEP_KM) raw.push(eleAtKm(profile, Math.min(km, endKm)) ?? NaN);
  if (raw.length < 3 || raw.some((v) => Number.isNaN(v))) return null;
  const e = raw.map((_, i) => (raw[Math.max(0, i - 1)] + raw[i] + raw[Math.min(raw.length - 1, i + 1)]) / 3); // lissage sur 3 points
  const n = e.length;
  let i = 0;
  while (i < n - 1) {
    let peak = i, k = i;
    while (k < n - 1) { k++; if (e[k] > e[peak]) peak = k; else if (e[peak] - e[k] > dipM) break; }
    let foot = i; // pied de la côte : dernier point le plus bas avant le sommet (le plat d'approche n'en fait pas partie)
    for (let q = i; q <= peak; q++) if (e[q] <= e[foot]) foot = q;
    const gain = e[peak] - e[foot], dist = (peak - foot) * STEP_KM, pct = dist > 0 ? (gain / (dist * 1000)) * 100 : 0;
    const inProgress = foot === 0;
    if (pct >= minAvgPct && gain >= (inProgress ? 15 : minGainM)) {
      return { startKm: alongKm + foot * STEP_KM, endKm: alongKm + peak * STEP_KM, gainM: Math.round(gain), avgPct: Math.round(pct * 10) / 10, inProgress };
    }
    i = peak > i ? peak : i + 1;
    while (i < n - 1 && e[i + 1] <= e[i]) i++; // redescendre jusqu'au creux suivant
  }
  return null;
}

export interface SlopeStep { from: number; to: number; pct: number }
/** Pente moyenne des `count` prochains tronçons de `stepKm`, distances depuis ta position. Un dernier bout de moins de 100 m est ignoré. */
export function slopeAhead(profile: ProfilePt[] | null | undefined, alongKm: number, stepKm = 0.5, count = 6): SlopeStep[] {
  const last = profile?.[profile.length - 1]?.km ?? 0, out: SlopeStep[] = [];
  for (let i = 0; i < count; i++) {
    const from = i * stepKm, to = Math.min(from + stepKm, last - alongKm);
    if (to - from < 0.1) break;
    const a = eleAtKm(profile, alongKm + from), b = eleAtKm(profile, alongKm + to);
    if (a === null || b === null) break;
    out.push({ from, to, pct: (b - a) / ((to - from) * 10) });
  }
  return out;
}

export function climbText(c: Climb, alongKm: number): string {
  if (c.inProgress) return `En montée : encore ${fr1(Math.max(0, c.endKm - alongKm))} km · +${formatNumber(c.gainM, 0)} m · ${fr1(c.avgPct)} %`;
  const d = Math.max(0, c.startKm - alongKm);
  return `Côte dans ${d < 1 ? `${Math.round(d * 20) * 50} m` : `${fr1(d)} km`} · +${formatNumber(c.gainM, 0)} m · ${fr1(c.avgPct)} %`;
}

/** Tronçon du profil de `fromKm` à `fromKm + spanKm`, recalé pour commencer à 0 km (bords interpolés). */
export function windowProfile(profile: ProfilePt[], fromKm: number, spanKm: number): ProfilePt[] {
  const last = profile[profile.length - 1]?.km ?? 0;
  const from = Math.max(0, Math.min(fromKm, Math.max(0, last - spanKm))), to = Math.min(last, from + spanKm);
  const out: ProfilePt[] = [];
  const a = eleAtKm(profile, from), b = eleAtKm(profile, to);
  if (a === null || b === null) return profile;
  out.push({ km: 0, ele: a });
  for (const p of profile) if (p.km > from && p.km < to) out.push({ km: p.km - from, ele: p.ele });
  out.push({ km: to - from, ele: b });
  return out;
}
export const windowStartKm = (profile: ProfilePt[], fromKm: number, spanKm: number) => Math.max(0, Math.min(fromKm, Math.max(0, (profile[profile.length - 1]?.km ?? 0) - spanKm)));
