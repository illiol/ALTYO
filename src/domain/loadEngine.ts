import { pluriel } from '../lib/pluriel';
// Moteur de charge déterministe (aucune IA, aucune donnée inventée) : zones de FC, TRIMP, CTL/ATL/TSB, ACWR, monotonie,
// et état de récupération à partir des seuls signaux réellement disponibles. Testé par src/tests/loadEngine.test.ts.
import { ActivityRecord, PlannedSession, TrackPoint, WellnessEntry } from '../types/altyo';
import { formatNumber } from '../lib/format';
import { toIso } from './planCalendar';

export type HrZone = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
export const HR_ZONES: HrZone[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];

/** Références cardiaques : la FC max seule (nombre), ou la FC max et la FC de repos (zones personnalisées, Karvonen). */
export type HrRef = number | { max: number; rest?: number };
export const hrMax = (r: HrRef | undefined) => (typeof r === 'number' ? r : r?.max);
const refMax = hrMax;
/** FC de repos retenue seulement si plausible (30 à 100 bpm, au moins 40 bpm sous la FC max) ; sinon zones en % de la FC max. */
const refRest = (r: HrRef | undefined) => (typeof r === 'object' && r.rest && r.rest >= 30 && r.rest <= 100 && r.max - r.rest >= 40 ? r.rest : undefined);

/**
 * Zones : < 60, 60-70, 70-80, 80-90, ≥ 90 %. Avec la FC de repos, en % de la FC de réserve (Karvonen : (FC − repos) / (max − repos)) ;
 * sans elle, en % de la FC max.
 */
export function hrZoneOf(hr: number, ref: HrRef): HrZone {
  const max = refMax(ref)!, rest = refRest(ref);
  const p = rest ? (hr - rest) / (max - rest) : hr / max;
  return p < 0.6 ? 'Z1' : p < 0.7 ? 'Z2' : p < 0.8 ? 'Z3' : p < 0.9 ? 'Z4' : 'Z5';
}

/** FC (bpm) correspondant à une fraction de zone : % de la FC de réserve si la FC de repos est connue, sinon % de la FC max. */
export function hrAt(ref: HrRef, f: number): number {
  const max = refMax(ref)!, rest = refRest(ref);
  return Math.round(rest ? rest + f * (max - rest) : f * max);
}

/** Références du profil : FC max (profil, sinon la plus haute relevée) et FC de repos du profil, si renseignée. */
export function hrRefOf(profile: { maxHr?: number; restingHr?: number }, activities: ActivityRecord[]): HrRef | undefined {
  const max = effectiveMaxHr(profile.maxHr, activities);
  return max ? { max, rest: profile.restingHr } : undefined;
}

/** FC max : celle du profil, sinon la plus haute relevée par la montre sur les séances. */
export function effectiveMaxHr(profileMaxHr: number | undefined, activities: ActivityRecord[]): number | undefined {
  return profileMaxHr || Math.max(0, ...activities.map((a) => a.maxHr || 0)) || undefined;
}

export const sumZones = (z: Record<HrZone, number>) => HR_ZONES.reduce((t, k) => t + z[k], 0);

// Une trace n'est jamais modifiée sur place : ses secondes par zone sont lues une seule fois, tant que les repères cardiaques ne changent pas
const zoneCache = new WeakMap<TrackPoint[], { max: number; rest?: number; zones: Record<HrZone, number>; total: number }>();

function pointZones(points: TrackPoint[], ref: HrRef) {
  const max = refMax(ref)!, rest = refRest(ref), known = zoneCache.get(points);
  if (known && known.max === max && known.rest === rest) return known;
  const zones: Record<HrZone, number> = { Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0 };
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const prevT = points[i - 1].time;
    if (!p.hr || !p.time || !prevT) continue;
    const dt = (Date.parse(p.time) - Date.parse(prevT)) / 1000;
    if (dt > 0 && dt <= 30) { // au-delà : pause, non comptée
      zones[hrZoneOf(p.hr, ref)] += dt;
      total += dt;
    }
  }
  const read = { max, rest, zones, total };
  zoneCache.set(points, read);
  return read;
}

/** Secondes par zone d'après la FC de chaque point ; à défaut, toute la durée dans la zone de la FC moyenne. null sans FC. */
export function hrZoneSecondsEx(
  act: ActivityRecord,
  maxHr: HrRef | undefined
): { zones: Record<HrZone, number>; fromPoints: boolean } | null {
  if (!refMax(maxHr)) return null;
  const { zones, total } = pointZones(act.points, maxHr!), z = { ...zones };
  if (total > 0) return { zones: z, fromPoints: true };
  if (!act.avgHr || !act.durationSec) return null;
  z[hrZoneOf(act.avgHr, maxHr!)] = act.durationSec;
  return { zones: z, fromPoints: false };
}

export const hrZoneSeconds = (act: ActivityRecord, maxHr: HrRef | undefined) => hrZoneSecondsEx(act, maxHr)?.zones ?? null;

/** TRIMP d'Edwards : minutes passées dans chaque zone × poids de la zone (1 à 5). Ne demande que la FC max. */
const ZONE_WEIGHT: Record<HrZone, number> = { Z1: 1, Z2: 2, Z3: 3, Z4: 4, Z5: 5 };
export interface Trimp { value: number; basis: 'points' | 'moyenne' | 'ressenti' }

/**
 * TRIMP d'Edwards ; sans FC, charge par le ressenti : minutes × effort (1-10) / 2, soit le même barème de 1 à 5 points
 * par minute que les zones d'Edwards (effort 2 ≈ Z1, 10 ≈ Z5), pour que les deux se cumulent sans fausser le rapport de charge.
 */
export function trimpOf(act: ActivityRecord, maxHr: HrRef | undefined): Trimp | null {
  const r = hrZoneSecondsEx(act, maxHr);
  if (!r) return act.rpe && act.rpe >= 1 && act.rpe <= 10 && act.durationSec > 0 ? { value: Math.round((act.durationSec / 60) * act.rpe / 2), basis: 'ressenti' } : null;
  const value = HR_ZONES.reduce((t, k) => t + (r.zones[k] / 60) * ZONE_WEIGHT[k], 0);
  return { value: Math.round(value), basis: r.fromPoints ? 'points' : 'moyenne' };
}

// ---------------------------------------------------------------------------------------------------------------------

const DAY = 86400000;
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayMs = (key: string) => Date.parse(key + 'T00:00:00Z');

export interface LoadSummary {
  /** trimp : TRIMP des séances avec FC ; estimee : durée et D+ (aucune séance avec FC) ; null : aucune donnée */
  loadBasis: 'trimp' | 'estimee' | null;
  loadUsed: number;   // séances prises en compte sur les 42 derniers jours
  loadTotal: number;  // séances des 42 derniers jours
  ctl: number | null;
  atl: number | null;
  tsb: number | null;
  acwr: number | null;
  weekLoad: number | null;
  monotony: number | null;
  strain: number | null;
  historyDays: number; // jours depuis la première séance chargée
}

const NONE: LoadSummary = {
  loadBasis: null, loadUsed: 0, loadTotal: 0, ctl: null, atl: null, tsb: null, acwr: null,
  weekLoad: null, monotony: null, strain: null, historyDays: 0
};

interface DailyLoads { loadBasis: LoadSummary['loadBasis']; byDay: Map<string, number>; first: string; loadUsed: number; loadTotal: number }

/** Charge par jour (TRIMP, ou charge estimée si aucune séance des 42 derniers jours n'a de FC), partagée par le résumé et la courbe de forme. */
function dailyLoads(activities: ActivityRecord[], maxHr: HrRef | undefined, now: number): DailyLoads {
  const today = toIso(new Date(now)); // jour local
  const since42 = dayKey(dayMs(today) - 41 * DAY);
  const dated = activities.filter((a) => /^\d{4}-\d{2}-\d{2}/.test(a.date) && a.date.slice(0, 10) <= today);

  const trimps = new Map<ActivityRecord, number>();
  for (const a of dated) {
    const t = trimpOf(a, maxHr);
    if (t) trimps.set(a, t.value);
  }
  const recent = dated.filter((a) => a.date.slice(0, 10) >= since42);
  const hasTrimp = recent.some((a) => trimps.has(a));
  const loadBasis: LoadSummary['loadBasis'] = hasTrimp ? 'trimp' : recent.some((a) => a.trainingLoad > 0) ? 'estimee' : null;
  if (!loadBasis) return { loadBasis: null, byDay: new Map(), first: '', loadUsed: 0, loadTotal: recent.length };

  const loadOf = (a: ActivityRecord): number | null =>
    loadBasis === 'trimp' ? trimps.get(a) ?? null : a.trainingLoad > 0 ? a.trainingLoad : null;

  const byDay = new Map<string, number>();
  let first = '';
  for (const a of dated) {
    const l = loadOf(a);
    if (l == null) continue;
    const k = a.date.slice(0, 10);
    byDay.set(k, (byDay.get(k) ?? 0) + l);
    if (!first || k < first) first = k;
  }
  return { loadBasis, byDay, first, loadUsed: recent.filter((a) => loadOf(a) != null).length, loadTotal: recent.length };
}

const K_CTL = 1 - Math.exp(-1 / 42);
const K_ATL = 1 - Math.exp(-1 / 7);

/**
 * CTL (42 j) et ATL (7 j) : moyennes mobiles exponentielles de la charge quotidienne ; TSB = CTL - ATL.
 * ACWR : charge moyenne des 7 derniers jours / des 28 derniers (seulement avec 28 jours d'historique).
 * Monotonie (Foster) : moyenne / écart-type de la charge des 7 derniers jours ; tension = charge de la semaine × monotonie.
 * Les séances sans FC sont exclues quand d'autres en ont ; sans aucune FC, la charge estimée (durée, D+) sert de base, étiquetée comme telle.
 */
export function computeLoad(activities: ActivityRecord[], maxHr: HrRef | undefined, now = Date.now()): LoadSummary {
  const today = toIso(new Date(now)); // jour local
  const { loadBasis, byDay, first, loadUsed, loadTotal } = dailyLoads(activities, maxHr, now);
  if (!loadBasis || !first) return { ...NONE, loadBasis: loadBasis, loadTotal };

  // Moyennes mobiles exponentielles, jour par jour (au plus 400 jours de recul : au-delà l'effet est nul)
  const startMs = Math.max(dayMs(first), dayMs(today) - 400 * DAY);
  let ctl = 0;
  let atl = 0;
  const kC = K_CTL;
  const kA = K_ATL;
  for (let t = startMs; t <= dayMs(today); t += DAY) {
    const l = byDay.get(dayKey(t)) ?? 0;
    ctl += (l - ctl) * kC;
    atl += (l - atl) * kA;
  }

  const lastDays = (n: number) => Array.from({ length: n }, (_, i) => byDay.get(dayKey(dayMs(today) - i * DAY)) ?? 0);
  const week = lastDays(7);
  const weekLoad = week.reduce((s, v) => s + v, 0);
  const mean = weekLoad / 7;
  const sd = Math.sqrt(week.reduce((s, v) => s + (v - mean) ** 2, 0) / 7);
  const monotony = sd > 0 ? Math.round((mean / sd) * 100) / 100 : null;

  const historyDays = Math.round((dayMs(today) - dayMs(first)) / DAY);
  const chronic = lastDays(28).reduce((s, v) => s + v, 0) / 28;
  const acwr = historyDays >= 28 && chronic > 0 ? Math.round((weekLoad / 7 / chronic) * 100) / 100 : null;

  return {
    loadBasis, loadUsed, loadTotal,
    ctl: Math.round(ctl), atl: Math.round(atl), tsb: Math.round(ctl - atl),
    acwr, weekLoad: Math.round(weekLoad), monotony,
    strain: monotony != null ? Math.round(weekLoad * monotony) : null,
    historyDays
  };
}

// ---------------------------------------------------------------------------------------------------------------------

export interface FormPoint { date: string; ctl: number; atl: number; tsb: number }
export interface FormHistory {
  basis: 'trimp' | 'estimee';
  points: FormPoint[]; // les `days` derniers jours, aujourd'hui compris (moins si l'historique est plus court)
  historyDays: number;
  ctl: number; atl: number; // valeurs non arrondies d'aujourd'hui : point de départ d'une projection
}

/** Forme, fatigue et fraîcheur jour par jour (mêmes moyennes que computeLoad). null sans charge calculable. */
export function formHistory(activities: ActivityRecord[], maxHr: HrRef | undefined, days = 56, now = Date.now()): FormHistory | null {
  const today = toIso(new Date(now)); // jour local
  const { loadBasis, byDay, first } = dailyLoads(activities, maxHr, now);
  if (!loadBasis || !first) return null;
  const startMs = Math.max(dayMs(first), dayMs(today) - 400 * DAY);
  const keepFrom = dayMs(today) - (days - 1) * DAY;
  let ctl = 0, atl = 0;
  const points: FormPoint[] = [];
  for (let t = startMs; t <= dayMs(today); t += DAY) {
    const l = byDay.get(dayKey(t)) ?? 0;
    ctl += (l - ctl) * K_CTL;
    atl += (l - atl) * K_ATL;
    if (t >= keepFrom) points.push({ date: dayKey(t), ctl: Math.round(ctl), atl: Math.round(atl), tsb: Math.round(ctl - atl) });
  }
  return { basis: loadBasis, points, historyDays: Math.round((dayMs(today) - dayMs(first)) / DAY), ctl, atl };
}

/** Charge prévue d'une séance, dans la même unité que la base de calcul : minutes × poids de la zone visée (TRIMP), ou charge estimée du plan. */
export function plannedLoadOf(s: PlannedSession, basis: 'trimp' | 'estimee'): number {
  return basis === 'trimp' ? Math.round(s.targetDurationMin * ZONE_WEIGHT[s.intensityZone]) : s.targetLoad;
}

const MAX_PROJECTION_DAYS = 200;

/**
 * Projection de la forme de demain jusqu'à la date visée, en supposant toutes les séances « prévues » faites telles que planifiées.
 * Estimation : la charge à venir est prévue, pas mesurée. Liste vide si la date n'est pas dans le futur ou trop lointaine.
 */
export function projectForm(h: FormHistory, sessions: PlannedSession[], today: string, goalDate: string): FormPoint[] {
  const span = Math.round((dayMs(goalDate) - dayMs(today)) / DAY);
  if (!(span >= 1 && span <= MAX_PROJECTION_DAYS)) return [];
  const byDay = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== 'planned' || s.date <= today || s.date > goalDate) continue;
    byDay.set(s.date, (byDay.get(s.date) ?? 0) + plannedLoadOf(s, h.basis));
  }
  let { ctl, atl } = h;
  const out: FormPoint[] = [];
  for (let i = 1; i <= span; i++) {
    const d = dayKey(dayMs(today) + i * DAY);
    const l = byDay.get(d) ?? 0;
    ctl += (l - ctl) * K_CTL;
    atl += (l - atl) * K_ATL;
    out.push({ date: d, ctl: Math.round(ctl), atl: Math.round(atl), tsb: Math.round(ctl - atl) });
  }
  return out;
}

export type ReadinessState = 'normal' | 'prudence' | 'recuperation';
export interface ReadinessSignal { id: string; label: string; value: string; verdict: ReadinessState }
export interface Readiness {
  state: ReadinessState | 'indisponible';
  signals: ReadinessSignal[];
  missing: string[];
}

const RANK: Record<ReadinessState, number> = { normal: 0, prudence: 1, recuperation: 2 };

/**
 * Récupération : pire verdict parmi les signaux réellement disponibles (charge, monotonie, ressenti saisi depuis moins de 3 jours,
 * FC de repos et HRV par rapport à la référence personnelle : voir physioSignals).
 * Moins de 2 signaux : « indisponible », avec la liste de ce qui manque. Seuils : ACWR 1,3 / 1,5 ; monotonie 2 (Foster) ;
 * fatigue 6 / 8 sur 10 ; sommeil 6 h / 4 h ; courbatures 4 / 5 sur 5.
 */
export interface PhysioReading { date: string; restingHr?: number; hrvMs?: number }

/** Mesures de la montre complétées par la saisie manuelle : pour un même jour et une même mesure, la saisie l'emporte. */
export function mergeReadings(manual: PhysioReading[], device: PhysioReading[]): PhysioReading[] {
  const byDate = new Map<string, PhysioReading>(device.map((r) => [r.date, { date: r.date, restingHr: r.restingHr, hrvMs: r.hrvMs }]));
  for (const m of manual) {
    if (m.restingHr == null && m.hrvMs == null) continue;
    const d = byDate.get(m.date);
    byDate.set(m.date, { date: m.date, restingHr: m.restingHr ?? d?.restingHr, hrvMs: m.hrvMs ?? d?.hrvMs });
  }
  return [...byDate.values()];
}

// Bornes de vraisemblance : au-delà, faute de frappe ou capteur défaillant, la valeur est ignorée
const RHR_RANGE = [25, 120] as const;
const HRV_RANGE = [5, 300] as const;
const BASELINE_MIN = 7; // valeurs nécessaires pour établir la référence personnelle
const BASELINE_DAYS = 31;

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * FC de repos et HRV comparées à la référence personnelle (médiane des jours J-31 à J-4), jamais à une norme de population.
 * Mesure récente = moyenne des 3 derniers jours. Une seule mesure dégradée ne donne au plus que « prudence ».
 * FC de repos : +5 bpm prudence, +10 bpm récupération. HRV : -12 % prudence, -25 % récupération.
 */
export function physioSignals(readings: PhysioReading[], now = Date.now()): { signals: ReadinessSignal[]; missing: string[] } {
  const signals: ReadinessSignal[] = [];
  const missing: string[] = [];
  const recentFrom = now - 3 * DAY;
  const baseFrom = now - BASELINE_DAYS * DAY;
  const pick = (key: 'restingHr' | 'hrvMs', [lo, hi]: readonly [number, number]) => {
    const ok = readings.filter((r) => { const v = r[key]; return typeof v === 'number' && v >= lo && v <= hi; });
    const t = (r: PhysioReading) => Date.parse(r.date);
    return {
      recent: ok.filter((r) => t(r) >= recentFrom && t(r) <= now).map((r) => r[key] as number),
      base: ok.filter((r) => t(r) >= baseFrom && t(r) < recentFrom).map((r) => r[key] as number)
    };
  };
  const cap = (v: ReadinessState, n: number): ReadinessState => (v === 'recuperation' && n < 2 ? 'prudence' : v);
  if (!readings.some((r) => r.restingHr != null || r.hrvMs != null)) {
    return { signals, missing: ['FC de repos et HRV : jamais renseignées (facultatives : montre via Health Connect, ou journal du jour)'] };
  }

  const rhr = pick('restingHr', RHR_RANGE);
  if (!rhr.recent.length) missing.push('FC de repos : aucune mesure depuis 3 jours');
  else if (rhr.base.length < BASELINE_MIN) missing.push(pluriel(`FC de repos : ${rhr.base.length} mesure(s) sur ${BASELINE_MIN} nécessaires pour établir ta référence`));
  else {
    const cur = rhr.recent.reduce((s, v) => s + v, 0) / rhr.recent.length;
    const ref = median(rhr.base);
    const d = Math.round(cur - ref);
    signals.push({ id: 'restingHr', label: 'FC de repos', value: `${Math.round(cur)} bpm (référence ${Math.round(ref)}, ${d >= 0 ? '+' : ''}${d})`,
      verdict: cap(d >= 10 ? 'recuperation' : d >= 5 ? 'prudence' : 'normal', rhr.recent.length) });
  }

  const hrv = pick('hrvMs', HRV_RANGE);
  if (!hrv.recent.length) missing.push('HRV : aucune mesure depuis 3 jours');
  else if (hrv.base.length < BASELINE_MIN) missing.push(pluriel(`HRV : ${hrv.base.length} mesure(s) sur ${BASELINE_MIN} nécessaires pour établir ta référence`));
  else {
    const cur = hrv.recent.reduce((s, v) => s + v, 0) / hrv.recent.length;
    const ref = median(hrv.base);
    const pct = Math.round((cur / ref - 1) * 100);
    signals.push({ id: 'hrv', label: 'HRV (variabilité cardiaque)', value: `${Math.round(cur)} ms (référence ${Math.round(ref)}, ${pct >= 0 ? '+' : ''}${pct} %)`,
      verdict: cap(pct <= -25 ? 'recuperation' : pct <= -12 ? 'prudence' : 'normal', hrv.recent.length) });
  }
  return { signals, missing };
}

export function readinessOf(
  load: Pick<LoadSummary, 'acwr' | 'monotony'>,
  wellness: WellnessEntry | undefined,
  now = Date.now(),
  readings: PhysioReading[] = []
): Readiness {
  const signals: ReadinessSignal[] = [];
  const missing: string[] = [];
  const add = (id: string, label: string, value: string, verdict: ReadinessState) => signals.push({ id, label, value, verdict });

  if (load.acwr != null) add('acwr', 'Montée de charge', formatNumber(load.acwr), load.acwr > 1.5 ? 'recuperation' : load.acwr > 1.3 ? 'prudence' : 'normal');
  else missing.push('Montée de charge : demande 28 jours d’historique avec fréquence cardiaque');
  if (load.monotony != null) add('monotony', 'Monotonie', formatNumber(load.monotony), load.monotony > 2 ? 'prudence' : 'normal');
  else missing.push('Monotonie : aucune séance chargée sur 7 jours');

  const w = wellness && Date.parse(wellness.date) >= now - 3 * DAY ? wellness : undefined;
  if (w?.fatigueScore != null) add('fatigue', 'Fatigue déclarée', `${w.fatigueScore}/10`, w.fatigueScore >= 8 ? 'recuperation' : w.fatigueScore >= 6 ? 'prudence' : 'normal');
  if (w?.sleepHours != null) add('sleep', 'Sommeil déclaré', `${formatNumber(w.sleepHours)} h`, w.sleepHours < 4 ? 'recuperation' : w.sleepHours < 6 ? 'prudence' : 'normal');
  if (w?.soreness != null) add('soreness', 'Courbatures déclarées', `${w.soreness}/5`, w.soreness >= 5 ? 'recuperation' : w.soreness >= 4 ? 'prudence' : 'normal');
  if (w?.fatigueScore == null && w?.sleepHours == null && w?.soreness == null) missing.push('Ressenti (fatigue, sommeil, courbatures) non saisi ces 3 derniers jours');
  const physio = physioSignals(readings, now);
  signals.push(...physio.signals);
  missing.push(...physio.missing);

  // Un seul signal ne suffit pas pour dire « normal », mais un signal dégradé suffit pour être prudent (« Fatigué » sur l'accueil, sans historique)
  if (signals.length < 2 && signals.every((s) => s.verdict === 'normal')) return { state: 'indisponible', signals, missing };
  const state = signals.reduce<ReadinessState>((w, s) => (RANK[s.verdict] > RANK[w] ? s.verdict : w), 'normal');
  return { state, signals, missing };
}
