// Heures par semaine autour d'aujourd'hui, dessinées comme une ligne de crête (template « Ligne de crête »).
// Passé : sorties enregistrées ; semaine en cours : sorties + séances restantes ; à venir : séances prévues.
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import { addDays, toIso, weekStart } from './planCalendar';
import { buildWeeklySummary } from './weeklySummary';

export function weekHours(activities: ActivityRecord[], sessions: PlannedSession[], today = toIso(), before = 7, after = 4) {
  return Array.from({ length: before + after + 1 }, (_, i) => {
    const start = addDays(weekStart(today), (i - before) * 7), end = addDays(start, 6);
    const planned = sessions.filter((s) => s.status === 'planned' && s.date >= today && s.date >= start && s.date <= end).reduce((t, s) => t + s.targetDurationMin / 60, 0);
    return { start, hours: buildWeeklySummary(activities, start).hours + planned };
  });
}

/** Sommets et cols dans un cadre w × h : la hauteur suit les heures (plancher de 8 % pour une semaine vide). */
export function ridgePoints(hours: number[], w: number, h: number): [number, number][] {
  const max = Math.max(1, ...hours), y = (v: number) => h - Math.max(0.08, v / max) * h * 0.92, step = w / hours.length;
  return hours.flatMap((v, i): [number, number][] => {
    const x = (i + 0.5) * step, next = hours[i + 1];
    return next === undefined ? [[x, y(v)], [w, y(v * 0.5)]] : [...(i ? [] : [[0, y(v * 0.5)] as [number, number]]), [x, y(v)], [x + step * 0.5, y(Math.min(v, next) * 0.62)]];
  });
}
