// Ski de randonnée : détection des phases (montée, transition, descente, pause) depuis la trace GPS, statistiques par phase
// (durée, distance, D+/D-, vitesse ascensionnelle en m/h, pente moyenne et maximale) et corrections manuelles.
// Déterministe, sans IA ni donnée inventée. Les seuils ci-dessous sont des RÉGLAGES INITIAUX non calibrés sur de vraies
// sorties : à valider (et ajuster ici) avec un fichier réel de ski de randonnée. Testé par src/tests/skiTouring.test.ts.
import type { SkiPhase, SkiPhaseKind, TrackPoint } from '../types/altyo';
import { haversineKm } from './gpxParser';

export const SKI = {
  SMOOTH_S: 30,        // lissage de l'altitude (s)
  WINDOW_S: 60,        // fenêtre de calcul des vitesses (s)
  MOVING_MS: 0.3,      // en dessous : à l'arrêt (m/s)
  VERT_MH: 150,        // |vitesse verticale| au-dessus de laquelle on monte/descend (m/h)
  MIN_PHASE_S: 30,     // phase plus courte : absorbée par la voisine
  TRANSITION_MAX_S: 600, // arrêt entre deux phases différentes, jusqu'à 10 min : transition (peaux, fixations)
  PAUSE_MIN_S: 60,     // arrêt plus court sans changement de phase : absorbé
  SLOPE_WINDOW_M: 50   // pente maximale soutenue sur au moins 50 m
};

export const SKI_LABEL: Record<SkiPhaseKind, string> = {
  montee: 'Montée', transition: 'Transition', descente: 'Descente', pause: 'Pause'
};

interface Series { t: number[]; d: number[]; eleS: number[] }

/** Temps (s), distance cumulée (m) et altitude lissée par moyenne glissante sur SMOOTH_S. null sans horodatage exploitable. */
function buildSeries(points: TrackPoint[]): Series | null {
  if (points.length < 20 || points.some((p) => !p.time)) return null;
  const t0 = Date.parse(points[0].time!);
  const t = points.map((p) => (Date.parse(p.time!) - t0) / 1000);
  if (t.some((v, i) => Number.isNaN(v) || (i > 0 && v < t[i - 1]))) return null;
  const d: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    d.push(d[i - 1] + haversineKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon) * 1000);
  }
  const eleS: number[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < points.length; i++) {
    while (hi < points.length && t[hi] <= t[i] + SKI.SMOOTH_S / 2) sum += points[hi++].ele;
    while (t[lo] < t[i] - SKI.SMOOTH_S / 2) sum -= points[lo++].ele;
    eleS.push(sum / (hi - lo));
  }
  return { t, d, eleS };
}

type Raw = 'up' | 'down' | 'still' | 'flat';

/** Indice du premier point à au moins `back` secondes avant i (avance monotone : balayage à deux pointeurs). */
function windowStart(t: number[], i: number, back: number, from: number): number {
  let k = from;
  while (k < i && t[k] < t[i] - back) k++;
  return k;
}

/**
 * Détecte les phases. Règles : arrêt = vitesse < 0,3 m/s sur 60 s ; en mouvement, montée si la vitesse verticale dépasse
 * +150 m/h, descente sous -150 m/h, sinon le terrain plat garde la phase précédente. Un arrêt de 30 s à 10 min entre deux
 * phases de sens différent est une transition ; ailleurs, un arrêt d'au moins 60 s est une pause. null si la trace n'a pas
 * d'horodatage ou moins de 20 points : rien n'est déduit.
 */
export function detectSkiPhases(points: TrackPoint[]): SkiPhase[] | null {
  const s = buildSeries(points);
  if (!s) return null;
  const n = points.length;

  const raw: Raw[] = new Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    k = windowStart(s.t, i, SKI.WINDOW_S, k);
    const dt = s.t[i] - s.t[k];
    if (dt < 5) { raw[i] = 'still'; continue; }
    const hv = (s.d[i] - s.d[k]) / dt;
    const vs = ((s.eleS[i] - s.eleS[k]) / dt) * 3600;
    raw[i] = hv < SKI.MOVING_MS ? 'still' : vs >= SKI.VERT_MH ? 'up' : vs <= -SKI.VERT_MH ? 'down' : 'flat';
  }

  // Segments consécutifs de même état brut
  interface Seg { raw: Raw; a: number; b: number }
  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const last = segs[segs.length - 1];
    if (last && last.raw === raw[i]) last.b = i;
    else segs.push({ raw: raw[i], a: i, b: i });
  }
  const dur = (g: Seg) => s.t[g.b] - s.t[g.a];

  // Le terrain plat prend le sens de la phase précédente (à défaut, de la suivante) ; sinon montée
  const movingKind = (g: Seg, idx: number): SkiPhaseKind => {
    if (g.raw === 'up') return 'montee';
    if (g.raw === 'down') return 'descente';
    for (let j = idx - 1; j >= 0; j--) if (segs[j].raw === 'up' || segs[j].raw === 'down') return segs[j].raw === 'up' ? 'montee' : 'descente';
    for (let j = idx + 1; j < segs.length; j++) if (segs[j].raw === 'up' || segs[j].raw === 'down') return segs[j].raw === 'up' ? 'montee' : 'descente';
    return 'montee';
  };
  const dirBefore = (idx: number): SkiPhaseKind | null => {
    for (let j = idx - 1; j >= 0; j--) if (segs[j].raw !== 'still') return movingKind(segs[j], j);
    return null;
  };
  const dirAfter = (idx: number): SkiPhaseKind | null => {
    for (let j = idx + 1; j < segs.length; j++) if (segs[j].raw !== 'still') return movingKind(segs[j], j);
    return null;
  };

  let phases: SkiPhase[] = segs.map((g, idx) => {
    let kind: SkiPhaseKind;
    if (g.raw === 'still') {
      const before = dirBefore(idx), after = dirAfter(idx);
      const d = dur(g);
      kind = before && after && before !== after && d <= SKI.TRANSITION_MAX_S ? 'transition' : 'pause';
    } else kind = movingKind(g, idx);
    return { kind, startIdx: g.a, endIdx: g.b };
  });

  // Phases trop courtes (hors transitions détectées) : absorbées par la précédente (ou la suivante au début)
  const long = (p: SkiPhase) => s.t[p.endIdx] - s.t[p.startIdx] >= (p.kind === 'pause' ? SKI.PAUSE_MIN_S : SKI.MIN_PHASE_S);
  let changed = true;
  while (changed && phases.length > 1) {
    changed = false;
    const i = phases.findIndex((p) => !long(p));
    if (i >= 0) {
      const into = i > 0 ? i - 1 : 1;
      const a = Math.min(i, into), b = Math.max(i, into);
      phases.splice(a, 2, { kind: phases[into].kind, startIdx: phases[a].startIdx, endIdx: phases[b].endIdx });
      changed = true;
    }
  }
  // Fusionne les phases voisines de même type
  phases = phases.reduce<SkiPhase[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (last && last.kind === p.kind) last.endIdx = p.endIdx;
    else acc.push({ ...p });
    return acc;
  }, []);
  return phases;
}

// ---------------------------------------------------------------------------------------------------------------------

export interface PhaseStats {
  kind: SkiPhaseKind;
  manual: boolean;
  startIdx: number;
  endIdx: number;
  durationSec: number;
  distanceKm: number;
  gainM: number;
  lossM: number;
  vamMh: number | null;        // montée seulement : D+ / heure
  avgSlopePct: number | null;  // (altitude fin - début) / distance
  maxSlopePct: number | null;  // pente soutenue sur 50 m, dans le sens de la phase (montée : max, descente : min)
}

const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

export function phaseStats(points: TrackPoint[], phases: SkiPhase[]): PhaseStats[] | null {
  const s = buildSeries(points);
  if (!s) return null;
  return phases.map((p) => {
    const { startIdx: a, endIdx: b } = p;
    let gain = 0, loss = 0;
    for (let i = a + 1; i <= b; i++) {
      const diff = s.eleS[i] - s.eleS[i - 1];
      if (diff > 0) gain += diff; else loss -= diff;
    }
    const durationSec = s.t[b] - s.t[a];
    const dist = s.d[b] - s.d[a];
    const moving = p.kind === 'montee' || p.kind === 'descente';
    let maxSlope: number | null = null;
    if (moving) {
      let j = a;
      for (let i = a; i <= b; i++) {
        while (j < b && s.d[j] - s.d[i] < SKI.SLOPE_WINDOW_M) j++;
        if (s.d[j] - s.d[i] < SKI.SLOPE_WINDOW_M) break;
        const sl = ((s.eleS[j] - s.eleS[i]) / (s.d[j] - s.d[i])) * 100;
        if (maxSlope === null || (p.kind === 'montee' ? sl > maxSlope : sl < maxSlope)) maxSlope = sl;
      }
    }
    return {
      kind: p.kind,
      manual: !!p.manual,
      startIdx: a,
      endIdx: b,
      durationSec: round(durationSec),
      distanceKm: round(dist / 1000, 2),
      gainM: round(gain),
      lossM: round(loss),
      vamMh: p.kind === 'montee' && durationSec >= 60 ? round((gain / durationSec) * 3600) : null,
      avgSlopePct: moving && dist >= SKI.SLOPE_WINDOW_M ? round(((s.eleS[b] - s.eleS[a]) / dist) * 100, 1) : null,
      maxSlopePct: maxSlope === null ? null : round(maxSlope, 1)
    };
  });
}

export interface SkiTotals {
  byKind: Record<SkiPhaseKind, { durationSec: number; count: number }>;
  ascentGainM: number;
  descentLossM: number;
  vamMh: number | null; // D+ des montées / temps des montées
}

export function skiTotals(stats: PhaseStats[]): SkiTotals {
  const byKind = { montee: { durationSec: 0, count: 0 }, transition: { durationSec: 0, count: 0 }, descente: { durationSec: 0, count: 0 }, pause: { durationSec: 0, count: 0 } };
  for (const p of stats) {
    byKind[p.kind].durationSec += p.durationSec;
    byKind[p.kind].count += 1;
  }
  const ups = stats.filter((p) => p.kind === 'montee');
  const gain = ups.reduce((t, p) => t + p.gainM, 0);
  const sec = byKind.montee.durationSec;
  return {
    byKind,
    ascentGainM: round(gain),
    descentLossM: round(stats.filter((p) => p.kind === 'descente').reduce((t, p) => t + p.lossM, 0)),
    vamMh: sec >= 60 ? round((gain / sec) * 3600) : null
  };
}

// --- Corrections manuelles (la trace n'est jamais modifiée : seules les bornes et types des phases le sont) ---

export function setPhaseKind(phases: SkiPhase[], i: number, kind: SkiPhaseKind): SkiPhase[] {
  const next = phases.map((p, j) => (j === i ? { ...p, kind, manual: true } : p));
  return next.reduce<SkiPhase[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (last && last.kind === p.kind) acc[acc.length - 1] = { ...last, endIdx: p.endIdx, manual: last.manual || p.manual };
    else acc.push({ ...p });
    return acc;
  }, []);
}

/** Fusionne la phase i avec la suivante (le type de la phase i est conservé). */
export function mergeWithNext(phases: SkiPhase[], i: number): SkiPhase[] {
  if (i < 0 || i >= phases.length - 1) return phases;
  const merged: SkiPhase = { kind: phases[i].kind, startIdx: phases[i].startIdx, endIdx: phases[i + 1].endIdx, manual: true };
  return [...phases.slice(0, i), merged, ...phases.slice(i + 2)];
}
