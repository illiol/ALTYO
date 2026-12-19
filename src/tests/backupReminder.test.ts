// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { backupStatus, backupText, markBackup, readBackupState, snoozeBackup, SNOOZE_DAYS } from '../lib/backupReminder';

const NOW = Date.parse('2026-06-15T10:00:00Z');
const DAY = 86400000;

describe('Rappel de sauvegarde', () => {
  beforeEach(() => localStorage.clear());

  it('jamais sauvegardé avec des séances : dû ; sans séance : rien à perdre', () => {
    expect(backupStatus({}, true, NOW)).toEqual({ due: true, daysSince: null });
    expect(backupStatus({}, false, NOW).due).toBe(false);
  });
  it('dû à partir de 7 jours, pas avant', () => {
    expect(backupStatus({ lastAt: new Date(NOW - 6 * DAY).toISOString() }, true, NOW).due).toBe(false);
    expect(backupStatus({ lastAt: new Date(NOW - 7 * DAY).toISOString() }, true, NOW)).toEqual({ due: true, daysSince: 7 });
  });
  it('« Plus tard » reporte de 3 jours puis le rappel revient', () => {
    const s = snoozeBackup({}, NOW);
    expect(backupStatus(s, true, NOW + DAY).due).toBe(false);
    expect(backupStatus(s, true, NOW + SNOOZE_DAYS * DAY + 1).due).toBe(true);
  });
  it('un export efface le report et repart à zéro, et survit à la relecture', () => {
    markBackup(NOW);
    const s = readBackupState();
    expect(s.snoozeUntil).toBeUndefined();
    expect(backupStatus(s, true, NOW + DAY)).toEqual({ due: false, daysSince: 1 });
  });
  it('stockage illisible : traité comme « jamais »', () => {
    localStorage.setItem('altyo_backup_v1', '{pas du json');
    expect(readBackupState()).toEqual({});
  });
  it('textes', () => {
    expect(backupText(null)).toMatch(/Aucune sauvegarde/);
    expect(backupText(12)).toMatch(/12 jour/);
  });
});
