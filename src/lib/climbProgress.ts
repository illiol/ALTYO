// Progrès concrets : la même montée, refaite des semaines plus tard. On ne compare que du mesuré : vraies heures GPS, même chemin, sans
// longue pause ; sans fréquence cardiaque, on dit qu'on ne peut pas comparer l'effort. Testé par src/tests/climbProgress.test.ts.
import type { ActivityRecord } from '../types/altyo';
import { hasRealTime } from './ghost';
import { haversineKm } from './gpxParser';
import { formatClock } from './format';
import { pluriel } from './pluriel';
import { buildReplaySamples, type ReplaySample } from './replay3d';
import { detectClimbs, detectPauses } from './trackInsights';

/** Montée d'au moins 80 m et 5 min ; 4 semaines d'écart au moins, un an au plus ; mêmes bouts à 60 m près, même longueur à 10 % près. */
export const C = { GAIN_M: 80, MIN_SEC: 300, MIN_DAYS: 28, MAX_DAYS: 365, RECENT: 8, NEAR_M: 60, LEN_TOL: 0.1, SAME_PACE: 0.05, HR_SHARE: 0.8, HR_GAP: 3 };

export interface ClimbPass { activityId: string; date: string; sec: number; hr: number | null }
export interface ClimbProgress { gainM: number; before: ClimbPass; after: ClimbPass }

export const meters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => haversineKm(a.lat, a.lon, b.lat, b.lon) * 1000;
const days = (from: string, to: string) => (Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86400000;
export const nearest = (v: ReplaySample[], p: ReplaySample) => v.reduce((b, s) => (meters(s, p) < meters(b, p) ? s : b), v[0]);

/** Durée et fréquence cardiaque moyenne entre deux points ; null si trop court ou coupé par une pause. */
export function passOf(a: ActivityRecord, v: ReplaySample[]): ClimbPass | null {
  const sec = (v[v.length - 1].tMs - v[0].tMs) / 1000;
  if (sec < C.MIN_SEC || detectPauses(v).length) return null;
  let beats = 0, covered = 0;
  for (let i = 1; i < v.length; i++) {
    const dt = (v[i].tMs - v[i - 1].tMs) / 1000;
    if (dt >= 120) return null; // montre en pause : aucun point pendant l'arrêt
    if (v[i].hr) { beats += v[i].hr! * dt; covered += dt; }
  }
  return { activityId: a.id, date: a.date, sec: Math.round(sec), hr: covered >= sec * C.HR_SHARE ? Math.round(beats / covered) : null };
}

export const samplesOf = (a: ActivityRecord) => (hasRealTime(a.points) ? buildReplaySamples(a.points, a.durationSec, 900) : []);

/** La montée sans le plat d'approche ni celui du sommet : du dernier point à moins de 5 m du bas au premier à moins de 5 m du haut. */
export function slopeOnly(v: ReplaySample[]): ReplaySample[] {
  const low = v[0].ele + 5, high = v[v.length - 1].ele - 5;
  const s = v.reduce((k, p, i) => (p.ele <= low ? i : k), 0), e = v.findIndex((p, i) => i > s && p.ele >= high);
  return e > s ? v.slice(s, e + 1) : v;
}

/** Passage précédent le plus ancien sur cette montée, sur un an. */
function earlierPass(climb: ReplaySample[], after: ActivityRecord, all: ActivityRecord[]): ClimbPass | null {
  const start = climb[0], end = climb[climb.length - 1], len = end.distKm - start.distKm;
  for (const a of all) {
    const gap = days(a.date, after.date);
    if (a.sport !== after.sport || gap < C.MIN_DAYS || gap > C.MAX_DAYS) continue;
    // Tri rapide avant de lire les heures : la trace passe-t-elle dans le coin ?
    const step = Math.ceil(a.points.length / 1000);
    if (!a.points.some((p, i) => i % step === 0 && Math.abs(p.lat - start.lat) < 0.005 && Math.abs(p.lon - start.lon) < 0.007)) continue;
    const v = samplesOf(a);
    for (const c of detectClimbs(v, 'montee', C.GAIN_M)) {
      const part = v.slice(Math.max(0, c.startIdx - 20), c.endIdx + 21); // le bas détecté bouge un peu d'une sortie à l'autre
      const s = nearest(part, start), e = nearest(part, end);
      if (meters(s, start) > C.NEAR_M || meters(e, end) > C.NEAR_M || e.index <= s.index || Math.abs((e.distKm - s.distKm) / len - 1) > C.LEN_TOL) continue;
      const pass = v.slice(s.index, e.index + 1);
      if (pass.some((p) => meters(nearest(climb, p), p) > C.NEAR_M * 2)) continue; // un autre chemin entre les deux bouts
      const r = passOf(a, pass);
      if (r) return r;
    }
  }
  return null;
}

/** La plus grande montée de la sortie la plus récente qui en a une déjà faite il y a au moins 4 semaines. On ne choisit pas la plus flatteuse. */
export function climbProgress(activities: ActivityRecord[], today: string): ClimbProgress | null {
  const dated = activities.filter((a) => a.points.length > 1).sort((a, b) => a.date.localeCompare(b.date));
  const recent = dated.filter((a) => days(a.date, today) <= 45).reverse().slice(0, C.RECENT);
  for (const a of recent) {
    const v = samplesOf(a);
    for (const c of detectClimbs(v, 'montee', C.GAIN_M).sort((x, y) => y.deltaM - x.deltaM)) {
      const part = slopeOnly(v.slice(c.startIdx, c.endIdx + 1)), after = passOf(a, part);
      const before = after && earlierPass(part, a, dated);
      if (after && before) return { gainM: Math.round(part[part.length - 1].ele - part[0].ele), before, after }; // ce qui est chronométré
    }
  }
  return null;
}

/** Une phrase, sans conclure au-delà des chiffres. */
export function climbProgressText({ before, after }: ClimbProgress): string {
  const dSec = after.sec - before.sec, share = dSec / before.sec;
  const dHr = before.hr != null && after.hr != null ? after.hr - before.hr : null;
  const beats = dHr != null ? pluriel(`${Math.abs(dHr)} battement(s)`) : '', time = `${formatClock(Math.abs(dSec))} de ${dSec < 0 ? 'moins' : 'plus'}`;
  const noHr = 'Sans fréquence cardiaque sur les deux sorties, on ne peut pas comparer l’effort.';
  if (Math.abs(share) <= C.SAME_PACE) {
    if (dHr == null) return `Même allure. ${noHr}`;
    if (dHr <= -C.HR_GAP) return `Même allure, ${beats} de moins : la même montée te coûte moins.`;
    if (dHr >= C.HR_GAP) return `Même allure, ${beats} de plus. La chaleur, la fatigue ou un sac plus lourd suffisent à l’expliquer.`;
    return 'Même allure, mêmes battements : tu es stable.';
  }
  if (share < 0) {
    if (dHr == null) return `${time}. ${noHr}`;
    if (dHr > C.HR_GAP) return `${time}, avec ${beats} de plus : tu as poussé plus fort.`;
    return dHr <= -C.HR_GAP ? `${time}, avec ${beats} de moins : plus vite et plus facile.` : `${time}, pour le même effort.`;
  }
  return dHr != null && dHr <= -C.HR_GAP ? `${time}, avec ${beats} de moins : une montée plus tranquille.` : `${time}. Une seule sortie ne dit rien : terrain, chaleur et fatigue comptent beaucoup.`;
}
