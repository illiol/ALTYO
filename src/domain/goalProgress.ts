import type { ActivityRecord, GoalItem, TrainingProgram } from '../types/altyo';
import { toIso } from './planCalendar';

/** Une course se prépare (Plan › Programme) ; un défi se cumule (Moi › Défis). Les deux sont rangés dans `goals`. */
export const isRace = (g: GoalItem) => !!g.race || g.category === 'competition';

/** Ajoute la course, ou la met à jour si elle est déjà là. */
export const withRace = (goals: GoalItem[], race: GoalItem) => (goals.some((g) => g.id === race.id) ? goals.map((g) => (g.id === race.id ? race : g)) : [race, ...goals]);

/** Programme en cours fait pour cette course mais calé sur une autre date. Seul le plus récent compte (le premier de la liste). */
export function shiftedProgram(race: GoalItem, programs: TrainingProgram[], today: string): TrainingProgram | null {
  const p = programs.find((x) => x.raceId === race.id);
  return p && race.deadline && p.goalDate >= today && p.goalDate !== race.deadline ? p : null;
}

/** Jour de création, lu dans l'identifiant (`goal_<ms>`, posé à la création depuis toujours). */
function goalStart(g: GoalItem): string | null {
  const ms = Number(/^goal_(\d{13})$/.exec(g.id)?.[1]);
  return ms ? toIso(new Date(ms)) : null;
}

const amount = (a: ActivityRecord, unit: string): number => {
  const u = unit.toLowerCase();
  if (u.includes('km')) return a.distanceKm;
  if (u.includes('d+') || u === 'm') return a.elevationGainM;
  if (u === 'h' || u.includes('heure')) return a.durationSec / 3600;
  return u.includes('séance') || u.includes('sortie') ? 1 : 0;
};

/**
 * Avancement recalculé depuis les sorties, du jour de création à l'échéance : importer un vieil historique n'y change rien, et une
 * sortie corrigée est recomptée. Une course ne s'additionne pas ; sans date de création (démo), la valeur enregistrée reste.
 */
export function withProgress(goals: GoalItem[], activities: ActivityRecord[]): GoalItem[] {
  return goals.map((g) => {
    const start = goalStart(g);
    if (!start || isRace(g)) return g;
    const total = activities
      .filter((a) => (a.sport === g.sport || g.category === 'volume') && a.date.slice(0, 10) >= start && (!g.deadline || a.date.slice(0, 10) <= g.deadline.slice(0, 10)))
      .reduce((t, a) => t + amount(a, g.unit), 0);
    const currentValue = Math.round(total * 10) / 10;
    return { ...g, currentValue, completed: currentValue >= g.targetValue };
  });
}
