// Créneaux d'entraînement par jour de la semaine : validation, durée, texte lisible.
// Testé par src/tests/planSlots.test.ts.
import type { DaySlot } from '../types/altyo';

export const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const MIN_SLOT_MIN = 25;

const toMin = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
};

export function slotMinutes(s: DaySlot): number {
  const a = toMin(s.start), b = toMin(s.end);
  return a === null || b === null ? 0 : b - a;
}

/** null si tout est valable ; sinon le premier problème, en français. */
export function validateSlots(slots: DaySlot[]): string | null {
  const seen = new Set<number>();
  for (const s of slots) {
    const name = DAY_NAMES[s.day - 1] ?? 'Jour inconnu';
    if (!(s.day >= 1 && s.day <= 7)) return 'Jour inconnu.';
    if (seen.has(s.day)) return `${name} : un seul créneau par jour.`;
    seen.add(s.day);
    if (toMin(s.start) === null || toMin(s.end) === null) return `${name} : heures invalides.`;
    if (slotMinutes(s) < MIN_SLOT_MIN) return `${name} : le créneau doit durer au moins ${MIN_SLOT_MIN} minutes, fin après le début.`;
  }
  return null;
}

/** « Lun. 18:00–19:00 · Sam. 08:00–11:00 » */
export const describeSlots = (slots: DaySlot[]) =>
  [...slots].sort((a, b) => a.day - b.day).map((s) => `${DAY_NAMES[s.day - 1].slice(0, 3)}. ${s.start}–${s.end}`).join(' · ');

export const totalSlotHours = (slots: DaySlot[]) => Math.round((slots.reduce((t, s) => t + slotMinutes(s), 0) / 60) * 10) / 10;
