import { describe, it, expect } from 'vitest';
import { climbCategory, detectClimbs, detectPauses, kmMarks, sunTimes, summitIndex } from './trackInsights';
import type { ReplaySample } from './replay3d';

/** Profil synthétique : liste de [distance km, altitude m] ; un échantillon toutes les 100 m, 1 s par mètre pour avoir des heures. */
function track(profile: [number, number][], opts: { time?: boolean; stopAt?: [number, number] } = {}): ReplaySample[] {
  const out: ReplaySample[] = [];
  let t = 0;
  for (let km = 0; km <= profile[profile.length - 1][0] + 1e-9; km += 0.1) {
    let k = 1; while (k < profile.length - 1 && profile[k][0] < km) k++;
    const [d0, e0] = profile[k - 1], [d1, e1] = profile[k];
    const ele = e0 + ((e1 - e0) * (km - d0)) / (d1 - d0);
    const prev = out[out.length - 1];
    const stopped = opts.stopAt && km >= opts.stopAt[0] && km <= opts.stopAt[1];
    t += stopped ? 30000 : 60000;
    out.push({
      index: out.length, tMs: t, lat: 45, lon: 6, ele, distKm: Math.round(km * 100) / 100, elevGainM: 0,
      slopePct: prev ? ((ele - prev.ele) / 100) * 100 : 0, speedKmh: stopped ? 0.2 : 6,
      vamMh: opts.time ? 0 : undefined, bearingDeg: 0
    } as ReplaySample);
  }
  return out;
}

describe('detectClimbs', () => {
  const s = track([[0, 1000], [2, 1000], [4, 1300], [4.5, 1280], [6, 1450], [8, 1100]], { time: true });
  it('une petite descente dans une montée ne la coupe pas', () => {
    const c = detectClimbs(s);
    expect(c).toHaveLength(1);
    expect(c[0].deltaM).toBeGreaterThan(430); // 1000 → 1450, replat compris
    expect(s[c[0].startIdx].distKm).toBeLessThan(2.4);
    expect(s[c[0].endIdx].distKm).toBeCloseTo(6, 0);
  });
  it('détecte la descente finale', () => {
    const d = detectClimbs(s, 'descente');
    expect(d).toHaveLength(1);
    expect(d[0].deltaM).toBeGreaterThan(300);
    expect(d[0].category).toBeUndefined();
  });
  it('ignore les bosses sous le seuil et les traces trop courtes', () => {
    expect(detectClimbs(track([[0, 1000], [1, 1020], [2, 1000]]))).toEqual([]);
    expect(detectClimbs(s.slice(0, 3))).toEqual([]);
  });
  it('VAM seulement avec de vraies heures', () => {
    expect(detectClimbs(s)[0].vamMh).toBeGreaterThan(0);
    const noTime = track([[0, 1000], [3, 1400]]);
    expect(detectClimbs(noTime)[0].vamMh).toBeUndefined();
  });
});

describe('climbCategory (longueur × pente)', () => {
  it('seuils', () => {
    expect(climbCategory(1000, 5)).toBeUndefined(); // 5 000
    expect(climbCategory(2000, 5)).toBe('4');       // 10 000
    expect(climbCategory(4000, 6)).toBe('3');       // 24 000
    expect(climbCategory(8000, 6)).toBe('2');       // 48 000
    expect(climbCategory(10000, 7)).toBe('1');      // 70 000
    expect(climbCategory(12000, 7)).toBe('HC');     // 84 000
    expect(climbCategory(30000, 2)).toBeUndefined(); // trop douce
  });
});

describe('repères', () => {
  const s = track([[0, 500], [12, 800]]);
  it('un repère par km jusqu’à 40 km, puis tous les 5 km', () => {
    const m = kmMarks(s);
    expect(m).toHaveLength(11);
    expect(s[m[0].idx].distKm).toBeGreaterThanOrEqual(1);
    expect(kmMarks(track([[0, 0], [60, 0]])).map((x) => x.km)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  });
  it('point culminant', () => { expect(summitIndex(s)).toBe(s.length - 1); });
  it('arrêts : seulement avec des heures, et au-delà du seuil', () => {
    expect(detectPauses(track([[0, 0], [5, 0]], { time: false, stopAt: [2, 3] }))).toEqual([]);
    const p = detectPauses(track([[0, 0], [5, 0]], { time: true, stopAt: [2, 3.2] }), 120);
    expect(p).toHaveLength(1);
    expect(p[0].durationSec).toBeGreaterThanOrEqual(120);
    expect(detectPauses(track([[0, 0], [5, 0]], { time: true, stopAt: [2, 2.1] }), 600)).toEqual([]);
  });
});

describe('sunTimes', () => {
  it('Paris au solstice d’hiver : lever ~8 h 41 et coucher ~16 h 55 (heure légale, UTC+1) à ± 8 min', () => {
    const { sunrise, sunset } = sunTimes('2026-12-21', 48.85, 2.35);
    const mins = (d: Date | null) => d!.getUTCHours() * 60 + d!.getUTCMinutes() + 60;
    expect(Math.abs(mins(sunrise) - (8 * 60 + 41))).toBeLessThan(8);
    expect(Math.abs(mins(sunset) - (16 * 60 + 55))).toBeLessThan(8);
  });
  it('nuit polaire : pas de lever', () => {
    expect(sunTimes('2026-12-21', 78.2, 15.6).sunrise).toBeNull();
  });
});
