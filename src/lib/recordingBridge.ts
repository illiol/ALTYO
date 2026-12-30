// Pont entre le guidage (NavigationView) et l'enregistreur (GpsRecorderPanel, monté en permanence) :
// « Naviguer + enregistrer » n'ouvre qu'UN SEUL suivi GPS, celui du guidage, qui alimente l'enregistrement.
import type { Fix, SignalState } from './gpsRecorder';
import type { GuideRoute } from './guide';
import type { SportId, TrackPoint } from '../types/altyo';

export type RecCommand =
  | { type: 'start'; title: string; sport: SportId }
  | { type: 'pause' } | { type: 'resume' } | { type: 'finish' }
  | { type: 'fix'; fix: Fix }
  | { type: 'nav-ended' }; // le guidage s'arrête : l'enregistreur reprend son propre GPS s'il enregistre encore

export interface RecState {
  active: boolean;            // un enregistrement existe (en cours ou en pause)
  status: 'recording' | 'paused' | null;
  external: boolean;          // alimenté par le guidage (pas de second GPS)
  movingSec: number;
  distanceKm: number;
  error: string;
  signal: SignalState;
}
export const NO_REC: RecState = { active: false, status: null, external: false, movingSec: 0, distanceKm: 0, error: '', signal: 'ok' };

let state: RecState = NO_REC;
const stateSubs = new Set<() => void>();
const cmdSubs = new Set<(c: RecCommand) => void>();
let track: TrackPoint[] = [];
let backAsked = false;
let guideAsked: { guide: GuideRoute; sport: SportId } | null = null;

export const recordingBridge = {
  getState: () => state,
  subscribe(fn: () => void) { stateSubs.add(fn); return () => { stateSubs.delete(fn); }; },
  /** Appelé par l'enregistreur : n'avertit que si quelque chose a changé (appelé chaque seconde). */
  publish(next: RecState) {
    if (next.active === state.active && next.status === state.status && next.external === state.external && next.movingSec === state.movingSec && next.error === state.error && next.signal === state.signal && Math.abs(next.distanceKm - state.distanceKm) < 0.005) return;
    state = next; stateSubs.forEach((f) => f());
  },
  onCommand(fn: (c: RecCommand) => void) { cmdSubs.add(fn); return () => { cmdSubs.delete(fn); }; },
  send(c: RecCommand) { cmdSubs.forEach((f) => f(c)); },
  /** Trace de l'enregistrement en cours, lue par « Revenir au départ » (sans avertir à chaque point). */
  setTrack(points: TrackPoint[]) { track = points; },
  getTrack: () => track,
  /** « Revenir au départ » demandé depuis l'enregistrement : le guidage le lit une seule fois, à son ouverture. */
  askBack() { backAsked = true; },
  takeBack() { const b = backAsked; backAsked = false; return b; },
  /** « Démarrer avec le guidage » depuis l'accueil : le guidage le lit une seule fois, à son ouverture, et part tout de suite. */
  askGuide(guide: GuideRoute, sport: SportId) { guideAsked = { guide, sport }; },
  takeGuide() { const g = guideAsked; guideAsked = null; return g; }
};
