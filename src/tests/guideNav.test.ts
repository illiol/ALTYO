import { describe, it, expect } from 'vitest';
import { buildRouteIndex, etaOf, isOffRoute, locateOnRoute, typicalSpeedKmh } from '../lib/guideNav';
import type { ActivityRecord } from '../types/altyo';

const M_LAT = 111195;
// Parcours : 1 km plein nord depuis (6.0, 45.0), puis 1 km plein est
const kx = 111195 * Math.cos((45 * Math.PI) / 180);
const line: [number, number][] = [[6, 45], [6, 45 + 1000 / M_LAT], [6 + 1000 / kx, 45 + 1000 / M_LAT]];
const idx = buildRouteIndex(line);

describe('locateOnRoute', () => {
  it('longueur du parcours et avancement', () => {
    expect(Math.round(idx.totalM)).toBe(2000);
    const r = locateOnRoute(idx, 45 + 500 / M_LAT, 6)!;
    expect(r.offRouteM).toBeLessThan(2);
    expect(r.alongM).toBeGreaterThan(495);
    expect(r.alongM).toBeLessThan(505);
    expect(r.remainingM).toBeGreaterThan(1495);
    expect(r.progress).toBeCloseTo(0.25, 1);
  });
  it('écart latéral', () => {
    const r = locateOnRoute(idx, 45 + 500 / M_LAT, 6 + 80 / kx)!; // 80 m à l’est du premier tronçon
    expect(r.offRouteM).toBeGreaterThan(75);
    expect(r.offRouteM).toBeLessThan(85);
  });
  it('hors tracé : seuil de 50 m, relevé si le GPS est imprécis', () => {
    expect(isOffRoute(40)).toBe(false);
    expect(isOffRoute(60)).toBe(true);
    expect(isOffRoute(60, 60)).toBe(false); // précision ±60 m : on ne peut pas conclure
    expect(isOffRoute(120, 60)).toBe(true);
  });
  it('aller-retour : l’avancement précédent départage les deux passages', () => {
    const back = buildRouteIndex([[6, 45], [6, 45 + 1000 / M_LAT], [6, 45]]);
    const here = [45 + 500 / M_LAT, 6] as const;
    expect(locateOnRoute(back, here[0], here[1], 100)!.alongM).toBeLessThan(600);   // à l’aller
    expect(locateOnRoute(back, here[0], here[1], 1500)!.alongM).toBeGreaterThan(1400); // au retour
  });
  it('ligne trop courte : pas de résultat', () => {
    expect(locateOnRoute(buildRouteIndex([[6, 45]]), 45, 6)).toBeNull();
  });
});

describe('vitesse habituelle et arrivée', () => {
  const a = (sport: string, date: string, v: number, km = 10) => ({ sport, date, avgSpeedKmh: v, distanceKm: km }) as ActivityRecord;
  it('médiane des 5 dernières sorties du sport, jamais inventée', () => {
    const acts = [a('trail', '2026-12-01', 8), a('trail', '2026-12-02', 9), a('trail', '2026-12-03', 10), a('trail', '2026-12-04', 11), a('trail', '2026-12-05', 12), a('trail', '2026-01-01', 30), a('road_cycling', '2026-12-06', 28)];
    expect(typicalSpeedKmh(acts, 'trail')).toBe(10);
    expect(typicalSpeedKmh(acts, 'ski_touring')).toBeUndefined();
  });
  it('heure d’arrivée', () => {
    const now = Date.parse('2026-12-16T10:00:00Z');
    expect(etaOf(5000, 10, now)!.toISOString()).toBe('2026-12-16T10:30:00.000Z');
    expect(etaOf(5000, undefined, now)).toBeUndefined();
  });
});

import { bearingDeg, cardinal, distM, nextPoi, remainingElevation, towards } from '../lib/guideNav';
import { positionMessage, smsHref } from '../lib/sharePosition';

describe('cap, direction et D+ restant', () => {
  it('cap vers les quatre points cardinaux et noms', () => {
    expect(Math.round(bearingDeg(45, 6, 45.01, 6))).toBe(0);
    expect(Math.round(bearingDeg(45, 6, 45, 6.01))).toBe(90);
    expect(Math.round(bearingDeg(45, 6, 44.99, 6))).toBe(180);
    expect(Math.round(bearingDeg(45, 6, 45, 5.99))).toBe(270);
    expect(cardinal(0)).toBe('nord');
    expect(cardinal(44)).toBe('nord-est');
    expect(cardinal(270)).toBe('ouest');
    expect(cardinal(359)).toBe('nord');
    expect([towards(0), towards(90), towards(270), towards(180)]).toEqual(['vers le nord', 'vers l’est', 'vers l’ouest', 'vers le sud']);
  });
  it('le point le plus proche du parcours est donné avec la position', () => {
    const r = locateOnRoute(idx, 45 + 500 / M_LAT, 6 + 80 / kx)!;
    expect(r.nearLon).toBeCloseTo(6, 4);
    expect(r.nearLat).toBeCloseTo(45 + 500 / M_LAT, 4);
  });
  it('montée et descente restantes, au prorata du segment entamé', () => {
    const p = [{ km: 0, ele: 1000 }, { km: 1, ele: 1100 }, { km: 2, ele: 1050 }, { km: 3, ele: 1200 }];
    expect(remainingElevation(p, 0)).toEqual({ gainM: 250, lossM: 50 });
    expect(remainingElevation(p, 1)).toEqual({ gainM: 150, lossM: 50 });
    expect(remainingElevation(p, 0.5)).toEqual({ gainM: 200, lossM: 50 }); // 50 m de la montée 0→1 + 150 m
    expect(remainingElevation(null, 0)).toBeNull();
    expect(remainingElevation([{ km: 0, ele: 1 }], 0)).toBeNull();
  });
  it('point d’intérêt : proche de vous ET du parcours, pas déjà dépassé', () => {
    const at = (m: number, east = 0, id = 'p') => ({ id, name: id, type: 'eau', lat: 45 + m / M_LAT, lon: 6 + east / kx });
    const here = [45 + 500 / M_LAT, 6] as const;
    expect(nextPoi([at(700)], idx, here[0], here[1], 500)!.distM).toBeGreaterThan(190);
    expect(nextPoi([at(900)], idx, here[0], here[1], 500)).toBeNull();           // à 400 m : trop loin
    expect(nextPoi([at(600, 400)], idx, here[0], here[1], 500)).toBeNull();      // proche de vous mais à 400 m du parcours
    expect(nextPoi([at(300)], idx, here[0], here[1], 500)).toBeNull();           // derrière vous (déjà dépassé)
    expect(nextPoi([at(700, 0, 'a'), at(600, 0, 'b')], idx, here[0], here[1], 500)!.poi.id).toBe('b'); // le plus proche
    expect(Math.round(distM(45, 6, 45 + 100 / M_LAT, 6))).toBe(100);
  });
  it('message de partage : coordonnées, lien, parcours ; lien SMS encodé', () => {
    const m = positionMessage({ lat: 45.12345678, lon: 6.5, accuracyM: 8.4, routeName: 'Col & lac', remainingKm: 3.25 });
    expect(m).toContain('45.12346, 6.50000');
    expect(m).toContain('mlat=45.123457&mlon=6.500000');
    expect(m).toContain('±8 m');
    expect(m).toContain('Col & lac, il me reste 3,3 km');
    expect(m).not.toContain('undefined');
    expect(smsHref('a b&c')).toBe('sms:?body=a%20b%26c');
  });
});
