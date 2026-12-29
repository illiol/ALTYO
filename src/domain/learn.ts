// Le coach apprend de tes sorties : allure facile, montée et seuil mesurés, temps de course en fourchette, point faible, bilan de semaine.
// Règles fixes, sans IA. On ne mesure que des sorties à pied avec de vraies heures GPS ; une allure n'est comparée qu'à fréquence cardiaque égale.
// Rien ne s'applique seul : chaque valeur est proposée avec les sorties qui l'expliquent. Réglages initiaux (LEARN), à ajuster avec de vraies courses.
// Testé par src/tests/learn.test.ts.
import { gradeCostRatio } from '../lib/altyoMapData';
import { haversineKm } from '../lib/gpxParser';
import { REF_LIMITS } from '../lib/profileRefs';
import type { ActivityRecord, AthleteProfile, PlannedSession, TrackPoint } from '../types/altyo';
import { keep } from './dayChoice';
import { HR_ZONES, hrAt, hrMax, hrZoneSeconds, sumZones, type HrRef } from './loadEngine';
import { addDays, weekStart } from './planCalendar';
import type { TargetRace } from './targetRace';

export const LEARN = {
  WINDOW: 28,        // un point d'étape au plus toutes les 4 semaines
  MIN_OUTINGS: 3,    // sorties comparables pour oser une valeur
  PIECE_KM: 0.15,    // morceau de trace mesuré d'un bloc
  WARMUP_SEC: 600,   // le cœur monte : non compté
  FLAT: 3, CLIMB: 8, // pentes, en %
  CHANGE: 0.015,     // écart sous lequel rien n'est proposé
  RACE_DAYS: 56, RACE_OUTINGS: 6, HOLE: 0.25, // temps de course : 8 semaines de sorties ; part du parcours sans mesure tolérée
  FATIGUE: [0.06, 0.1] as const, // ralentissement avec la durée : exposant de Riegel, puis une valeur plus lente pour le trail et l'amateur
  DRIFT: 0.08
};

const FEET = ['running', 'trail'];
export const onFoot = (sport: string) => FEET.includes(sport);
const day = (a: { date: string }) => a.date.slice(0, 10);
const sum = <T,>(v: T[], f: (x: T) => number) => v.reduce((t, x) => t + f(x), 0);
export const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---------------------------------------------------------------------------------------------------------------------
// Mesures sur la trace

/** Morceau de trace : `at` secondes de course depuis le départ, `cut` : une pause le sépare du précédent. */
export interface Piece { km: number; sec: number; up: number; slope: number; hr: number | null; at: number; cut: boolean }
const cache = new WeakMap<TrackPoint[], Piece[]>();

/** Trace en morceaux de 150 m ; arrêts et trous retirés. Vide si les heures ou les altitudes manquent. */
export function pieces(a: ActivityRecord): Piece[] {
  const known = cache.get(a.points);
  if (known) return known;
  const out: Piece[] = [], pts = a.points;
  let km = 0, sec = 0, beats = 0, hrSec = 0, at = 0, cut = false, ele = pts[0]?.ele ?? 0;
  const close = (end: number) => {
    if (km >= LEARN.PIECE_KM && sec > 0) {
      const up = end - ele;
      out.push({ km, sec, up, slope: 0, hr: hrSec >= sec * 0.6 ? beats / hrSec : null, at, cut });
      cut = false;
    }
    at += sec; km = 0; sec = 0; beats = 0; hrSec = 0; ele = end;
  };
  if (pts.some((p) => p.ele !== 0)) {
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1], dt = (Date.parse(p.time ?? '') - Date.parse(q.time ?? '')) / 1000;
      if (!(dt > 0)) continue;
      if (dt > 60 || p.pausedMs) { close(q.ele); ele = p.ele; cut = true; continue; }
      const d = haversineKm(q.lat, q.lon, p.lat, p.lon);
      if (d / dt < 0.00025) continue; // arrêt : moins de 0,9 km/h
      km += d; sec += dt;
      if (p.hr) { beats += p.hr * dt; hrSec += dt; }
      if (km >= LEARN.PIECE_KM) close(p.ele);
    }
  }
  // Pente lue sur trois morceaux : quelques mètres d'erreur d'altitude ne font pas d'un plat une montée
  const wide = out.map((p, i) => { const v = [!p.cut && out[i - 1], p, !out[i + 1]?.cut && out[i + 1]].filter((x): x is Piece => !!x); return Math.max(-45, Math.min(45, sum(v, (x) => x.up) / sum(v, (x) => x.km) / 10)); });
  out.forEach((p, i) => { p.slope = wide[i]; });
  cache.set(pts, out);
  return out;
}

/** Part de l'échelle cardiaque, comme les zones : FC de réserve si la FC de repos est connue, sinon % de la FC max. */
const inHr = (hr: number | null, ref: HrRef, lo: number, hi: number) => hr !== null && hr >= hrAt(ref, lo) && hr < hrAt(ref, hi);

/** Allure (s/km) sur le plat en zone 2, sur 8 min au moins. */
function easyPaceOf(a: ActivityRecord, ref: HrRef): number | null {
  const v = pieces(a).filter((p) => p.at >= LEARN.WARMUP_SEC && Math.abs(p.slope) < LEARN.FLAT && inHr(p.hr, ref, 0.6, 0.7)), sec = sum(v, (p) => p.sec);
  return sec >= 480 ? sec / sum(v, (p) => p.km) : null;
}
/** Vitesse de montée (m/h) en zones 2 et 3, sur 80 m de D+ et 5 min au moins. */
function climbOf(a: ActivityRecord, ref: HrRef): number | null {
  const v = pieces(a).filter((p) => p.at >= LEARN.WARMUP_SEC && p.slope >= LEARN.CLIMB && inHr(p.hr, ref, 0.6, 0.8)), up = sum(v, (p) => p.up), sec = sum(v, (p) => p.sec);
  return up >= 80 && sec >= 300 ? (up / sec) * 3600 : null;
}
/** Meilleures 30 minutes d'affilée, sur terrain roulant et à FC élevée (zone 4 au moins) : un vrai effort de seuil, pas un footing. En s/km. */
function hardHalfHourOf(a: ActivityRecord, ref: HrRef): number | null {
  const v = pieces(a);
  let best: number | null = null, i = 0, sec = 0;
  for (let j = 0; j < v.length; j++) {
    if (v[j].cut) { i = j; sec = 0; }
    sec += v[j].sec;
    while (sec - v[i].sec >= 1800) sec -= v[i++].sec;
    if (sec < 1800) continue;
    const w = v.slice(i, j + 1), km = sum(w, (p) => p.km), hr = sum(w, (p) => (p.hr ?? 0) * p.sec) / sec;
    if (hr < hrAt(ref, 0.8) || sum(w, (p) => Math.abs(p.up)) / km > 25 || sum(w, (p) => p.up) / km < -5) continue;
    if (best === null || sec / km < best) best = sec / km;
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------------
// Repères d'entraînement

export type RefId = 'easy' | 'climb' | 'threshold' | 'vma';
export interface LearnedRef {
  id: RefId;
  value: number;          // s/km (easy, threshold), m/h (climb), km/h (vma)
  saved?: number;         // valeur du profil
  earlier?: number;       // même mesure, 4 semaines plus tôt
  from: { id: string; date: string }[]; // sorties qui l'expliquent
  patch: Partial<AthleteProfile> | null; // null : rien à changer
}
export interface Refs4w { refs: LearnedRef[]; missing: string[]; nextDate: string | null }

/** Mesures des 28 derniers jours, comparées au profil. `patch` absent tant que le dernier point a moins de 28 jours. */
export function learnedRefs(profile: AthleteProfile, activities: ActivityRecord[], ref: HrRef | undefined, today: string): Refs4w {
  const next = profile.refsAt ? addDays(profile.refsAt, LEARN.WINDOW) : null, nextDate = next && next > today ? next : null;
  const missing: string[] = [], refs: LearnedRef[] = [];
  if (!hrMax(ref)) return { refs, missing: ['Sans fréquence cardiaque, une allure ne dit rien de l’effort : il me faut des sorties avec la FC.'], nextDate };
  const start = addDays(today, -LEARN.WINDOW), before = addDays(today, -2 * LEARN.WINDOW);
  const feet = activities.filter((a) => onFoot(a.sport) && a.source !== 'demo' && day(a) > before && day(a) <= today);
  const read = (f: (a: ActivityRecord, r: HrRef) => number | null) => {
    const v = feet.flatMap((a) => { const x = f(a, ref!); return x === null ? [] : [{ id: a.id, date: day(a), x }]; });
    return { now: v.filter((o) => o.date > start), old: v.filter((o) => o.date <= start) };
  };
  const moved = (value: number, saved?: number) => !saved || Math.abs(value / saved - 1) >= LEARN.CHANGE;
  const add = (id: 'easy' | 'climb', f: (a: ActivityRecord, r: HrRef) => number | null, key: 'easyPaceSecKm' | 'climbMh', step: number, need: string) => {
    const { now, old } = read(f);
    if (now.length < LEARN.MIN_OUTINGS) { missing.push(`${need} : ${now.length} sur ${LEARN.MIN_OUTINGS} en 4 semaines.`); return; }
    const value = Math.round(median(now.map((o) => o.x)) / step) * step, saved = profile[key];
    refs.push({ id, value, saved, earlier: old.length >= LEARN.MIN_OUTINGS ? Math.round(median(old.map((o) => o.x)) / step) * step : undefined, from: now, patch: !nextDate && moved(value, saved) ? { [key]: value } : null });
  };
  add('easy', easyPaceOf, 'easyPaceSecKm', 1, 'Sorties avec 8 min sur le plat en zone 2');
  add('climb', climbOf, 'climbMh', 10, 'Sorties avec 80 m de montée en endurance');

  // Un effort tenu prouve un niveau minimum : il peut relever le seuil et la VMA, jamais les baisser
  const hard = read(hardHalfHourOf).now.sort((a, b) => a.x - b.x)[0];
  if (hard) {
    const pace = Math.round(hard.x), vma = Math.floor((3600 / hard.x / 0.92) * 10) / 10, from = [hard];
    if (!profile.thresholdPaceSecKm || pace < profile.thresholdPaceSecKm * (1 - LEARN.CHANGE)) refs.push({ id: 'threshold', value: pace, saved: profile.thresholdPaceSecKm, from, patch: nextDate ? null : { thresholdPaceSecKm: pace } });
    if (vma <= REF_LIMITS.vmaKmh.max && vma >= REF_LIMITS.vmaKmh.min && (!profile.vmaKmh || vma > profile.vmaKmh * (1 + LEARN.CHANGE))) refs.push({ id: 'vma', value: vma, saved: profile.vmaKmh, from, patch: nextDate ? null : { vmaKmh: vma } });
  }
  return { refs, missing, nextDate };
}

// ---------------------------------------------------------------------------------------------------------------------
// Temps de course

const EDGES = [-20, -10, -3, 3, 10, 20], MID = [-25, -15, -6, 0, 6, 15, 25];
const BAND_TEXT = ['en descente à plus de 20 %', 'en descente de 10 à 20 %', 'en descente douce', 'sur le plat', 'en montée douce', 'en montée de 10 à 20 %', 'en montée à plus de 20 %'];
const bandOf = (slope: number) => { const i = EDGES.findIndex((e) => slope < e); return i < 0 ? EDGES.length : i; };

/** Quantile pondéré par la distance. */
function quantile(v: { kmh: number; km: number }[], q: number): number {
  const s = [...v].sort((a, b) => a.kmh - b.kmh), goal = sum(s, (x) => x.km) * q;
  let t = 0;
  for (const x of s) { t += x.km; if (t >= goal) return x.kmh; }
  return s[s.length - 1].kmh;
}

export interface RaceEstimate { lowMin: number; highMin: number; outings: number; longestMin: number; holeKm: number }

/**
 * Fourchette, à partir de ta vitesse mesurée sur chaque pente : ta vitesse des bons jours (3e quartile) avec peu de fatigue, puis ta vitesse
 * médiane avec plus de fatigue. L'allure de seuil, si elle est connue, donne ce que tu peux tenir un jour de course. Arrêts longs non comptés.
 */
export function raceEstimate(race: TargetRace | undefined, activities: ActivityRecord[], today: string, thresholdPaceSecKm?: number): { ok: RaceEstimate } | { missing: string } {
  if (!race) return { missing: 'Ajoute le GPX de la course dans Plan › Programme : sans son profil, je n’estime rien.' };
  if (!race.profile || race.profile.length < 2) return { missing: 'Le GPX de la course n’a pas d’altitudes : impossible d’estimer un temps.' };
  const feet = activities.filter((a) => onFoot(a.sport) && a.source !== 'demo' && day(a) <= today), since = addDays(today, -LEARN.RACE_DAYS);
  const used = feet.filter((a) => day(a) > since && pieces(a).length >= 10);
  if (used.length < LEARN.RACE_OUTINGS) return { missing: `Il me faut ${LEARN.RACE_OUTINGS} sorties à pied avec trace en 8 semaines : tu en as ${used.length}.` };
  if (!feet.some((a) => day(a) <= addDays(today, -LEARN.WINDOW))) return { missing: 'Il me faut 28 jours de sorties avant d’estimer un temps.' };

  const seen = EDGES.concat(Infinity).map((): { kmh: number; km: number }[] => []);
  used.forEach((a) => pieces(a).forEach((p) => seen[bandOf(p.slope)].push({ kmh: (p.km / p.sec) * 3600, km: p.km })));
  const measured = seen.map((v) => sum(v, (x) => x.km) >= 1);
  if (!measured[3]) return { missing: 'Il me faut au moins 1 km de plat dans tes sorties.' };
  // Pente jamais courue : la pente mesurée la plus proche, corrigée par le coût de la pente
  const speed = (b: number, q: number) => {
    const k = measured.map((m, i) => ({ m, i })).filter((x) => x.m).sort((x, y) => Math.abs(x.i - b) - Math.abs(y.i - b))[0].i;
    return quantile(seen[k], q) * (k === b ? 1 : Math.min(1, gradeCostRatio(MID[k]) / gradeCostRatio(MID[b])));
  };
  const km = Array(MID.length).fill(0) as number[], prof = race.profile, scale = race.distanceKm / (prof[prof.length - 1].km - prof[0].km || 1);
  for (let i = 1; i < prof.length; i++) { const d = prof[i].km - prof[i - 1].km; if (d > 0) km[bandOf((prof[i].ele - prof[i - 1].ele) / d / 10)] += d * scale; }
  const holes = km.map((d, i) => (measured[i] ? 0 : d)), holeKm = sum(holes, (d) => d);
  if (holeKm > race.distanceKm * LEARN.HOLE) return { missing: `La course fait ${Math.round(Math.max(...holes))} km ${BAND_TEXT[holes.indexOf(Math.max(...holes))]}, une pente absente de tes 8 dernières semaines.` };

  const hours = (q: number) => km.reduce((t, d, i) => (d ? t + d / speed(i, q) : t), 0);
  const typical = median(used.map((a) => a.durationSec)) / 3600, longest = Math.max(...used.map((a) => a.durationSec)) / 3600;
  const easy = hours(0.5), good = hours(0.75), [little, more] = LEARN.FATIGUE;
  let low = good * (good / typical) ** little, high = easy * Math.max(1, easy / typical) ** more;
  if (thresholdPaceSecKm) {
    const share = quantile(seen[3], 0.75) / (3600 / thresholdPaceSecKm), raced = good * share * (Math.max(good * share, 0.5) / 0.5) ** little;
    low = Math.min(low, raced);
    if (easy < 2) high = Math.max(low * 1.08, raced * 1.1);
  } else if (easy < 2) return { missing: 'Course courte : tu la courras plus vite que tes sorties. Fais le test de 30 min (Plan › Séances types) et je pourrai l’estimer.' };
  high = Math.max(high * (1 + 0.05 * Math.max(0, Math.log2(easy / longest))), easy < 2 ? 0 : low * 1.12); // bien plus long que tout ce que tu as fait : plus incertain
  const step = low > 4 ? 10 : easy < 2 ? 1 : 5;
  return { ok: { lowMin: Math.floor((low * 60) / step) * step, highMin: Math.ceil((high * 60) / step) * step, outings: used.length, longestMin: Math.round(longest * 60), holeKm: Math.round(holeKm) } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Point faible

/** Plus grande montée d'un seul tenant (une perte de 25 m la coupe). */
function biggestClimb(eles: number[]): number {
  let low = eles[0] ?? 0, high = low, best = 0;
  for (const e of eles) { if (e < low || high - e > 25) { low = e; high = e; } else high = Math.max(high, e); best = Math.max(best, high - low); }
  return best;
}
const elesOf = (a: ActivityRecord) => { let e = 0; return [0, ...pieces(a).map((p) => (e += p.up))]; };

/** Perte de vitesse par battement entre les deux moitiés, échauffement exclu et sur terrain roulant seulement (10 min dans chacune) : monter puis descendre ne dit rien de la fatigue. null : trop court, trop pentu ou sans FC. */
function driftOf(a: ActivityRecord): number | null {
  const v = pieces(a).filter((p) => p.at >= LEARN.WARMUP_SEC && p.hr !== null && Math.abs(p.slope) < 5);
  if (a.durationSec < 4500 || !v.length) return null; // 1 h 15
  const mid = v[0].at + (v[v.length - 1].at - v[0].at) / 2;
  const eff = (w: Piece[]) => sum(w, (p) => p.km * gradeCostRatio(p.slope)) / sum(w, (p) => p.hr! * p.sec);
  const a1 = v.filter((p) => p.at < mid), a2 = v.filter((p) => p.at >= mid);
  return sum(a1, (p) => p.sec) >= 600 && sum(a2, (p) => p.sec) >= 600 ? 1 - eff(a2) / eff(a1) : null;
}

export interface WeakPoint { kind: 'endurance' | 'montee' | 'descente'; title: string; why: string; advice: string; swap: { before: PlannedSession; after: PlannedSession } | null }

const WORK = {
  montee: { title: 'Montée en endurance', text: 'Choisis une montée longue et régulière. 10 min tranquilles, puis monte sans jamais t’essouffler, en marchant dès que la pente l’impose. Redescends doucement.' },
  descente: { title: 'Descente souple', text: '15 min tranquilles, puis 6 descentes faciles d’environ 2 min : petits pas rapides, buste au-dessus des pieds, regard loin devant. Remonte en marchant.' }
};
/** Remplace la prochaine séance facile (jamais la plus longue de la semaine, ni en affûtage) : même durée, même intensité, retour possible. */
function swapFor(kind: 'montee' | 'descente', sessions: PlannedSession[], today: string): WeakPoint['swap'] {
  const { title, text } = WORK[kind], end = addDays(today, 7);
  if (sessions.some((s) => Object.values(WORK).some((w) => w.title === s.title) && s.date > addDays(today, -7) && s.date < end && s.status !== 'missed')) return null; // déjà une cette semaine
  const before = sessions.filter((s) => s.status === 'planned' && s.date >= today && s.date < end && onFoot(s.sport) && s.phase === 'developpement' && ['Z1', 'Z2'].includes(s.intensityZone) && !s.replaced && !s.title.startsWith('Jalon'))
    .filter((s) => sessions.some((x) => x.id !== s.id && weekStart(x.date) === weekStart(s.date) && onFoot(x.sport) && x.targetDurationMin > s.targetDurationMin))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return before ? { before, after: { ...before, title, sessionType: kind, description: `${text} À la place de « ${before.title} », même durée.`, exercises: undefined, replaced: keep(before) } } : null;
}

/** Une seule priorité à la fois : d'abord l'endurance, puis la montée que demande la course, puis la descente. */
export function weakPoint(activities: ActivityRecord[], sessions: PlannedSession[], ref: HrRef | undefined, race: TargetRace | undefined, today: string, rested: boolean): WeakPoint | null {
  const feet = activities.filter((a) => onFoot(a.sport) && a.source !== 'demo' && day(a) > addDays(today, -42) && day(a) <= today).sort((a, b) => b.date.localeCompare(a.date));
  const drifts = feet.flatMap((a) => driftOf(a) ?? []).slice(0, 3), tiring = drifts.filter((d) => d > LEARN.DRIFT);
  if (tiring.length >= 2 && ref) {
    return { kind: 'endurance', title: 'L’endurance', swap: null, why: `Sur ${tiring.length} de tes ${drifts.length} dernières sorties longues, tu as perdu environ ${Math.round(median(tiring) * 100)} % de vitesse à battements égaux dans la seconde moitié. La chaleur y est parfois pour quelque chose.`,
      advice: `Cours tes sorties longues sous ${hrAt(ref, 0.7)} battements par minute, surtout la première heure.` };
  }
  const month = feet.filter((a) => day(a) > addDays(today, -LEARN.WINDOW)), swap = (k: 'montee' | 'descente') => (rested ? swapFor(k, sessions, today) : null);
  if (!month.length) return null;
  const asked = race?.profile ? biggestClimb(race.profile.map((p) => p.ele)) : 0, done = Math.max(...month.map((a) => biggestClimb(elesOf(a))));
  if (asked >= 300 && done < asked / 2) {
    return { kind: 'montee', title: 'La montée longue', swap: swap('montee'), why: `Ta course a une montée de ${Math.round(asked / 10) * 10}\u00a0m d’un seul tenant. Ta plus grande en 4 semaines : ${Math.round(done / 10) * 10}\u00a0m.`, advice: 'Une montée longue par semaine, en endurance, à la place d’une sortie facile.' };
  }
  const all = month.flatMap(pieces), down = all.filter((p) => p.slope <= -LEARN.FLAT && p.slope > -10), flat = all.filter((p) => Math.abs(p.slope) < LEARN.FLAT);
  const kmh = (v: Piece[]) => median(v.map((p) => (p.km / p.sec) * 3600));
  if (sum(down, (p) => p.km) >= 3 && sum(flat, (p) => p.km) >= 3 && kmh(down) < kmh(flat)) {
    return { kind: 'descente', title: 'La descente', swap: swap('descente'), why: `En descente douce (3 à 10 %), tu vas moins vite que sur le plat, alors qu’elle demande moins d’effort. Un terrain technique suffit parfois à l’expliquer.`, advice: 'Des descentes faciles et courtes, une fois par semaine, pour apprendre à ne plus freiner.' };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bilan de la semaine

export interface WeekReview { start: string; planned: number; done: number; plannedMin: number; doneMin: number; easy: { ok: number; of: number } | null; nextMin: number; nextCount: number }

/** Le dimanche : la semaine qui finit. Les autres jours : la dernière semaine complète. null : rien de prévu ni de fait. */
export function weekReview(sessions: PlannedSession[], activities: ActivityRecord[], ref: HrRef | undefined, today: string): WeekReview | null {
  const start = addDays(today, 1) === weekStart(addDays(today, 1)) ? weekStart(today) : addDays(weekStart(today), -7), next = addDays(start, 7);
  const inWeek = (d: string, from: string) => d.slice(0, 10) >= from && d.slice(0, 10) < addDays(from, 7);
  const plan = sessions.filter((s) => s.status !== 'rest' && inWeek(s.date, start)), acts = activities.filter((a) => inWeek(a.date, start)), coming = sessions.filter((s) => s.status !== 'rest' && s.status !== 'missed' && inWeek(s.date, next));
  if (!plan.length && !acts.length) return null;
  const easy = plan.filter((s) => s.status === 'completed' && (s.intensityZone === 'Z1' || s.intensityZone === 'Z2')).flatMap((s) => {
    const a = acts.find((x) => x.id === s.completedActivityId), z = a && hrZoneSeconds(a, ref), all = z ? sumZones(z) : 0;
    return z && all ? [(z.Z1 + z.Z2) / all >= 0.7] : [];
  });
  return {
    start, planned: plan.length, done: plan.filter((s) => s.status === 'completed').length, plannedMin: sum(plan, (s) => s.targetDurationMin), doneMin: Math.round(sum(acts, (a) => a.durationSec) / 60),
    easy: easy.length ? { ok: easy.filter(Boolean).length, of: easy.length } : null, nextMin: sum(coming, (s) => s.targetDurationMin), nextCount: coming.length
  };
}

/** Séance prévue et séance faite : part du temps à l'intensité demandée. Un constat ; une seule sortie ne change jamais le plan. */
export function intensityLine(zone: string, pct: Record<(typeof HR_ZONES)[number], number>, durationMin: number): string {
  const i = HR_ZONES.indexOf(zone as 'Z1');
  if (i <= 1) { const v = pct.Z1 + pct.Z2; return `Prévue facile : ${v} % du temps en zones 1 et 2${v >= 70 ? ', comme demandé.' : '. Le reste était trop rapide pour une séance facile.'}`; }
  return `Prévue en zone ${i + 1} : ${Math.round((sum(HR_ZONES.slice(i), (z) => pct[z]) / 100) * durationMin)} min à cette intensité ou au-dessus.`;
}
