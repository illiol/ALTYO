// « Recaler mon plan » : propose, sans rien appliquer, de décaler ou d'alléger les séances restantes après des séances manquées.
// Règles fixes (pas d'IA) ; l'utilisateur valide. Testé par src/tests/planRecalibrate.test.ts.
import { addDays } from './planCalendar';
import { sameEffort } from './planMatch';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

export interface RecalChange { id: string; title: string; kind: 'move' | 'lighten' | 'lengthen' | 'drop'; from: string; to?: string; minFrom?: number; minTo?: number }
export interface Recalibration {
  mode: 'none' | 'moved' | 'lighten' | 'less' | 'more';
  volume?: { plannedMin: number; doneMin: number }; // « less » et « more » : 14 derniers jours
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

const VOLUME_DAYS = 14, MIN_SESSIONS = 4, MORE = 1.1;
const NOTE_VOLUME = ' [Ajusté à tes sorties]';
const INDOOR = ['strength', 'fitness', 'ppg'];

/**
 * Aucune séance manquée, mais les sorties reçues (montre, Strava, fichiers) ne font pas le volume du plan sur 14 jours :
 * - moins de 75 % : les 14 prochains jours passent à −20 % ;
 * - plus de 125 % et forme connue comme normale (`fresh`) : +10 % sur les séances de développement, jamais plus.
 * Une seule fois par quinzaine : tant qu'une séance à venir porte la marque d'un ajustement, rien n'est reproposé.
 */
export function proposeVolume(sessions: PlannedSession[], activities: ActivityRecord[], today: string, fresh: boolean): Recalibration {
  const none: Recalibration = { mode: 'none', missed: [], changes: [], next: sessions };
  const from = addDays(today, -VOLUME_DAYS), end = addDays(today, VOLUME_DAYS);
  const outdoor = sessions.filter((s) => s.status !== 'rest' && !INDOOR.includes(s.sport));
  const past = outdoor.filter((s) => s.date >= from && s.date < today), soon = outdoor.filter((s) => s.status === 'planned' && s.date >= today && s.date < end);
  if (past.length < MIN_SESSIONS || !soon.length || soon.some((s) => s.description.includes(NOTE_VOLUME) || s.description.includes(NOTE))) return none;
  const outings = activities.filter((a) => { const d = a.date.slice(0, 10); return d >= from && d < today && past.some((s) => sameEffort(s.sport, a.sport)); });
  if (outings.some((a) => !a.durationSec)) return none; // durée inconnue : le total serait faux
  // Séance validée à la main, sans sortie ce jour-là : elle compte pour sa durée prévue
  const byHand = past.filter((s) => s.status === 'completed' && !s.completedActivityId && !outings.some((a) => a.date.slice(0, 10) === s.date)).reduce((t, s) => t + s.targetDurationMin, 0);
  const plannedMin = past.reduce((t, s) => t + s.targetDurationMin, 0), doneMin = Math.round(outings.reduce((t, a) => t + a.durationSec, 0) / 60) + byHand;
  const ratio = doneMin / plannedMin, mode = ratio < 0.75 ? 'less' : ratio > 1.25 && fresh ? 'more' : 'none';
  if (mode === 'none') return none;
  const changes: RecalChange[] = [], patch = new Map<string, Partial<PlannedSession>>();
  for (const s of soon) {
    if (s.phase === 'competition' || (mode === 'more' && s.phase !== 'developpement')) continue;
    const raw = Math.round((s.targetDurationMin * (mode === 'less' ? LIGHTEN : MORE)) / 5) * 5, min = mode === 'less' ? Math.max(25, raw) : raw;
    if (mode === 'less' ? min >= s.targetDurationMin : min <= s.targetDurationMin) continue;
    patch.set(s.id, { targetDurationMin: min, targetLoad: Math.max(15, Math.round(s.targetLoad * (min / s.targetDurationMin))), description: s.description + NOTE_VOLUME });
    changes.push({ id: s.id, title: s.title, kind: mode === 'less' ? 'lighten' : 'lengthen', from: s.date, minFrom: s.targetDurationMin, minTo: min });
  }
  return changes.length ? { mode, missed: [], changes, next: apply(sessions, patch), volume: { plannedMin, doneMin } } : none;
}

const apply = (sessions: PlannedSession[], patch: Map<string, Partial<PlannedSession>>) =>
  sessions.map((s) => (patch.has(s.id) ? { ...s, ...patch.get(s.id) } : s)).sort((a, b) => a.date.localeCompare(b.date));
