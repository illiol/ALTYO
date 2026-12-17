// « Recaler mon plan » : propose, sans rien appliquer, de décaler ou d'alléger les séances restantes après des séances manquées.
// Règles fixes (pas d'IA) ; l'utilisateur valide. Testé par src/tests/planRecalibrate.test.ts.
import { addDays } from './planCalendar';
import type { PlannedSession } from '../types/altyo';

export interface RecalChange { id: string; title: string; kind: 'move' | 'lighten' | 'drop'; from: string; to?: string; minFrom?: number; minTo?: number }
export interface Recalibration {
  mode: 'none' | 'moved' | 'lighten';
  missed: PlannedSession[]; // séances prévues les 7 derniers jours et non faites
  changes: RecalChange[];
  next: PlannedSession[]; // le plan complet une fois les changements appliqués
}

const LIGHTEN = 0.8;
const NOTE = ' [Recalé après séances manquées]';

/**
 * 7 derniers jours : séances « prévues » restées sans suite = manquées.
 * - 2 manquées ou plus, au moins autant que de séances faites : on ne rattrape pas, on allège de 20 % les 7 prochains jours.
 * - sinon : chaque séance manquée glisse vers le prochain jour libre des 7 prochains jours (sinon elle est abandonnée).
 */
export function proposeRecalibration(sessions: PlannedSession[], today: string): Recalibration {
  const from = addDays(today, -7);
  const lastWeek = sessions.filter((s) => s.date >= from && s.date < today && s.status !== 'rest');
  const missed = lastWeek.filter((s) => s.status === 'planned').sort((a, b) => a.date.localeCompare(b.date));
  const done = lastWeek.filter((s) => s.status === 'completed').length;
  if (!missed.length) return { mode: 'none', missed, changes: [], next: sessions };

  const changes: RecalChange[] = [];
  const patch = new Map<string, Partial<PlannedSession>>();
  const drop = (s: PlannedSession) => { patch.set(s.id, { status: 'missed' }); changes.push({ id: s.id, title: s.title, kind: 'drop', from: s.date }); };

  if (missed.length >= 2 && missed.length >= done) {
    missed.forEach(drop);
    const end = addDays(today, 7);
    for (const s of sessions.filter((x) => x.status === 'planned' && x.date >= today && x.date < end)) {
      const min = Math.max(25, Math.round((s.targetDurationMin * LIGHTEN) / 5) * 5);
      if (min >= s.targetDurationMin) continue;
      patch.set(s.id, { targetDurationMin: min, targetLoad: Math.max(15, Math.round(s.targetLoad * (min / s.targetDurationMin))), description: s.description + NOTE });
      changes.push({ id: s.id, title: s.title, kind: 'lighten', from: s.date, minFrom: s.targetDurationMin, minTo: min });
    }
    return { mode: 'lighten', missed, changes, next: apply(sessions, patch) };
  }

  const taken = new Set(sessions.filter((s) => s.status === 'planned' && s.date >= today).map((s) => s.date));
  for (const s of missed) {
    let day: string | null = null;
    for (let i = 0; i < 7 && !day; i++) { const d = addDays(today, i); if (!taken.has(d)) day = d; }
    if (!day) { drop(s); continue; }
    taken.add(day);
    patch.set(s.id, { date: day, description: s.description + NOTE });
    changes.push({ id: s.id, title: s.title, kind: 'move', from: s.date, to: day });
  }
  return { mode: 'moved', missed, changes, next: apply(sessions, patch) };
}

const apply = (sessions: PlannedSession[], patch: Map<string, Partial<PlannedSession>>) =>
  sessions.map((s) => (patch.has(s.id) ? { ...s, ...patch.get(s.id) } : s)).sort((a, b) => a.date.localeCompare(b.date));
