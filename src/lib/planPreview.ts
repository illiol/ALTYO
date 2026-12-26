// Aperçu du plan avant enregistrement : regroupement par semaine, décalage d'un jour, retrait. Fonctions pures.
import { addDays, weekStart } from '../domain/planCalendar';
import type { PlannedSession } from '../types/altyo';

export interface PreviewWeek { start: string; sessions: PlannedSession[]; totalMin: number }

export function previewWeeks(sessions: PlannedSession[]): PreviewWeek[] {
  const map = new Map<string, PlannedSession[]>();
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''))) {
    const k = weekStart(s.date);
    map.set(k, [...(map.get(k) ?? []), s]);
  }
  return [...map].map(([start, list]) => ({ start, sessions: list, totalMin: list.reduce((t, s) => t + s.targetDurationMin, 0) }));
}

export const shiftSession = (sessions: PlannedSession[], id: string, days: number): PlannedSession[] =>
  sessions.map((s) => (s.id === id ? { ...s, date: addDays(s.date, days) } : s));

export const removeSession = (sessions: PlannedSession[], id: string): PlannedSession[] => sessions.filter((s) => s.id !== id);

export interface PlanAlert { week: string; kind: 'volume' | 'dures'; text: string }

const HARD = new Set(['Z4', 'Z5']);
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86400000);

/**
 * Alertes sur le plan en cours d'édition (recalculées à chaque décalage) :
 * - volume : une semaine dépasse de plus de 15 % la plus chargée des 3 précédentes (une semaine allégée suivie d'une reprise normale ne déclenche rien ; la 2e semaine non plus : la 1re est souvent entamée) ;
 * - séances dures : deux séances en Z4 ou Z5 à moins de 2 jours l'une de l'autre (renforcement exclu).
 */
export function planAlerts(sessions: PlannedSession[]): PlanAlert[] {
  const weeks = previewWeeks(sessions);
  const out: PlanAlert[] = [];
  weeks.forEach((w, i) => {
    const before = Math.max(0, ...weeks.slice(Math.max(0, i - 3), i).map((x) => x.totalMin));
    if (i > 1 && before > 0 && w.totalMin > before * 1.15) {
      out.push({ week: w.start, kind: 'volume', text: `Cette semaine monte de ${Math.round((w.totalMin / before - 1) * 100)} % par rapport à la plus chargée des 3 précédentes : au-delà de 15 %, le risque de blessure augmente.` });
    }
  });
  const hard = [...sessions].filter((s) => HARD.has(s.intensityZone) && s.sport !== 'strength').sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < hard.length; i++) {
    if (dayDiff(hard[i - 1].date, hard[i].date) <= 1) {
      out.push({ week: weekStart(hard[i].date), kind: 'dures', text: `« ${hard[i - 1].title} » et « ${hard[i].title} » se suivent à moins de 2 jours, toutes deux en ${hard[i - 1].intensityZone}/${hard[i].intensityZone} : laisse au moins un jour facile entre deux séances dures.` });
    }
  }
  return out;
}
