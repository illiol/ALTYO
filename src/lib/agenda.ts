// Affichage de l'agenda : tri chronologique, séparation à venir / passé, dates et phases lisibles.
// Pure et testée par src/tests/agenda.test.ts. Ne modifie jamais les séances.
import type { PlannedSession } from '../types/altyo';

export const PHASE_LABEL: Record<PlannedSession['phase'], string> = {
  developpement: 'Développement', allegee: 'Allégée', affutage: 'Affûtage', recuperation: 'Récupération', competition: 'Compétition'
};
export const phaseLabel = (p: string): string => PHASE_LABEL[p as PlannedSession['phase']] ?? p;

/** « jeu. 16 déc. » à partir de AAAA-MM-JJ (midi, pour qu'aucun fuseau ne change le jour). Valeur illisible : renvoyée telle quelle. */
export function fmtDateFr(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** À venir = aujourd'hui compris, du plus proche au plus lointain ; passé = du plus récent au plus ancien. */
export function splitAgenda(sessions: PlannedSession[], today: string): { upcoming: PlannedSession[]; past: PlannedSession[]; missed: number } {
  const byDate = (a: PlannedSession, b: PlannedSession) => a.date.localeCompare(b.date);
  const upcoming = sessions.filter((s) => s.date >= today).sort(byDate);
  const past = sessions.filter((s) => s.date < today).sort((a, b) => byDate(b, a));
  return { upcoming, past, missed: past.filter((s) => s.status !== 'completed').length };
}
