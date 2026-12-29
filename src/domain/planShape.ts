// Ce que la course préparée change dans le programme : sortie longue, D+, affûtage, délai. Règles fixes et lisibles, réglages initiaux
// à ajuster avec l'expérience. Testé par src/tests/planCoherence.test.ts, qui juge les programmes comme le ferait un entraîneur.
import { formatDuration, formatNumber } from '../lib/format';
import { paceMinPerKm } from '../lib/performance';
import type { DaySlot, PlannedSession, SportId, TrainingProgram } from '../types/altyo';
import { fromIso, weekStart } from './planCalendar';

export const dayDiff = (a: string, b: string) => Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86400000);

/**
 * Semaines restantes avant la course, en semaines du calendrier : 0 = semaine de la course. Une course du lundi au vendredi laisse une semaine
 * trop courte pour s'alléger : elle est réunie à la précédente.
 */
export const weeksToRace = (date: string, goal: string) => Math.max(0, dayDiff(weekStart(date), weekStart(goal)) / 7 - (dayDiff(weekStart(goal), goal) < 5 ? 1 : 0));

type Goal = Pick<TrainingProgram, 'sport' | 'goalDistanceKm' | 'goalElevationGainM' | 'easyPaceSecKm'>;
/** Allure d'endurance du programme : celle mesurée sur les sorties, sinon la référence du sport (min/km). */
export const planPace = (p: Pick<TrainingProgram, 'sport' | 'easyPaceSecKm'>) => ((p.sport === 'running' || p.sport === 'trail') && p.easyPaceSecKm ? p.easyPaceSecKm / 60 : paceMinPerKm(p.sport));

/** Durée estimée de la course, en minutes : allure d'endurance de référence, 100 m de D+ comptés comme 1 km à pied, 700 m/h de D+ à vélo. null : distance ou allure inconnue. */
export function raceMinutes(p: Goal): number | null {
  const pace = planPace(p), km = p.goalDistanceKm, gain = p.goalElevationGainM ?? 0;
  if (!km || !pace) return null;
  return Math.round(p.sport === 'running' || p.sport === 'trail' ? (km + gain / 100) * pace : km * pace + (gain * 60) / 700);
}

/** Semaines d'affûtage : deux dès 2 h 30 de course, sinon une ; jamais plus d'un tiers du programme. */
export const taperWeeks = (raceMin: number | null, totalWeeks: number) => Math.min(raceMin !== null && raceMin >= 150 ? 2 : 1, Math.max(1, Math.floor(totalWeeks / 3)));

/** Part de la sortie longue dans la semaine : elle grandit jusqu'à la dernière semaine pleine pour les courses longues. `progress` va de 0 à 1. */
export function longShare(raceMin: number | null, sessionsPerWeek: number, progress: number): number {
  if (sessionsPerWeek === 1) return 1;
  const goal = raceMin === null ? 0.35 : raceMin < 90 ? 0.3 : raceMin < 180 ? 0.35 : raceMin < 360 ? 0.42 : 0.5;
  const share = Math.min(0.35, goal) + (goal - Math.min(0.35, goal)) * progress;
  return sessionsPerWeek === 2 ? Math.max(0.6, share) : share;
}

/** Durée la plus longue d'une sortie, en minutes : au-delà, la fatigue coûte plus que la séance n'apporte. */
export const maxLongMin = (sport: SportId) => (sport === 'running' ? 165 : sport === 'trail' ? 300 : 360);

/** Séances intenses par semaine, selon le nombre de séances. Pour une course encore à plus de 16 semaines : une semaine sur deux au plus. */
export const hardPerWeek = (sessionsPerWeek: number, week: number, farFromRace: boolean) =>
  sessionsPerWeek === 1 || (sessionsPerWeek === 2 && farFromRace) ? 0 : farFromRace ? week % 2 : sessionsPerWeek <= 4 ? 1 : 2;

/** Jours par défaut (1 = lundi), quand aucun créneau n'est donné : sortie longue le dimanche. */
const DEFAULT_DAYS = [[7], [3, 7], [2, 4, 7], [2, 4, 6, 7], [2, 3, 4, 6, 7], [2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]];
export const defaultSlots = (n: number): Pick<DaySlot, 'day'>[] => DEFAULT_DAYS[Math.max(1, Math.min(7, n)) - 1].map((day) => ({ day }));

/** Écart entre deux jours de la semaine, d'une semaine sur l'autre compris (dimanche et lundi : 1). */
const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));
/** Jours des séances intenses : le plus loin possible de la sortie longue et l'une de l'autre. Une seule si deux ne peuvent pas être séparées d'un jour. */
export function hardDays(days: number[], longDay: number, count: number): number[] {
  const free = days.filter((d) => d !== longDay), room = (set: number[]) => Math.min(...set.flatMap((d, i) => [gap(d, longDay), ...set.slice(i + 1).map((x) => gap(d, x))]));
  const best = (sets: number[][]) => sets.reduce<number[]>((b, x) => (!b.length || room(x) > room(b) ? x : b), []);
  const pair = count > 1 ? best(free.flatMap((d, i) => free.slice(i + 1).map((x) => [d, x]))) : [];
  return pair.length && room(pair) > 1 ? pair : count > 0 ? best(free.map((d) => [d])) : [];
}

/** Refus avant de générer : date passée, trop proche ou trop lointaine. null : la date convient. */
export function goalDateError(goalDate: string, today: string): string | null {
  const days = dayDiff(today, goalDate);
  if (!(days >= 3)) return 'Choisis une date dans au moins 3 jours : ALTYO ne prévoit rien la veille ni le jour de la course.';
  if (days > 365) return 'Choisis une date dans moins d’un an.';
  return null;
}

/** Ce que le programme ne peut pas faire pour cette course : délai trop court, volume trop faible. À afficher avant la validation. */
export function planWarnings(p: TrainingProgram, sessions: PlannedSession[], today: string): string[] {
  const race = raceMinutes(p), out: string[] = [];
  if (race === null) return out;
  const weeks = Math.round(dayDiff(today, p.goalDate) / 7), wanted = race < 90 ? 4 : race < 180 ? 8 : race < 360 ? 12 : 16;
  const about = `environ ${formatDuration(Math.round(race / 30) * 30 * 60)}`;
  if (weeks < wanted) out.push(`Il reste ${weeks} semaine${weeks > 1 ? 's' : ''}. Pour une course d’${about}, compte plutôt ${wanted} semaines : ce programme t’aide à arriver frais, pas à combler ce délai.`);
  const longest = Math.max(0, ...sessions.filter((s) => s.sport === p.sport).map((s) => s.targetDurationMin));
  if (longest < race * (race < 180 ? 0.6 : 0.3)) {
    out.push(`Ta plus longue sortie fera ${formatDuration(longest * 60)}, pour une course estimée à ${about} (${formatNumber(p.goalDistanceKm!)} km${p.goalElevationGainM ? `, ${formatNumber(p.goalElevationGainM, 0)} m D+` : ''}). Vise une distance plus courte, ou monte ton volume petit à petit avant de t’engager.`);
  }
  return out;
}

/** Programme trail d'avant le 26/12/2026 : les côtes intenses y tenaient la place de la sortie longue. */
export const hasOldTrailLong = (sessions: PlannedSession[], today: string) =>
  sessions.some((s) => s.status === 'planned' && s.date >= today && s.sport === 'trail' && s.sessionType === 'Cotes' && s.targetDurationMin > 90);
