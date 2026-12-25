/** Une durée, une allure ou un nombre s'écrit pareil sur tous les écrans. Espaces insécables : « 1 h 59 » ne se coupe pas en fin de ligne. */
const pad = (n: number) => String(n).padStart(2, '0');

/** Durée à lire : « 45 s », « 45 min », « 2 h », « 1 h 59 ». Une minute entamée ne compte pas. */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h) return m ? `${h}\u00a0h\u00a0${pad(m)}` : `${h}\u00a0h`;
  return m || !s ? `${m}\u00a0min` : `${s}\u00a0s`;
}

/** Chronomètre, à la seconde : « 45:00 », « 1:59:50 ». */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${pad(m)}` : m}:${pad(s % 60)}`;
}

/** Allure « 5:25 » à partir de minutes par km ; « — » si elle n'est pas connue. */
export function formatPace(minPerKm: number | null | undefined): string {
  if (!minPerKm || !Number.isFinite(minPerKm) || minPerKm < 0) return '—';
  const s = Math.round(minPerKm * 60);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** Nombre à la française : « 1 240 », « 14,3 ». `min` fixe les décimales affichées (« 7,0 » sur un écran qui bouge). */
export const formatNumber = (n: number, max = 2, min = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: max, minimumFractionDigits: min });

/** Heure « 14:05 » ; « — » si elle n'est pas connue. */
export const formatTime = (t: Date | number | null | undefined) => (t == null ? '—' : new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
