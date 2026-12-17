// Notification locale « séance du jour » : programmée sur l'appareil pour les 14 prochains jours d'après le plan, sans serveur
// ni compte. Reprogrammée à chaque ouverture de l'appli ou changement du plan ; passé 14 jours sans ouvrir ALTYO, elles s'arrêtent.
// Testé par src/tests/dailyReminder.test.ts.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { PlannedSession } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';

export interface ReminderSettings { enabled: boolean; hour: number; minute: number }
export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, hour: 7, minute: 30 };
export const HORIZON_DAYS = 14;
const KEY = 'altyo_reminder_v1';

export function readReminder(): ReminderSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s.enabled === 'boolean' && s.hour >= 0 && s.hour < 24 && s.minute >= 0 && s.minute < 60) return s;
  } catch { /* réglage illisible : valeurs par défaut */ }
  return DEFAULT_REMINDER;
}
export const saveReminder = (s: ReminderSettings) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* idem */ } };

export interface PlannedNotification { id: number; at: Date; title: string; body: string }

/** Une notification par jour ayant au moins une séance « planned », à l'heure choisie ; les heures déjà passées sont ignorées. */
export function planNotifications(sessions: PlannedSession[], s: ReminderSettings, now = new Date()): PlannedNotification[] {
  const byDay = new Map<string, PlannedSession[]>();
  for (const x of sessions) if (x.status === 'planned') byDay.set(x.date, [...(byDay.get(x.date) ?? []), x]);
  const out: PlannedNotification[] = [];
  for (const [date, list] of byDay) {
    const [y, m, d] = date.split('-').map(Number);
    const at = new Date(y, m - 1, d, s.hour, s.minute);
    if (!(at > now) || at.getTime() - now.getTime() > HORIZON_DAYS * 86400000) continue;
    out.push(list.length === 1
      ? { id: y * 10000 + m * 100 + d, at, title: `Séance du jour : ${list[0].title}`, body: `${getSportById(list[0].sport).label} · ${list[0].targetDurationMin} min · ${list[0].intensityZone}` }
      : { id: y * 10000 + m * 100 + d, at, title: `${list.length} séances aujourd’hui`, body: list.map((z) => z.title).join(' · ') });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type ReminderStatus = 'indisponible' | 'desactive' | 'refuse' | 'erreur' | { programmees: number };

/** Remplace les notifications en attente (toutes sont les nôtres) par celles du plan actuel. */
export async function syncReminders(
  sessions: PlannedSession[], s: ReminderSettings, now = new Date(),
  plugin: Pick<typeof LocalNotifications, 'getPending' | 'cancel' | 'checkPermissions' | 'requestPermissions' | 'schedule'> = LocalNotifications,
  native = Capacitor.isNativePlatform()
): Promise<ReminderStatus> {
  if (!native) return 'indisponible';
  try {
    const { notifications } = await plugin.getPending();
    if (notifications.length) await plugin.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
    if (!s.enabled) return 'desactive';
    let perm = (await plugin.checkPermissions()).display;
    if (perm === 'prompt' || perm === 'prompt-with-rationale') perm = (await plugin.requestPermissions()).display;
    if (perm !== 'granted') return 'refuse';
    const plan = planNotifications(sessions, s, now);
    if (plan.length) await plugin.schedule({ notifications: plan.map((p) => ({ id: p.id, title: p.title, body: p.body, schedule: { at: p.at, allowWhileIdle: true } })) });
    return { programmees: plan.length };
  } catch {
    return 'erreur';
  }
}
