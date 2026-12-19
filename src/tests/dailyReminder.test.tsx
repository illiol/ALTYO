// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_REMINDER, planNotifications, readReminder, saveReminder, syncReminders, type ReminderSettings } from '../lib/dailyReminder';
import { ReminderPanel } from '../components/ReminderPanel';
import { BackupReminder } from '../components/BackupReminder';
import type { PlannedSession } from '../types/altyo';

const S: ReminderSettings = { enabled: true, hour: 7, minute: 30 };
const NOW = new Date(2026, 5, 15, 8, 0); // 15 juin 2026, 08:00 heure locale
const ses = (date: string, o: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id: date + (o.title ?? ''), userId: 'u', date, sport: 'trail', title: 'Sortie longue', sessionType: 'x', phase: 'developpement', targetDurationMin: 90, intensityZone: 'Z2', targetLoad: 80, description: '', status: 'planned', ...o } as PlannedSession);

describe('Planification des notifications', () => {
  it('une notification par jour planifié, à l’heure choisie ; passé, terminé et trop lointain ignorés', () => {
    const plan = planNotifications([
      ses('2026-06-15'),                       // aujourd'hui mais 07:30 déjà passé
      ses('2026-06-16'),                       // demain
      ses('2026-06-17', { status: 'completed' }),
      ses('2026-06-18', { status: 'missed' }),
      ses('2026-06-20', { status: 'rest' }),
      ses('2026-07-10')                        // au-delà de 14 jours
    ], S, NOW);
    expect(plan.map((p) => p.id)).toEqual([20260616]);
    expect(plan[0].at).toEqual(new Date(2026, 5, 16, 7, 30));
    expect(plan[0].title).toBe('Séance du jour : Sortie longue');
    expect(plan[0].body).toContain('90 min');
    expect(plan[0].body).toContain('Z2');
  });
  it('plusieurs séances le même jour : une seule notification qui les nomme', () => {
    const plan = planNotifications([ses('2026-06-16', { title: 'Footing' }), ses('2026-06-16', { title: 'Renfo' })], S, NOW);
    expect(plan).toHaveLength(1);
    expect(plan[0].title).toBe('2 séances aujourd’hui');
    expect(plan[0].body).toBe('Footing · Renfo');
  });
  it('réglage : valeurs par défaut si absent ou illisible, relu après enregistrement', () => {
    localStorage.clear();
    expect(readReminder()).toEqual(DEFAULT_REMINDER);
    localStorage.setItem('altyo_reminder_v1', '{{');
    expect(readReminder()).toEqual(DEFAULT_REMINDER);
    saveReminder({ enabled: true, hour: 6, minute: 45 });
    expect(readReminder()).toEqual({ enabled: true, hour: 6, minute: 45 });
  });
});

describe('Synchronisation avec le plugin', () => {
  const plugin = (display = 'granted', pending = [{ id: 1 }]) => ({
    getPending: vi.fn(async () => ({ notifications: pending })),
    cancel: vi.fn(async () => {}),
    checkPermissions: vi.fn(async () => ({ display })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    schedule: vi.fn(async () => ({ notifications: [] }))
  }) as any;

  it('sur le web : rien n’est appelé', async () => {
    const p = plugin();
    expect(await syncReminders([ses('2026-06-16')], S, NOW, p, false)).toBe('indisponible');
    expect(p.getPending).not.toHaveBeenCalled();
  });
  it('actif : anciennes notifications annulées puis celles du plan programmées', async () => {
    const p = plugin();
    expect(await syncReminders([ses('2026-06-16'), ses('2026-06-17')], S, NOW, p, true)).toEqual({ programmees: 2 });
    expect(p.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }] });
    expect(p.schedule.mock.calls[0][0].notifications.map((n: any) => n.id)).toEqual([20260616, 20260617]);
  });
  it('désactivé : tout est annulé et rien n’est programmé ni demandé', async () => {
    const p = plugin();
    expect(await syncReminders([ses('2026-06-16')], { ...S, enabled: false }, NOW, p, true)).toBe('desactive');
    expect(p.cancel).toHaveBeenCalled();
    expect(p.schedule).not.toHaveBeenCalled();
    expect(p.requestPermissions).not.toHaveBeenCalled();
  });
  it('autorisation demandée une fois si pas encore choisie ; refusée : rien n’est programmé', async () => {
    const asked = plugin('prompt');
    await syncReminders([ses('2026-06-16')], S, NOW, asked, true);
    expect(asked.requestPermissions).toHaveBeenCalledTimes(1);
    const denied = plugin('denied');
    expect(await syncReminders([ses('2026-06-16')], S, NOW, denied, true)).toBe('refuse');
    expect(denied.schedule).not.toHaveBeenCalled();
  });
  it('erreur du plugin : statut « erreur », pas d’exception', async () => {
    const p = plugin(); p.getPending = vi.fn(async () => { throw new Error('x'); });
    expect(await syncReminders([ses('2026-06-16')], S, NOW, p, true)).toBe('erreur');
  });
});

describe('Panneaux', () => {
  it('rappel : désactivé et expliqué sur le web ; compte des rappels sur Android', () => {
    expect(renderToStaticMarkup(<ReminderPanel settings={S} status="indisponible" native={false} onChange={() => {}} />)).toContain('Android seulement');
    expect(renderToStaticMarkup(<ReminderPanel settings={S} status={{ programmees: 3 }} native onChange={() => {}} />)).toContain('3 rappel(s) programmé(s)');
    expect(renderToStaticMarkup(<ReminderPanel settings={S} status="refuse" native onChange={() => {}} />)).toContain('refusées');
  });
  it('bandeau de sauvegarde : visible seulement quand dû', () => {
    expect(renderToStaticMarkup(<BackupReminder state={{}} hasData onBackup={() => {}} onSnooze={() => {}} />)).toContain('Sauvegarder maintenant');
    expect(renderToStaticMarkup(<BackupReminder state={{}} hasData={false} onBackup={() => {}} onSnooze={() => {}} />)).toBe('');
    expect(renderToStaticMarkup(<BackupReminder state={{ lastAt: new Date().toISOString() }} hasData onBackup={() => {}} onSnooze={() => {}} />)).toBe('');
  });
});
