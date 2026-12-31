// Conditions du jour autour de la dernière position connue : météo, vent, isotherme 0 °C, lever et coucher du soleil.
// Source : Open-Meteo (gratuit, sans clé). La position envoyée est arrondie à 0,1° (environ 10 km) et n'est envoyée
// qu'après accord de l'utilisateur. Rien n'est calculé ici : on affiche la prévision telle quelle, avec sa source et
// son heure. Testé par src/tests/conditions.test.ts.
import { fetchWithin } from './fetchWithin';

export interface Conditions {
  tempC: number; tMinC: number; tMaxC: number; weatherCode: number; windKmh: number; gustKmh: number;
  precipProbPct: number | null; freezingLevelM: number | null; sunrise: string; sunset: string; fetchedAt: number;
}

const CACHE_KEY = 'altyo.conditions.v1';
export const CONSENT_KEY = 'altyo.conditions.ok';
const TTL = 60 * 60 * 1000;

const round1 = (v: number) => Math.round(v * 10) / 10;

export function conditionsUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: String(round1(lat)), longitude: String(round1(lon)), timezone: 'auto', forecast_days: '1',
    current: 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m',
    hourly: 'freezing_level_height',
    daily: 'sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

/** Réponse Open-Meteo → valeurs affichées ; l'isotherme est celui de l'heure en cours (heure locale du lieu). */
export function parseConditions(j: any, now = Date.now()): Conditions {
  const c = j.current, d = j.daily;
  const hourIdx = (j.hourly?.time as string[] | undefined)?.findIndex((t) => t.slice(0, 13) === String(c.time).slice(0, 13)) ?? -1;
  const fz = hourIdx >= 0 ? j.hourly.freezing_level_height[hourIdx] : null;
  return {
    tempC: c.temperature_2m, weatherCode: c.weather_code, windKmh: c.wind_speed_10m, gustKmh: c.wind_gusts_10m,
    tMinC: d.temperature_2m_min[0], tMaxC: d.temperature_2m_max[0],
    precipProbPct: d.precipitation_probability_max?.[0] ?? null,
    freezingLevelM: fz == null ? null : Math.round(fz / 50) * 50,
    sunrise: String(d.sunrise[0]).slice(11, 16), sunset: String(d.sunset[0]).slice(11, 16), fetchedAt: now
  };
}

/** Codes météo de l'OMS (WMO 4677) utilisés par Open-Meteo. */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Ciel dégagé';
  if (code <= 2) return 'Peu nuageux';
  if (code === 3) return 'Couvert';
  if (code === 45 || code === 48) return 'Brouillard';
  if (code >= 51 && code <= 57) return 'Bruine';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Pluie';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Neige';
  if (code >= 95) return 'Orage';
  return 'Temps variable';
}

/** Prévision en cache (moins d'une heure, même zone de 0,1°), sinon nouvelle requête. */
export async function loadConditions(lat: number, lon: number, now = Date.now()): Promise<Conditions> {
  const key = `${round1(lat)},${round1(lon)}`;
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c?.key === key && now - c.data.fetchedAt < TTL) return c.data;
  } catch { /* cache illisible : on refait la requête */ }
  const res = await fetchWithin(15_000, conditionsUrl(lat, lon));
  if (!res.ok) throw new Error(`Open-Meteo a répondu ${res.status}`);
  const data = parseConditions(await res.json(), now);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ key, data })); } catch { /* non conservé */ }
  return data;
}

/** Bulletin avalanche réduit renvoyé par la fonction serveur `bera` (voir supabase/functions/_shared/bera.ts). */
export interface BeraResult {
  massif: { id: number; name: string } | null;
  offSeason?: boolean;
  bulletin?: {
    massif: string; bulletinDate: string; validUntil: string; riskMax: number | null; risk1: number | null; risk2: number | null;
    altitude: string; loc1: string; loc2: string; riskJ2: number | null; dateJ2: string; comment: string; slopes: string[]; summary: string;
  };
}
/** Échelle européenne du risque d'avalanche, libellés de Météo-France. */
export const RISK_LABEL = ['', 'Faible', 'Limité', 'Marqué', 'Fort', 'Très fort'];
export const RISK_COLOR = ['', '#CCFF66', '#FFFF00', '#FF9900', '#FF0000', '#9B1B1B'];
export const roundPos = round1;
