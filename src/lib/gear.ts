// Suivi du matériel : kilométrage et heures par objet (chaussures, skis, vélos, capteurs, montres) et alertes d'usure.
// Le cumul est CALCULÉ à l'affichage à partir des séances : rien n'est écrit dans les séances existantes. Une séance est
// rattachée au matériel choisi explicitement (gearId), sinon au matériel « par défaut » de son sport à sa date.
// Aucune alerte sans seuil fixé par l'utilisateur. Testé par src/tests/gear.test.ts.
import type { ActivityRecord, SportId } from '../types/altyo';

export type GearKind = 'chaussures' | 'skis' | 'velo' | 'capteur' | 'montre' | 'autre';
export const GEAR_KIND_LABEL: Record<GearKind, string> = {
  chaussures: 'Chaussures', skis: 'Skis', velo: 'Vélo', capteur: 'Capteur', montre: 'Montre', autre: 'Autre'
};

export interface GearItem {
  id: string;
  kind: GearKind;
  name: string;
  sports: SportId[];       // sports pour lesquels il sert (utile au rattachement par défaut)
  startKm: number;         // déjà parcouru avant ALTYO
  startHours: number;
  limitKm?: number;        // seuils d'usure fixés par l'utilisateur
  limitHours?: number;
  isDefault: boolean;      // rattaché automatiquement aux séances de ses sports…
  since: string;           // …à partir de cette date (AAAA-MM-JJ)
  retiredAt?: string;      // mis au rebut à cette date : plus rattaché ensuite
}

/** Matériel d'une séance : choix explicite s'il existe, sinon le matériel par défaut du sport actif à la date (le plus récent). */
export function gearOfActivity(a: ActivityRecord, gear: GearItem[]): GearItem | undefined {
  if (a.gearId) return gear.find((g) => g.id === a.gearId);
  const day = a.date.slice(0, 10);
  return gear
    .filter((g) => g.isDefault && g.sports.includes(a.sport) && g.since <= day && (!g.retiredAt || day <= g.retiredAt))
    .sort((x, y) => y.since.localeCompare(x.since))[0];
}

export type WearStatus = 'ok' | 'bientot' | 'remplacer' | 'sans-seuil';
export interface GearUsage {
  gear: GearItem;
  km: number;
  hours: number;
  sessions: number;
  ratio: number | null; // part du seuil atteinte (le plus avancé des deux), null sans seuil
  status: WearStatus;
}

export const WEAR_WARN = 0.8;

export function gearUsage(gear: GearItem[], activities: ActivityRecord[]): GearUsage[] {
  const sums = new Map<string, { km: number; sec: number; n: number }>();
  for (const a of activities) {
    const g = gearOfActivity(a, gear);
    if (!g) continue;
    const s = sums.get(g.id) ?? { km: 0, sec: 0, n: 0 };
    s.km += a.distanceKm || 0; s.sec += a.durationSec || 0; s.n += 1;
    sums.set(g.id, s);
  }
  return gear.map((g) => {
    const s = sums.get(g.id) ?? { km: 0, sec: 0, n: 0 };
    const km = Math.round((g.startKm + s.km) * 10) / 10, hours = Math.round((g.startHours + s.sec / 3600) * 10) / 10;
    const ratios = [g.limitKm ? km / g.limitKm : null, g.limitHours ? hours / g.limitHours : null].filter((r): r is number => r !== null);
    const ratio = ratios.length ? Math.max(...ratios) : null;
    return { gear: g, km, hours, sessions: s.n, ratio, status: ratio === null ? 'sans-seuil' : ratio >= 1 ? 'remplacer' : ratio >= WEAR_WARN ? 'bientot' : 'ok' };
  });
}

/** Alertes à afficher : matériel en service (non rebuté) à 80 % du seuil ou plus. */
export function wearAlerts(usage: GearUsage[]): GearUsage[] {
  return usage.filter((u) => !u.gear.retiredAt && (u.status === 'bientot' || u.status === 'remplacer'));
}

/** Validation d'une fiche : nom obligatoire, nombres positifs, seuils > 0. Renvoie un message ou undefined. */
export function validateGear(g: GearItem): string | undefined {
  if (!g.name.trim()) return 'Le nom est obligatoire.';
  if (![g.startKm, g.startHours].every((v) => Number.isFinite(v) && v >= 0)) return 'Kilométrage et heures de départ : nombres positifs ou nuls.';
  if ([g.limitKm, g.limitHours].some((v) => v !== undefined && !(Number.isFinite(v) && v > 0))) return 'Un seuil d’usure doit être un nombre supérieur à 0.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g.since)) return 'Date de début invalide.';
  return undefined;
}
