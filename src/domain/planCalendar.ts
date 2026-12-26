// Calendrier du Plan : semaine, mois, année. Fonctions pures testées par src/tests/planCalendar.test.ts.
// Ne modifie jamais les séances : elles ne sont que lues.
import type { PlannedSession } from '../types/altyo';

export type CalView = 'semaine' | 'mois' | 'annee';
export type Zone = PlannedSession['intensityZone'];

// Un template v6 donne ses propres couleurs de zones (--z1 à --z5) et le texte lisible dessus (--zt1 à --zt5).
export const ZONE_COLOR: Record<Zone, string> = { Z1: 'var(--z1, #60A5FA)', Z2: 'var(--z2, #00D4FF)', Z3: 'var(--z3, #10B981)', Z4: 'var(--z4, #F59E0B)', Z5: 'var(--z5, #FB7185)' };
export const ZONE_TEXT: Record<Zone, string> = { Z1: 'var(--zt1, #0B0F14)', Z2: 'var(--zt2, #0B0F14)', Z3: 'var(--zt3, #0B0F14)', Z4: 'var(--zt4, #0B0F14)', Z5: 'var(--zt5, #0B0F14)' };

const pad = (n: number) => String(n).padStart(2, '0');
/** Jour local AAAA-MM-JJ. `toISOString()` donne le jour en temps universel : la veille entre minuit et 1 h (2 h en été). */
export const toIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Midi : aucun fuseau ni changement d'heure ne décale le jour.
export const fromIso = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00`);

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Premier jour du mois, n mois plus loin. */
export function addMonths(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return toIso(d);
}

/** Lundi de la semaine qui contient la date. */
export const weekStart = (iso: string): string => addDays(iso, -((fromIso(iso).getDay() + 6) % 7));
export const weekDays = (iso: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

/** Numéro de semaine ISO (la semaine 1 contient le 4 janvier). */
export function isoWeekNumber(iso: string): number {
  const d = fromIso(iso);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
}

/** Grille du mois, semaines du lundi au dimanche ; les jours des mois voisins sont marqués inMonth: false. */
export function monthGrid(iso: string): { date: string; inMonth: boolean }[][] {
  const first = addMonths(iso, 0);
  const month = fromIso(first).getMonth();
  const start = weekStart(first);
  const daysInMonth = new Date(fromIso(first).getFullYear(), month + 1, 0).getDate();
  const offset = (fromIso(first).getDay() + 6) % 7;
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, w * 7 + i);
      return { date, inMonth: fromIso(date).getMonth() === month };
    })
  );
}

/** Séances regroupées par jour, dans l'ordre des heures de début (sans heure : en dernier). */
export function groupByDate(sessions: PlannedSession[]): Record<string, PlannedSession[]> {
  const out: Record<string, PlannedSession[]> = {};
  for (const s of sessions) (out[s.date.slice(0, 10)] ||= []).push(s);
  for (const list of Object.values(out)) list.sort((a, b) => (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99'));
  return out;
}

export interface RangeStats { count: number; plannedMin: number; doneCount: number; doneMin: number }

/** Totaux des séances entre deux dates incluses (AAAA-MM-JJ). doneMin compte les séances validées. */
export function rangeStats(sessions: PlannedSession[], from: string, to: string): RangeStats {
  const r: RangeStats = { count: 0, plannedMin: 0, doneCount: 0, doneMin: 0 };
  for (const s of sessions) {
    const d = s.date.slice(0, 10);
    if (d < from || d > to) continue;
    r.count++;
    r.plannedMin += s.targetDurationMin;
    if (s.status === 'completed') { r.doneCount++; r.doneMin += s.targetDurationMin; }
  }
  return r;
}

/** Les 12 mois à partir du mois de la date donnée. */
export function yearMonths(iso: string, sessions: PlannedSession[]): ({ start: string; end: string } & RangeStats)[] {
  return Array.from({ length: 12 }, (_, i) => {
    const start = addMonths(iso, i);
    const end = addDays(addMonths(start, 1), -1);
    return { start, end, ...rangeStats(sessions, start, end) };
  });
}

export const monthLabel = (iso: string): string => {
  const s = fromIso(iso).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
