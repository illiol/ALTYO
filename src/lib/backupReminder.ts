import { pluriel } from './pluriel';

// Rappel de sauvegarde : tout vit dans l'appareil, donc on rappelle d'exporter la sauvegarde JSON.
// La date est celle du dernier export LANCÉ (le téléchargement ne permet pas de confirmer que le fichier a été rangé).
// Testé par src/tests/backupReminder.test.ts.
export const REMIND_AFTER_DAYS = 7;
export const SNOOZE_DAYS = 3;
const KEY = 'altyo_backup_v1';
const DAY = 86400000;

export interface BackupState { lastAt?: string; snoozeUntil?: string }

export function readBackupState(): BackupState {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') as BackupState; } catch { return {}; }
}
const write = (s: BackupState): BackupState => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage indisponible : le rappel reviendra */ } return s; };
export const markBackup = (now = Date.now()): BackupState => write({ lastAt: new Date(now).toISOString() });
export const snoozeBackup = (state: BackupState, now = Date.now()): BackupState => write({ ...state, snoozeUntil: new Date(now + SNOOZE_DAYS * DAY).toISOString() });

/** Rappel dû : il y a des séances à perdre, pas de sauvegarde depuis 7 jours (ou jamais), et pas de report en cours. */
export function backupStatus(state: BackupState, hasData: boolean, now = Date.now()): { due: boolean; daysSince: number | null } {
  const daysSince = state.lastAt ? Math.floor((now - Date.parse(state.lastAt)) / DAY) : null;
  const snoozed = state.snoozeUntil ? now < Date.parse(state.snoozeUntil) : false;
  return { due: hasData && !snoozed && (daysSince === null || daysSince >= REMIND_AFTER_DAYS), daysSince };
}

export const backupText = (daysSince: number | null) =>
  daysSince === null ? 'Aucune sauvegarde exportée depuis cet appareil.' : daysSince === 0 ? 'Dernière sauvegarde exportée aujourd’hui.' : `Dernière sauvegarde exportée il y a ${pluriel(`${daysSince} jour(s)`)}.`;
