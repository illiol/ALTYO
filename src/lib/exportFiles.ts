// Exports de l'utilisateur : agenda (.ics) et sorties (.csv). Fonctions pures, testées par src/tests/exportFiles.test.ts.
import { isManual, knownGain, knownLoss } from './elevation';
import type { ActivityRecord, PlannedSession, SportId } from '../types/altyo';
import { formatNumber } from './format';

const CRLF = '\r\n';
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, '');

/** Texte ICS : échappe \ ; , et les retours à la ligne. */
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Plie une ligne à 75 caractères (RFC 5545). shortcut: compte en caractères et non en octets, suffisant pour des accents français. */
const fold = (line: string) => (line.match(/.{1,74}/gu) ?? ['']).map((p, i) => (i ? ' ' : '') + p).join(CRLF);

function endOf(date: string, start: string, minutes: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const d = new Date(`${date.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + Math.floor(total / 1440));
  const t = total % 1440;
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(Math.floor(t / 60))}${pad(t % 60)}00`;
}

/** Agenda iCalendar des séances non terminées à partir de `from` (AAAA-MM-JJ). Heure « flottante » : l'heure locale du téléphone. */
export function planToIcs(sessions: PlannedSession[], from: string, sportLabel: (s: SportId) => string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALTYO//Plan//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:ALTYO'];
  for (const s of sessions.filter((x) => x.status === 'planned' && x.date >= from).sort((a, b) => a.date.localeCompare(b.date))) {
    const dist = s.targetDistanceKm ? `, ${formatNumber(s.targetDistanceKm)} km` : '';
    lines.push('BEGIN:VEVENT', `UID:${s.id}@altyo`, `DTSTAMP:${stamp}`);
    if (s.startTime && /^\d{2}:\d{2}$/.test(s.startTime)) {
      lines.push(`DTSTART:${ymd(s.date)}T${s.startTime.replace(':', '')}00`, `DTEND:${endOf(s.date, s.startTime, s.targetDurationMin)}`);
    } else {
      const next = new Date(`${s.date.slice(0, 10)}T12:00:00`); next.setDate(next.getDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${ymd(s.date)}`, `DTEND;VALUE=DATE:${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`);
    }
    const details = [`${sportLabel(s.sport)} · ${s.targetDurationMin} min${dist} · ${s.intensityZone}`, s.description, ...(s.exercises ?? [])].filter(Boolean).join('\n');
    lines.push(`SUMMARY:${icsText(`${s.title} (${sportLabel(s.sport)})`)}`, `DESCRIPTION:${icsText(details)}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join(CRLF) + CRLF;
}

/** Cellule CSV : guillemets si besoin, et apostrophe devant = + - @ (injection de formule dans un tableur ; les titres peuvent venir de Garmin). */
const cell = (v: string | number | undefined): string => {
  let s = v === undefined || v === null || Number.isNaN(v as number) ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const dec = (n: number | undefined, d = 1) => (n === undefined || !Number.isFinite(n) ? '' : n.toFixed(d).replace('.', ',')); // virgule : Excel français

const whole = (n: number | null) => (n === null ? '' : Math.round(n));

const HEADER = ['Date', 'Heure', 'Sport', 'Titre', 'Durée (min)', 'Distance (km)', 'D+ (m)', 'D- (m)', 'Allure moy. (min/km)', 'FC moy. (bpm)', 'FC max (bpm)', 'Puissance moy. (W)', 'Charge', 'Source'];

/** Toutes les sorties, la plus récente d'abord. Séparateur « ; » et BOM UTF-8 : s'ouvre directement dans Excel en français. Donnée absente : cellule vide. */
export function activitiesToCsv(activities: ActivityRecord[], sportLabel: (s: SportId) => string): string {
  const rows = [...activities].sort((a, b) => b.date.localeCompare(a.date)).map((a) => [
    a.date.slice(0, 10),
    (a.startTime ?? (a.date.length > 10 ? a.date : '')).slice(11, 16),
    sportLabel(a.sport), a.title, a.durationSec ? Math.round(a.durationSec / 60) : '', dec(a.distanceKm, 2), whole(knownGain(a)), whole(knownLoss(a)),
    a.avgPaceMinPerKm ? dec(a.avgPaceMinPerKm, 2) : '', a.avgHr, a.maxHr, a.avgPower, a.durationSec ? Math.round(a.trainingLoad) : '', isManual(a) ? 'manual' : a.source
  ].map(cell));
  return '\uFEFF' + [HEADER.join(';'), ...rows.map((r) => r.join(';'))].join(CRLF) + CRLF;
}
