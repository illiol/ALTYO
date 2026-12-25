// Bandeau de données de la navigation : trois cases, chacune change de mesure d'un toucher (réglage mémorisé sur l'appareil).
import { eleAtKm, gradeAtKm, type ProfilePt } from './nextClimb';
import type { NavFix } from './useGuideNavigation';
import { formatNumber } from './format';

export type SlotId = 'reste' | 'dplus' | 'eta' | 'vitesse' | 'alt' | 'pente' | 'parcouru' | 'heure';
export const SLOT_ORDER: SlotId[] = ['reste', 'dplus', 'eta', 'vitesse', 'alt', 'pente', 'parcouru', 'heure'];
export const SLOT_LABEL: Record<SlotId, string> = { reste: 'Reste', dplus: 'D+ restant', eta: 'Arrivée vers', vitesse: 'Vitesse', alt: 'Altitude', pente: 'Pente', parcouru: 'Parcouru', heure: 'Heure' };
export type Slots = [SlotId, SlotId, SlotId];
export const DEFAULT_SLOTS: Slots = ['reste', 'dplus', 'eta'];
const KEY = 'altyo.nav.slots';

export function loadSlots(): Slots {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(v) && v.length === 3 && v.every((x) => SLOT_ORDER.includes(x)) && new Set(v).size === 3) return v as Slots;
  } catch { /* défaut */ }
  return DEFAULT_SLOTS;
}
export const saveSlots = (s: Slots) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* non conservé */ } };

/** Mesure suivante pour la case `at` : la suivante de la liste qui n'est pas déjà affichée ailleurs. */
export function cycleSlot(slots: Slots, at: 0 | 1 | 2): Slots {
  const used = new Set(slots.filter((_, i) => i !== at));
  let i = SLOT_ORDER.indexOf(slots[at]);
  for (let n = 0; n < SLOT_ORDER.length; n++) {
    i = (i + 1) % SLOT_ORDER.length;
    if (!used.has(SLOT_ORDER[i])) { const out = [...slots] as Slots; out[at] = SLOT_ORDER[i]; return out; }
  }
  return slots;
}

const fr1 = (n: number) => formatNumber(n, 1, 1);
export const hhmm = (d?: Date) => (d ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');

export interface SlotCtx { fix: NavFix; profile: ProfilePt[] | null; remGainM: number | null; eta?: Date; speedKmh: number | null; now: Date }
/** Valeur affichée ; « — » quand la mesure n'est pas connue (rien n'est inventé). */
export function slotValue(id: SlotId, c: SlotCtx): { value: string; unit: string } {
  const km = c.fix.alongM / 1000;
  switch (id) {
    case 'reste': return { value: fr1(c.fix.remainingM / 1000), unit: 'km' };
    case 'dplus': return { value: c.remGainM !== null ? String(c.remGainM) : '—', unit: 'm' };
    case 'eta': return { value: hhmm(c.eta), unit: '' };
    case 'vitesse': return { value: c.speedKmh !== null ? fr1(c.speedKmh) : '—', unit: 'km/h' };
    case 'alt': { const e = eleAtKm(c.profile, km); return { value: e !== null ? String(Math.round(e)) : '—', unit: 'm' }; }
    case 'pente': { const g = gradeAtKm(c.profile, km); return { value: g !== null ? fr1(g) : '—', unit: '%' }; }
    case 'parcouru': return { value: fr1(km), unit: 'km' };
    case 'heure': return { value: hhmm(c.now), unit: '' };
  }
}
