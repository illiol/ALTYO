import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { decimateTrackPoints } from './replay3d';

export interface JournalFilter { q: string; sport: SportId | 'all' }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Recherche (titre et nom du sport, sans accents ni casse) et filtre de sport ; l'ordre d'entrée est conservé. */
export function filterJournal(acts: ActivityRecord[], f: JournalFilter): ActivityRecord[] {
  const q = norm(f.q.trim());
  return acts.filter((a) => (f.sport === 'all' || a.sport === f.sport) && (!q || norm(`${a.title} ${getSportById(a.sport).label}`).includes(q)));
}

export interface MonthGroup { key: string; label: string; items: ActivityRecord[]; km: number; gainM: number }

/** Regroupe par mois (le plus récent d'abord) avec les totaux du mois. */
export function groupByMonth(acts: ActivityRecord[]): MonthGroup[] {
  const sorted = [...acts].sort((a, b) => b.date.localeCompare(a.date));
  const groups = new Map<string, MonthGroup>();
  for (const a of sorted) {
    const key = a.date.slice(0, 7);
    let g = groups.get(key);
    if (!g) {
      const label = new Date(`${key}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      g = { key, label: label.charAt(0).toUpperCase() + label.slice(1), items: [], km: 0, gainM: 0 };
      groups.set(key, g);
    }
    g.items.push(a);
    g.km += a.distanceKm || 0;
    g.gainM += a.elevationGainM || 0;
  }
  return [...groups.values()].map((g) => ({ ...g, km: Math.round(g.km * 10) / 10, gainM: Math.round(g.gainM) }));
}

/** Titre à l'écran : un titre posé par l'import (« Séance Garmin Connect du 12/12/2026 ») laisse place au nom du sport ; un titre choisi reste. */
export const activityTitle = (a: Pick<ActivityRecord, 'title' | 'sport'>) =>
  /^(Séance .+ du \d{2}\/\d{2}\/\d{4}|Activité (Garmin|Strava|importée))$/.test((a.title ?? '').trim()) ? getSportById(a.sport).label : a.title;

/** « 14,3 km » ; sans distance, null (rien n'est inventé). */
export const kmText = (km?: number) => (km ? `${km.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km` : null);

/** « 13 déc. 2026 » */
export const fullDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** « 13 déc. » */
export const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Tracé SVG (« M x y L … ») de la trace dans un cadre w × h, proportions respectées ; null sans trace exploitable (rien n'est dessiné d'inventé). */
export function thumbPath(points: { lat: number; lon: number }[], w = 62, h = 40, pad = 4): string | null {
  const pts = decimateTrackPoints(points as any, 60).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (pts.length < 2) return null;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of pts) { minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat); minLon = Math.min(minLon, p.lon); maxLon = Math.max(maxLon, p.lon); }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const dx = (maxLon - minLon) * k, dy = maxLat - minLat;
  if (dx === 0 && dy === 0) return null;
  const scale = Math.min(dx > 0 ? (w - 2 * pad) / dx : Infinity, dy > 0 ? (h - 2 * pad) / dy : Infinity);
  const ox = (w - dx * scale) / 2, oy = (h - dy * scale) / 2;
  return pts.map((p, i) => `${i ? 'L' : 'M'}${(ox + (p.lon - minLon) * k * scale).toFixed(1)} ${(oy + (maxLat - p.lat) * scale).toFixed(1)}`).join(' ');
}

export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}`;
  return `${m} min`;
}
