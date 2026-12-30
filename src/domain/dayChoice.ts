// Choix du jour, sur l'accueil : la séance prévue ou 30 minutes faciles, et que faire d'une séance qui n'a pas pu se faire. Testé par src/tests/dayChoice.test.ts.
import type { ActivityRecord, PlannedSession, SportId } from '../types/altyo';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { proposeRecalibration } from './planRecalibrate';

const EASY_MIN = 30;
export const keep = ({ sport, title, sessionType, targetDurationMin, targetDistanceKm, intensityZone, targetLoad, description, exercises }: PlannedSession) =>
  ({ sport, title, sessionType, targetDurationMin, targetDistanceKm, intensityZone, targetLoad, description, exercises });
/** Version facile utile : inutile pour une séance déjà courte et facile, ou une séance en salle. */
export const canGoEasy = (s: PlannedSession) =>
  !s.replaced && !['strength', 'fitness', 'ppg'].includes(s.sport) && (s.targetDurationMin > 45 || (s.targetDurationMin >= EASY_MIN && s.intensityZone !== 'Z1' && s.intensityZone !== 'Z2'));

export function easyVersion(s: PlannedSession): PlannedSession {
  return {
    ...s, title: `${EASY_MIN} minutes faciles`, sessionType: 'facile', targetDurationMin: EASY_MIN, targetDistanceKm: undefined, intensityZone: 'Z2', targetLoad: Math.round(EASY_MIN * 0.85),
    description: `À la place de « ${s.title} ». Allure où tu peux parler sans t’essouffler ; arrête-toi quand tu veux.`, exercises: undefined,
    replaced: keep(s)
  };
}

const FEET: SportId[] = ['running', 'trail'], BIKE: SportId[] = ['road_cycling', 'gravel', 'mtb'];
/**
 * Deuxième option équivalente : même durée et même intensité, à vélo au lieu de courir ou l'inverse. Seulement dans un sport pratiqué depuis
 * 90 jours (le plus récent d'abord) et si une séance type de cette intensité y existe.
 */
export function otherVersion(s: PlannedSession, activities: ActivityRecord[], today: string): PlannedSession | null {
  const others = FEET.includes(s.sport) ? BIKE : BIKE.includes(s.sport) ? FEET : [];
  if (s.replaced || !others.length || s.title.startsWith('Jalon')) return null; // un test ou une répétition générale se fait dans son sport
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 86400000).toISOString().slice(0, 10);
  const recent = activities.filter((a) => others.includes(a.sport) && a.date.slice(0, 10) >= since).sort((a, b) => b.date.localeCompare(a.date));
  for (const { sport } of recent) {
    const tpl = SPORTS_CATALOG[sport].sessionTypes.find((t) => t.zone === s.intensityZone);
    if (tpl) return { ...s, sport, title: tpl.title, sessionType: tpl.type, targetDistanceKm: undefined, exercises: undefined, description: `À la place de « ${s.title} » : même durée, même intensité.`, replaced: keep(s) };
  }
  return null;
}

export const originalVersion = (s: PlannedSession): PlannedSession => (s.replaced ? { ...s, ...s.replaced, replaced: undefined } : s);

/**
 * Séances des 7 derniers jours sans sortie reçue ni validation : l'accueil demande d'abord si elles ont été faites sans montre ; la suite vaut pour un « non ». Peu : on demande pour la première, `keep` la replace au prochain jour libre (absent : aucun
 * jour libre). Beaucoup : `keep` ne rattrape rien et allège la semaine qui vient. `forget` : rien d'autre ne change dans le plan.
 */
export function missedChoice(sessions: PlannedSession[], today: string): { session: PlannedSession; count: number; missed: PlannedSession[]; to?: string; keep?: PlannedSession[]; forget: PlannedSession[] } | null {
  const rec = proposeRecalibration(sessions, today), first = rec.missed[0];
  if (!first) return null;
  const many = rec.mode === 'lighten', gone = new Set((many ? rec.missed : [first]).map((s) => s.id));
  const forget = sessions.map((s) => (gone.has(s.id) ? { ...s, status: 'missed' as const } : s));
  if (many) return { session: first, count: rec.missed.length, missed: rec.missed, keep: rec.next, forget };
  const moved = rec.next.find((s) => s.id === first.id && s.status === 'planned');
  return { session: first, count: 1, missed: [first], forget, ...(moved ? { to: moved.date, keep: sessions.map((s) => (s.id === first.id ? moved : s)).sort((a, b) => a.date.localeCompare(b.date)) } : {}) };
}
