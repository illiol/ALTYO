import { useSyncExternalStore } from 'react';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import type { TrainingMetricsSummary } from '../domain/coachingEngine';
import { buildSessionFacts, type SessionAnalysis } from './sessionAnalysis';
import { askCoachChat } from './cloudServices';
import { getLocal, localOwner, removeLocal, setLocal } from './localStore';
import { errorText } from './errorText';

const KEY = 'altyo.coachChat.v1';
const MAX_STORED = 60; // messages conservés sur l'appareil
const MAX_SENT = 10;   // messages envoyés au coach à chaque tour

export interface ChatMessage { id: string; role: 'user' | 'coach'; text: string; at: string }

const listeners = new Set<() => void>();
let version = 0, pending = false, lastError = '';
const emit = () => { version++; listeners.forEach((l) => l()); };
const read = (): ChatMessage[] => { try { const v = JSON.parse(getLocal(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (m: ChatMessage[]) => setLocal(KEY, JSON.stringify(m.slice(-MAX_STORED)));

export function useChat() {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => version);
  return { messages: read(), pending, error: lastError };
}
export const clearChat = () => { removeLocal(KEY); lastError = ''; emit(); };

export interface ChatInputs {
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  maxHr?: number;
  week?: TrainingMetricsSummary | null;
  memory: { kind: string; text: string }[];
  focus?: { activity: ActivityRecord; analysis: SessionAnalysis | null } | null; // sortie dont on parle (sinon la dernière)
  today: string;
}

/** Contexte chiffré envoyé au coach : uniquement des données réelles, les absentes sont omises. */
export function buildChatContext(i: ChatInputs): Record<string, unknown> {
  const target = i.focus?.activity ?? i.activities[0];
  const c: Record<string, unknown> = {};
  if (target) {
    c.sortie = buildSessionFacts(target, i.activities, i.sessions, i.maxHr);
    if (i.focus?.analysis) c.rapportDeLaSortie = i.focus.analysis;
  }
  if (i.week) c.septDerniersJours = { distanceKm: i.week.weeklyDistanceKm, heures: i.week.weeklyHours, denivelePositifM: i.week.weeklyElevGainM, ctl: i.week.ctl, atl: i.week.atl, tsb: i.week.tsb, acwr: i.week.acwr, repartitionZonesPct: i.week.zoneDistribution };
  c.prochainesSeances = i.sessions.filter((s) => s.status === 'planned' && s.date >= i.today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5)
    .map((s) => ({ date: s.date, titre: s.title, dureeMin: s.targetDurationMin, zone: s.intensityZone }));
  if (i.memory.length) c.memoire = i.memory.slice(0, 20);
  return c;
}

/** Ajoute la question, interroge le coach, ajoute la réponse. En cas d'échec la question reste et on peut renvoyer. */
export async function sendChat(text: string, ctx: Record<string, unknown>, coachStyle: string, ask = askCoachChat): Promise<void> {
  const clean = text.trim().slice(0, 1000);
  if (!clean || pending) return;
  const stamp = () => new Date().toISOString();
  write([...read(), { id: `u${Date.now()}`, role: 'user', text: clean, at: stamp() }]);
  await retryChat(ctx, coachStyle, ask);
}

export async function retryChat(ctx: Record<string, unknown>, coachStyle: string, ask = askCoachChat): Promise<void> {
  const msgs = read();
  if (pending || !msgs.length || msgs[msgs.length - 1].role !== 'user') return;
  const owner = localOwner();
  pending = true; lastError = ''; emit();
  try {
    const reply = await ask(ctx, msgs.slice(-MAX_SENT).map(({ role, text }) => ({ role, text })), coachStyle);
    if (localOwner() !== owner) { pending = false; emit(); return; } // compte changé entre-temps : cette réponse n'est pas pour lui
    if (!reply?.trim()) throw new Error('Réponse vide du coach. Réessaie.');
    write([...read(), { id: `c${Date.now()}`, role: 'coach', text: reply.trim(), at: new Date().toISOString() }]);
  } catch (e: any) {
    lastError = errorText(e);
  }
  pending = false; emit();
}
