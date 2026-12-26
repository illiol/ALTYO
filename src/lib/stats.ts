import { ActivityRecord, PlannedSession, SportId, TrackPoint } from '../types/altyo';
import { haversineKm } from './gpxParser';
import { weekStart } from '../domain/planCalendar';
import { trendPct } from '../domain/weeklySummary';

const FOOT_SPORTS: SportId[] = ['running', 'trail'];
export const STANDARD_DISTANCES = [
  { km: 1, label: '1 km' },
  { km: 5, label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 21.0975, label: 'Semi-marathon' },
  { km: 42.195, label: 'Marathon' }
];

/**
 * Meilleur temps (s) pour couvrir `targetKm` d'un seul tenant dans la trace (fenêtre glissante, O(n)).
 * Le temps est interpolé à la distance exacte. null si la trace est plus courte ou non datée.
 */
export function bestEffortSec(points: TrackPoint[], targetKm: number): number | null {
  const n = points.length;
  if (n < 2 || !points[0].time) return null;
  const cum = new Float64Array(n);
  const t = new Float64Array(n);
  t[0] = Date.parse(points[0].time);
  for (let i = 1; i < n; i++) {
    cum[i] = cum[i - 1] + haversineKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
    t[i] = points[i].time ? Date.parse(points[i].time!) : NaN;
    if (Number.isNaN(t[i])) return null;
  }
  if (cum[n - 1] < targetKm) return null;

  let best = Infinity;
  let j = 0;
  for (let i = 0; i < n; i++) {
    while (j < n && cum[j] - cum[i] < targetKm) j++;
    if (j >= n) break;
    // interpolation du passage à la distance cible entre j-1 et j
    const seg = cum[j] - cum[j - 1];
    const frac = seg > 0 ? (cum[i] + targetKm - cum[j - 1]) / seg : 1;
    const tEnd = t[j - 1] + frac * (t[j] - t[j - 1]);
    best = Math.min(best, tEnd - t[i]);
  }
  return Number.isFinite(best) ? Math.round(best / 1000) : null;
}

export interface RecordEntry {
  label: string;
  value: number; // km, m ou s selon `unit`
  unit: 'km' | 'm' | 's';
  activityId: string;
  activityTitle: string;
  date: string;
}

export interface SportRecords {
  sport: SportId;
  count: number;
  records: RecordEntry[];
}

function maxBy(acts: ActivityRecord[], f: (a: ActivityRecord) => number) {
  return acts.reduce<ActivityRecord | null>((best, a) => (f(a) > (best ? f(best) : 0) ? a : best), null);
}

const entry = (label: string, value: number, unit: RecordEntry['unit'], a: ActivityRecord): RecordEntry => ({
  label,
  value,
  unit,
  activityId: a.id,
  activityTitle: a.title,
  date: a.date
});

/** Records personnels par sport : plus longue distance, plus gros D+, plus longue durée ; meilleurs temps (course à pied/trail). */
export function computeRecords(activities: ActivityRecord[]): SportRecords[] {
  const bySport = new Map<SportId, ActivityRecord[]>();
  for (const a of activities) bySport.set(a.sport, [...(bySport.get(a.sport) || []), a]);

  return [...bySport.entries()]
    .map(([sport, acts]) => {
      const records: RecordEntry[] = [];
      const dist = maxBy(acts, (a) => a.distanceKm);
      if (dist) records.push(entry('Plus longue distance', dist.distanceKm, 'km', dist));
      const dplus = maxBy(acts, (a) => a.elevationGainM);
      if (dplus) records.push(entry('Plus gros D+', dplus.elevationGainM, 'm', dplus));
      const dur = maxBy(acts, (a) => a.durationSec);
      if (dur) records.push(entry('Plus longue durée', dur.durationSec, 's', dur));

      if (FOOT_SPORTS.includes(sport)) {
        for (const d of STANDARD_DISTANCES) {
          let best: RecordEntry | null = null;
          for (const a of acts) {
            if (a.distanceKm < d.km * 0.98) continue; // évite de parcourir les traces trop courtes
            const sec = bestEffortSec(a.points, d.km);
            if (sec != null && (!best || sec < best.value)) best = entry(`Meilleur ${d.label}`, sec, 's', a);
          }
          if (best) records.push(best);
        }
      }
      return { sport, count: acts.length, records };
    })
    .sort((a, b) => b.count - a.count);
}

export interface WeekSummary {
  week: string; // lundi
  plannedSessions: number;
  completedSessions: number;
  plannedMin: number;
  plannedKm: number;
  doneMin: number;
  doneKm: number;
  doneElevationM: number;
  activityCount: number;
}

/** Prévu (séances de l'agenda, hors repos) vs réalisé (activités enregistrées), par semaine, de la plus récente à la plus ancienne. */
export function weeklyPlannedVsDone(
  sessions: PlannedSession[],
  activities: ActivityRecord[],
  today: string,
  weeks = 8
): WeekSummary[] {
  const current = weekStart(today);
  const list: WeekSummary[] = [];
  for (let k = 0; k < weeks; k++) {
    const d = new Date(`${current}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * k);
    list.push({
      week: d.toISOString().slice(0, 10),
      plannedSessions: 0,
      completedSessions: 0,
      plannedMin: 0,
      plannedKm: 0,
      doneMin: 0,
      doneKm: 0,
      doneElevationM: 0,
      activityCount: 0
    });
  }
  const byWeek = new Map(list.map((w) => [w.week, w]));
  for (const s of sessions) {
    const w = byWeek.get(weekStart(s.date));
    if (!w || s.status === 'rest') continue;
    w.plannedSessions++;
    if (s.status === 'completed') w.completedSessions++;
    w.plannedMin += s.targetDurationMin;
    w.plannedKm += s.targetDistanceKm ?? 0;
  }
  for (const a of activities) {
    const w = byWeek.get(weekStart(a.date));
    if (!w) continue;
    w.activityCount++;
    w.doneMin += a.durationSec / 60;
    w.doneKm += a.distanceKm;
    w.doneElevationM += a.elevationGainM;
  }
  return list.map((w) => ({
    ...w,
    doneMin: Math.round(w.doneMin),
    doneKm: Math.round(w.doneKm * 10) / 10,
    plannedKm: Math.round(w.plannedKm * 10) / 10,
    doneElevationM: Math.round(w.doneElevationM)
  }));
}

/** Part de la durée prévue réalisée, en % ; null sans prévu, et pour la semaine en cours sans activité (pas de « 0 % » trompeur). */
export function weekPct(w: WeekSummary, isCurrent: boolean): number | null {
  return w.plannedMin > 0 && (!isCurrent || w.doneMin > 0) ? Math.round((w.doneMin / w.plannedMin) * 100) : null;
}
export const inTarget = (pct: number | null) => pct != null && pct >= 80 && pct <= 120;

export interface BilanStats {
  doneMin: number;
  doneKm: number;
  doneElevationM: number;
  weeksInTarget: number;
  weeksCounted: number; // semaines terminées avec un prévu
  sessionsDone: number;
  sessionsPlanned: number;
  regularityPct: number | null;
  streak: number; // semaines terminées consécutives dans la cible, de la plus récente à la plus ancienne
  elevationTrendPct: number | null; // moitié récente vs moitié ancienne des semaines terminées
}

/** Chiffres clés d'une liste de semaines (la plus récente d'abord, la première = semaine en cours, exclue des taux car inachevée). */
export function bilanStats(weeks: WeekSummary[]): BilanStats {
  const sum = (f: (w: WeekSummary) => number) => weeks.reduce((t, w) => t + f(w), 0);
  const done = weeks.slice(1); // semaines terminées
  const counted = done.filter((w) => w.plannedMin > 0);
  const pcts = done.map((w) => weekPct(w, false));
  let streak = 0;
  for (const p of pcts) { if (inTarget(p)) streak++; else break; }
  const sessionsPlanned = counted.reduce((t, w) => t + w.plannedSessions, 0);
  const sessionsDone = counted.reduce((t, w) => t + w.completedSessions, 0);
  let trend: number | null = null;
  if (done.length >= 4) {
    const half = Math.floor(done.length / 2);
    const mean = (l: WeekSummary[]) => l.reduce((t, w) => t + w.doneElevationM, 0) / l.length;
    const recent = mean(done.slice(0, half)), older = mean(done.slice(done.length - half));
    trend = trendPct(recent, older);
  }
  return {
    doneMin: sum((w) => w.doneMin),
    doneKm: Math.round(sum((w) => w.doneKm) * 10) / 10,
    doneElevationM: sum((w) => w.doneElevationM),
    weeksInTarget: pcts.filter(inTarget).length,
    weeksCounted: counted.length,
    sessionsDone,
    sessionsPlanned,
    regularityPct: sessionsPlanned > 0 ? Math.round((sessionsDone / sessionsPlanned) * 100) : null,
    streak,
    elevationTrendPct: trend
  };
}

/** Un record est « nouveau » s'il date de moins de `days` jours. */
export function isRecentRecord(date: string, today: string, days = 30): boolean {
  const d = (Date.parse(`${today.slice(0, 10)}T00:00:00Z`) - Date.parse(`${date.slice(0, 10)}T00:00:00Z`)) / 86400000;
  return d >= 0 && d <= days;
}

/** Heures prévues par jour (lundi d'abord) pour la semaine commençant le lundi `startDay`, hors repos. */
export function plannedHoursByDay(sessions: PlannedSession[], startDay: string): number[] {
  const out = Array(7).fill(0);
  const t0 = Date.parse(`${startDay}T00:00:00Z`);
  for (const s of sessions) {
    if (s.status === 'rest') continue;
    const i = Math.round((Date.parse(`${s.date.slice(0, 10)}T00:00:00Z`) - t0) / 86400000);
    if (i >= 0 && i < 7) out[i] += s.targetDurationMin / 60;
  }
  return out;
}

/** « aujourd'hui », « il y a 3 jours », « il y a 2 mois », « il y a 1 an » ; chaîne vide si la date est dans le futur. */
export function ageLabel(date: string, today: string): string {
  const d = Math.round((Date.parse(`${today.slice(0, 10)}T00:00:00Z`) - Date.parse(`${date.slice(0, 10)}T00:00:00Z`)) / 86400000);
  if (d < 0) return '';
  if (d === 0) return 'aujourd’hui';
  if (d < 30) return `il y a ${d} jour${d > 1 ? 's' : ''}`;
  if (d < 365) return `il y a ${Math.floor(d / 30)} mois`;
  const y = Math.floor(d / 365);
  return `il y a ${y} an${y > 1 ? 's' : ''}`;
}

export interface PeriodTotals { count: number; km: number; durationMin: number; elevM: number; load: number }
export interface PeriodCompare { current: PeriodTotals; previous: PeriodTotals }

/** Totaux des `days` derniers jours (aujourd'hui inclus) et des `days` jours précédents, d'après les sorties réelles. */
export function periodCompare(activities: ActivityRecord[], days: number, today: string): PeriodCompare {
  const day = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) - offset * 86400000).toISOString().slice(0, 10);
  const curFrom = day(days - 1), prevFrom = day(2 * days - 1);
  const zero = (): PeriodTotals => ({ count: 0, km: 0, durationMin: 0, elevM: 0, load: 0 });
  const r: PeriodCompare = { current: zero(), previous: zero() };
  for (const a of activities) {
    const d = a.date.slice(0, 10);
    const t = d >= curFrom && d <= today ? r.current : d >= prevFrom && d < curFrom ? r.previous : null;
    if (!t) continue;
    t.count++; t.km += a.distanceKm || 0; t.durationMin += (a.durationSec || 0) / 60; t.elevM += a.elevationGainM || 0; t.load += a.trainingLoad || 0;
  }
  for (const t of [r.current, r.previous]) { t.km = Math.round(t.km * 10) / 10; t.durationMin = Math.round(t.durationMin); t.elevM = Math.round(t.elevM); t.load = Math.round(t.load); }
  return r;
}

export interface MonthTotals { month: string; count: number; km: number; min: number; elevM: number }

/** Les 12 mois d'une année civile, d'après les sorties enregistrées. */
export function monthlyTotals(activities: ActivityRecord[], year: number): MonthTotals[] {
  const out = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, count: 0, km: 0, min: 0, elevM: 0 }));
  for (const a of activities) {
    if (a.date.slice(0, 4) !== String(year)) continue;
    const m = out[Number(a.date.slice(5, 7)) - 1];
    m.count++; m.km += a.distanceKm || 0; m.min += (a.durationSec || 0) / 60; m.elevM += a.elevationGainM || 0;
  }
  return out;
}

export interface YearTotals { count: number; km: number; min: number; elevM: number; longestKm: number }

/** Depuis le 1er janvier, et l'année d'avant arrêtée au même jour : une année entamée ne se compare pas à une année entière. */
export function yearCompare(activities: ActivityRecord[], today: string): { current: YearTotals; previous: YearTotals } {
  const year = Number(today.slice(0, 4)), day = today.slice(5, 10);
  const total = (y: number) => activities.reduce<YearTotals>((t, a) => {
    if (a.date.slice(0, 4) !== String(y) || a.date.slice(5, 10) > day) return t;
    return { count: t.count + 1, km: t.km + (a.distanceKm || 0), min: t.min + (a.durationSec || 0) / 60, elevM: t.elevM + (a.elevationGainM || 0), longestKm: Math.max(t.longestKm, a.distanceKm || 0) };
  }, { count: 0, km: 0, min: 0, elevM: 0, longestKm: 0 });
  return { current: total(year), previous: total(year - 1) };
}

/** Meilleur temps sur `km` dans chacune des dernières sorties assez longues du sport, de la plus ancienne à la plus récente. */
export function effortHistory(activities: ActivityRecord[], sport: SportId, km: number, n = 6): { id: string; date: string; sec: number }[] {
  const out: { id: string; date: string; sec: number }[] = [];
  for (const a of [...activities].sort((x, y) => y.date.localeCompare(x.date))) {
    if (out.length === n) break;
    if (a.sport !== sport || a.distanceKm < km * 0.98) continue;
    const sec = bestEffortSec(a.points, km);
    if (sec != null) out.push({ id: a.id, date: a.date, sec });
  }
  return out.reverse();
}
