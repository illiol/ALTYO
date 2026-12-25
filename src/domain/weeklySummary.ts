// Bilan hebdomadaire (lundi à dimanche) : chiffres calculés sur les séances, dessinés en image 9:16 avec les mêmes
// couleurs que l'export de parcours. Aucune position GPS n'y figure. Testé par src/tests/weeklySummary.test.tsx.
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { ACCENT, H, W, type Ctx } from '../lib/exportMedia';
import { formatDuration, formatNumber } from '../lib/format';

const DAY = 86400000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(utc(day) + n * DAY).toISOString().slice(0, 10);
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Lundi de la semaine contenant `day`. */
export const weekStart = (day: string) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

export interface WeeklySummary {
  startDay: string; label: string; sessions: number; km: number; hours: number; gainM: number;
  dayHours: number[]; // 7 valeurs, lundi d'abord
  bySport: { sport: SportId; label: string; hours: number }[];
}

export function buildWeeklySummary(activities: ActivityRecord[], startDay: string): WeeklySummary {
  const endDay = addDays(startDay, 6);
  const inWeek = activities.filter((a) => a.date.slice(0, 10) >= startDay && a.date.slice(0, 10) <= endDay);
  const dayHours = Array(7).fill(0);
  const sport = new Map<SportId, number>();
  for (const a of inWeek) {
    const h = (a.durationSec || 0) / 3600;
    dayHours[Math.round((utc(a.date.slice(0, 10)) - utc(startDay)) / DAY)] += h;
    sport.set(a.sport, (sport.get(a.sport) ?? 0) + h);
  }
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(utc(d)).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o });
  return {
    startDay, sessions: inWeek.length,
    label: `Semaine du ${fmt(startDay, { day: 'numeric' })} au ${fmt(endDay, { day: 'numeric', month: 'long' })}`,
    km: inWeek.reduce((t, a) => t + (a.distanceKm || 0), 0),
    hours: dayHours.reduce((t, h) => t + h, 0),
    gainM: inWeek.reduce((t, a) => t + (a.elevationGainM || 0), 0),
    dayHours,
    bySport: [...sport].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([s, hours]) => ({ sport: s, label: getSportById(s).label, hours }))
  };
}

/** Libellés affichables des états de récupération (jamais la clé technique). */
export const READINESS_LABEL: Record<string, string> = { normal: 'normale', prudence: 'prudence conseillée', recuperation: 'à privilégier', indisponible: 'indisponible' };


/** `readiness` : libellé de l'état de récupération, ou « indisponible » (jamais inventé). */
export function drawWeekly(ctx: Ctx, s: WeeklySummary, readiness: string, logo?: CanvasImageSource & { width: number; height: number }) {
  ctx.fillStyle = '#0B1120'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left';
  const logoW = logo ? Math.round((logo.width / logo.height) * 96) : 0; // pictogramme de la charte, 96 px de haut
  if (logo) (ctx as CanvasRenderingContext2D).drawImage(logo, 48, 36, logoW, 96);
  ctx.fillStyle = ACCENT; ctx.font = 'bold 44px sans-serif'; ctx.fillText('ALTYO', 48 + (logo ? logoW + 20 : 0), 100);
  ctx.fillStyle = '#94a3b8'; ctx.font = '28px sans-serif'; ctx.fillText(s.label, 48, 176);

  const stats: [string, string][] = [[formatNumber(s.km, 1, 1), 'km'], [formatDuration(s.hours * 3600), 'de sport'], [formatNumber(s.gainM, 0), 'm D+'], [String(s.sessions), s.sessions > 1 ? 'séances' : 'séance']];
  stats.forEach(([v, label], i) => {
    const x = 48 + (i % 2) * 320, y = 290 + Math.floor(i / 2) * 190;
    ctx.fillStyle = label === 'm D+' ? '#FF9500' : '#f8fafc'; ctx.font = 'bold 76px sans-serif'; ctx.fillText(v, x, y);
    ctx.fillStyle = '#94a3b8'; ctx.font = '30px sans-serif'; ctx.fillText(label, x, y + 46);
  });

  // barres : durée par jour
  const top = 760, base = 960, max = Math.max(0.25, ...s.dayHours);
  s.dayHours.forEach((h, i) => {
    const x = 48 + i * 90, bh = (h / max) * (base - top);
    ctx.fillStyle = h > 0 ? ACCENT : '#1e293b';
    ctx.fillRect(x, h > 0 ? base - bh : base - 6, 64, h > 0 ? bh : 6);
    ctx.fillStyle = '#94a3b8'; ctx.font = '26px sans-serif'; ctx.fillText('LMMJVSD'[i], x + 22, base + 40);
  });

  s.bySport.forEach((b, i) => { ctx.fillStyle = '#e2e8f0'; ctx.font = '30px sans-serif'; ctx.fillText(`${b.label} · ${formatDuration(b.hours * 3600)}`, 48, 1080 + i * 44); });
  ctx.fillStyle = '#94a3b8'; ctx.font = '26px sans-serif'; ctx.fillText(`Récupération : ${readiness}`, 48, 1222);
  ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('GO BEYOND YOURSELF.', 48, 1262);
}

/** Évolution en % d'une semaine à l'autre ; null quand la semaine d'avant est vide (pas de base de comparaison). */
export const trendPct = (cur: number, prev: number): number | null => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);

/** La semaine en cours, depuis lundi, et la précédente arrêtée au même jour : une semaine entamée ne se compare pas à une semaine entière. */
export function weeksSoFar(activities: ActivityRecord[], today = localDay()) {
  const start = weekStart(today), sameDay = addDays(today, -7);
  return { cur: buildWeeklySummary(activities, start), prev: buildWeeklySummary(activities.filter((a) => a.date.slice(0, 10) <= sameDay), addDays(start, -7)) };
}
