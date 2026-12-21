import { describe, it, expect } from 'vitest';
import { conditionsUrl, parseConditions, weatherLabel } from '../lib/conditions';

// Réponse Open-Meteo synthétique (forme réelle de l'API, valeurs inventées pour le test)
const sample = {
  current: { time: '2026-12-21T10:00', temperature_2m: -2.4, weather_code: 73, wind_speed_10m: 18.2, wind_gusts_10m: 41 },
  hourly: { time: ['2026-12-21T09:00', '2026-12-21T10:00', '2026-12-21T11:00'], freezing_level_height: [1460, 1520, 1610] },
  daily: { sunrise: ['2026-12-21T08:02'], sunset: ['2026-12-21T16:51'], temperature_2m_max: [1.2], temperature_2m_min: [-6.8], precipitation_probability_max: [70] }
};

describe('Conditions du jour', () => {
  it('arrondit la position à 0,1° avant de l’envoyer', () => {
    const u = new URL(conditionsUrl(44.56789, 6.49512));
    expect([u.searchParams.get('latitude'), u.searchParams.get('longitude')]).toEqual(['44.6', '6.5']);
  });
  it('lit l’isotherme de l’heure en cours et les heures du soleil', () => {
    const c = parseConditions(sample, 0);
    expect(c).toMatchObject({ tempC: -2.4, freezingLevelM: 1500, sunrise: '08:02', sunset: '16:51', precipProbPct: 70, gustKmh: 41 });
    expect(weatherLabel(c.weatherCode)).toBe('Neige');
  });
  it('isotherme absent si l’heure en cours manque', () => {
    expect(parseConditions({ ...sample, hourly: { time: [], freezing_level_height: [] } }, 0).freezingLevelM).toBeNull();
  });
});
