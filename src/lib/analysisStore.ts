import { useSyncExternalStore } from 'react';
import { isSessionAnalysis, type SessionAnalysis, type SessionFacts } from './sessionAnalysis';
import { analyzeSession } from './cloudServices';
import { getLocal, localOwner, removeLocal, setLocal } from './localStore';
import { errorText } from './errorText';

const KEY = 'altyo.analyses.v1';
const AUTO = 'altyo.analyses.auto';
const MAX_ENTRIES = 200;

interface Stored { hash: string; createdAt: string; analysis: SessionAnalysis }
export type AnalysisState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'error'; error: string }
  | { status: 'ready' | 'stale'; analysis: SessionAnalysis; createdAt: string };

const runs = new Map<string, { status: 'running' } | { status: 'error'; error: string }>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version++; listeners.forEach((l) => l()); };

const read = (): Record<string, Stored> => { try { return JSON.parse(getLocal(KEY) || '{}'); } catch { return {}; } };
const write = (m: Record<string, Stored>) => {
  const ids = Object.keys(m);
  if (ids.length > MAX_ENTRIES) ids.sort((a, b) => m[a].createdAt.localeCompare(m[b].createdAt)).slice(0, ids.length - MAX_ENTRIES).forEach((id) => delete m[id]);
  setLocal(KEY, JSON.stringify(m));
};

/** Empreinte des faits : si elle change (nouvelles données), l'analyse en cache est signalée périmée. */
export const factsHash = (f: SessionFacts): string => {
  const s = JSON.stringify(f);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
};

export function analysisState(id: string, hash: string): AnalysisState {
  const run = runs.get(id);
  if (run) return run;
  const c = read()[id];
  if (!c || !isSessionAnalysis(c.analysis)) return { status: 'idle' };
  return { status: c.hash === hash ? 'ready' : 'stale', analysis: c.analysis, createdAt: c.createdAt };
}

export function useAnalysisState(id: string, hash: string): AnalysisState {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => version);
  return analysisState(id, hash);
}

export async function runAnalysis(id: string, facts: SessionFacts, coachStyle: string, analyze = analyzeSession): Promise<void> {
  if (runs.get(id)?.status === 'running') return;
  const owner = localOwner();
  runs.set(id, { status: 'running' });
  emit();
  try {
    const analysis = await analyze(facts, coachStyle);
    if (localOwner() !== owner) { runs.delete(id); return emit(); } // compte changé entre-temps
    if (!isSessionAnalysis(analysis)) throw new Error('Réponse du coach illisible. Réessaie.');
    write({ ...read(), [id]: { hash: factsHash(facts), createdAt: new Date().toISOString(), analysis } });
    runs.delete(id);
  } catch (e: any) {
    runs.set(id, { status: 'error', error: errorText(e) });
  }
  emit();
}

// Désactivée par défaut : la politique de confidentialité promet aucun envoi à Gemini sans action de l'utilisateur
export const autoAnalysisEnabled = (): boolean => { try { return localStorage.getItem(AUTO) === '1'; } catch { return false; } };
export const setAutoAnalysis = (on: boolean) => { try { localStorage.setItem(AUTO, on ? '1' : '0'); } catch { /* ignoré */ } emit(); };
export const useAutoAnalysis = (): boolean => {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => version);
  return autoAnalysisEnabled();
};

/** Une sortie supprimée emporte son analyse. */
export const forgetAnalysis = (id: string) => { const m = read(); if (m[id]) { delete m[id]; write(m); emit(); } };

/** Efface les analyses gardées sur l'appareil (réglage Paramètres) ; les séances elles-mêmes ne sont pas touchées. */
export const clearAnalyses = () => { removeLocal(KEY); emit(); };
