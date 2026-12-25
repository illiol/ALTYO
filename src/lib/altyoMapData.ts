// Adaptateurs entre les données d'ALTYO (sorties, enregistrement GPS) et la carte unifiée.
// Les calculs de montée, de VAM, de zones de FC et de D+ viennent des moteurs existants ; seul le VAP (allure ajustée à la pente)
// est nouveau : il n'existait nulle part dans le dépôt.
import { fillAltitudeGaps, gainText, hasAltitude } from './elevation';
import type { HrRef } from '../domain/loadEngine';
import type { ActivityRecord } from '../types/altyo';
import type { ActivitySummary, AscentSplit, LiveTelemetry, TrackPoint } from '../types/altyoMap';
import { buildReplaySamples } from './replay3d';
import { detectClimbs } from './trackInsights';
import { hrZoneOf, hrZoneSeconds } from '../domain/loadEngine';
import { liveStats, type RecordingDraft } from './gpsRecorder';
import { haversineKm } from './gpxParser';

/** Coût énergétique de la course selon la pente g (fraction), J/kg/m : polynôme de Minetti et al. (2002), valable de -45 % à +45 %. */
const minetti = (g: number) => {
  const x = Math.max(-0.45, Math.min(0.45, g));
  return 155.4 * x ** 5 - 30.4 * x ** 4 - 43.3 * x ** 3 + 46.3 * x ** 2 + 19.5 * x + 3.6;
};
/** Rapport du coût sur cette pente au coût à plat (1 sur le plat, 1,66 à +10 %). */
export const gradeCostRatio = (gradePct: number) => minetti(gradePct / 100) / 3.6;

/** Allure équivalente à plat (VAP / GAP) d'une allure mesurée sur une pente ; 0 si l'allure est inconnue. */
export const vapOf = (paceSecPerKm: number, gradePct: number) => (paceSecPerKm > 0 ? paceSecPerKm / gradeCostRatio(gradePct) : 0);

// Le modèle de Minetti décrit la course à pied : pour les autres sports, la VAP reste l'allure mesurée (aucune correction inventée).
const FOOT = new Set(['running', 'trail', 'hiking']);
const adjust = (sport: string, pace: number, grade: number) => (FOOT.has(sport) ? vapOf(pace, grade) : pace);

export function buildActivitySummary(a: ActivityRecord, maxHr?: HrRef): ActivitySummary {
  const s = buildReplaySamples(a.points, a.durationSec, 1500);
  const timed = a.points.some((p) => p.time), known = timed || a.durationSec > 0; // sans heures ni durée : ni allure, ni temps
  const W = 4; // fenêtre de lissage (échantillons) pour l'allure et la pente
  let eqKm = 0;
  const points: TrackPoint[] = s.map((p, i) => {
    const j = Math.max(0, i - W);
    const dKm = p.distKm - s[j].distKm;
    const dt = known ? (p.tMs - s[j].tMs) / 1000 : 0;
    const pace = dKm > 0.004 && dt > 0 ? dt / dKm : 0;
    const grade = dKm > 0.004 ? Math.max(-45, Math.min(45, ((p.ele - s[j].ele) / (dKm * 1000)) * 100)) : 0;
    if (i > 0) eqKm += (p.distKm - s[i - 1].distKm) * (FOOT.has(a.sport) ? gradeCostRatio(grade) : 1);
    return { index: i, lat: p.lat, lng: p.lon, altitudeM: p.ele, distanceKm: p.distKm, elapsedSec: Math.round(p.tMs / 1000), heartRateBpm: p.hr, paceSecPerKm: Math.round(pace), vapSecPerKm: Math.round(adjust(a.sport, pace, grade)), gradePct: Math.round(grade * 10) / 10 };
  });
  const climbs = detectClimbs(s, 'montee', 40, 15);
  const ascents: AscentSplit[] = climbs.map((c, i) => {
    const dur = known ? Math.round((s[c.endIdx].tMs - s[c.startIdx].tMs) / 1000) : 0;
    return { id: `asc-${i + 1}`, name: `Montée ${i + 1}`, elevationGainM: c.deltaM, durationSec: dur, avgPaceSecPerKm: c.distKm > 0 && dur > 0 ? Math.round(dur / c.distKm) : 0, avgVamMh: c.vamMh ?? null, startKm: s[c.startIdx].distKm, endKm: s[c.endIdx].distKm };
  });
  const climbSec = ascents.reduce((t, x) => t + x.durationSec, 0);
  const z = hrZoneSeconds(a, maxHr);
  return {
    id: a.id, title: a.title,
    dateLabel: new Date(a.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
    totalDistanceKm: a.distanceKm, gainText: gainText(a), totalDurationSec: a.durationSec,
    trainingLoadScore: a.trainingLoad, recoveryHours: null,
    avgVapSecPerKm: eqKm > 0 && hasAltitude(a) ? Math.round(a.durationSec / eqKm) : 0,
    avgVamMh: timed && climbSec > 0 ? Math.round((ascents.reduce((t, x) => t + x.elevationGainM, 0) / climbSec) * 3600) : null,
    zoneDistributionSec: z ? [z.Z1, z.Z2, z.Z3, z.Z4, z.Z5].map(Math.round) as [number, number, number, number, number] : null,
    points, ascents
  };
}

/** Points ramenés à `max` pour un graphique : même altitude et même distance, seulement moins de points. */
export function profileOf(points: TrackPoint[], max = 300): { km: number; ele: number }[] {
  const step = Math.max(1, Math.ceil(points.length / max));
  return points.filter((_, i) => i % step === 0 || i === points.length - 1).map((p) => ({ km: p.distanceKm, ele: p.altitudeM }));
}

/** Indice du point le plus proche d'une distance (recherche dichotomique : appelée à chaque mouvement du doigt). */
export function indexAtKm(points: TrackPoint[], km: number): number {
  let lo = 0, hi = points.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (points[mid].distanceKm < km) lo = mid + 1; else hi = mid; }
  return lo > 0 && km - points[lo - 1].distanceKm < points[lo].distanceKm - km ? lo - 1 : lo;
}

const smoothEle = (ps: RecordingDraft['points'], i: number, r = 2) => {
  let sum = 0, n = 0;
  for (let k = Math.max(0, i - r); k <= Math.min(ps.length - 1, i + r); k++) { sum += ps[k].ele; n++; }
  return sum / n;
};

/** Mesures en direct d'un brouillon d'enregistrement. D+ : altitude lissée puis seuil de 3 m (comme à l'enregistrement final). */
export function liveTelemetry(d: RecordingDraft, now: number, maxHr?: HrRef): LiveTelemetry {
  const st = liveStats(d, now);
  const ps = fillAltitudeGaps(d.points), known = ps.some((p) => p.ele !== 0); // altitude
  const last = ps.length - 1;
  const t = (i: number) => Date.parse(ps[i].time ?? '');
  let gain = 0, ref = ps.length ? smoothEle(ps, 0) : 0, low = ref, high = ref;
  let climb: number | null = null;
  for (let i = 1; i < ps.length; i++) {
    const e = smoothEle(ps, i);
    if (e - ref > 3) { gain += e - ref; ref = e; } else if (e - ref < -3) ref = e;
    if (e > high) high = e;
    if (e < low && high - e > 15) { low = e; high = e; } // descente d'au moins 15 m : une nouvelle montée repart de là
    else if (e < low) low = e;
  }
  if (ps.length > 2) { const e = smoothEle(ps, last); if (high - low >= 10 && high - e < 15) climb = Math.round(high - low); }
  // Fenêtres glissantes : allure et pente sur ~60 s, VAM sur ~180 s
  const back = (sec: number) => { let j = last; while (j > 0 && t(last) - t(j) < sec * 1000) j--; return j; };
  let pace = 0, grade = 0, vam: number | null = null;
  if (ps.length > 3) {
    const j = back(60);
    const km = haversineKm(ps[j].lat, ps[j].lon, ps[last].lat, ps[last].lon);
    const dt = (t(last) - t(j)) / 1000;
    let path = 0;
    for (let i = j + 1; i <= last; i++) path += haversineKm(ps[i - 1].lat, ps[i - 1].lon, ps[i].lat, ps[i].lon);
    if (path > 0.02 && dt >= 20) {
      pace = dt / path;
      grade = Math.max(-45, Math.min(45, ((smoothEle(ps, last) - smoothEle(ps, j)) / (Math.max(km, path * 0.9) * 1000)) * 100));
    }
    const k = back(180);
    const dk = (t(last) - t(k)) / 1000;
    if (dk >= 60) vam = Math.round(((smoothEle(ps, last) - smoothEle(ps, k)) / dk) * 3600);
  }
  const hr = ps[last]?.hr;
  return {
    elapsedSec: st.elapsedSec, movingSec: st.movingSec, distanceKm: st.distanceKm, elevationGainM: known ? Math.round(gain) : null,
    paceSecPerKm: Math.round(pace), vapSecPerKm: Math.round(adjust(d.sport, pace, grade)), vamMh: known ? vam : null, gradePct: Math.round(grade * 10) / 10,
    heartRateBpm: hr, hrZone: hr && maxHr ? (Number(hrZoneOf(hr, maxHr)[1]) as 1 | 2 | 3 | 4 | 5) : undefined,
    currentAscentGainM: climb, signalLost: d.status === 'recording' && now - (d.lastFixAt ?? d.startedAt) > 30_000
  };
}
