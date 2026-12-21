// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { analyseRoute, parseRouteGpx, raceNeeds } from '../domain/targetRace';

// Parcours synthétique de 10 km, un point tous les ~50 m : 2 km plat, 3 km à +12 %, 3 km à -12 %, 2 km plat
const DEG_50M = 50 / 111195;
function gpx(opts: { withEle?: boolean; flatEle?: boolean; waypoint?: boolean } = {}) {
  const { withEle = true, flatEle = false, waypoint = false } = opts;
  const legs = [{ km: 2, g: 0 }, { km: 3, g: 0.12 }, { km: 3, g: -0.12 }, { km: 2, g: 0 }];
  let lat = 45, ele = 1000;
  const pts = [`<trkpt lat="${lat}" lon="6">${withEle ? `<ele>${ele}</ele>` : ''}</trkpt>`];
  for (const l of legs) {
    for (let i = 0; i < (l.km * 1000) / 50; i++) {
      lat += DEG_50M;
      if (!flatEle) ele += 50 * l.g;
      pts.push(`<trkpt lat="${lat.toFixed(6)}" lon="6">${withEle ? `<ele>${ele.toFixed(1)}</ele>` : ''}</trkpt>`);
    }
  }
  const wpt = waypoint ? `<wpt lat="${(45 + 5000 * (DEG_50M / 50)).toFixed(6)}" lon="6.0003"><name>Col du Test</name><type>col</type></wpt>` : '';
  return `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>Course test</name></metadata>${wpt}<trk><name>Trail test</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}

describe('Course cible : analyse du GPX', () => {
  const race = analyseRoute(parseRouteGpx(gpx({ waypoint: true })));

  it('distance, D+/D- et altitudes', () => {
    expect(race.name).toBe('Trail test');
    expect(race.distanceKm).toBeGreaterThan(9.8);
    expect(race.distanceKm).toBeLessThan(10.2);
    expect(race.hasElevation).toBe(true);
    expect(race.gainM!).toBeGreaterThan(320); // 360 m réels, un peu moins après lissage
    expect(race.gainM!).toBeLessThan(380);
    expect(race.lossM!).toBeGreaterThan(320);
    expect(race.minEleM).toBe(1000);
    expect(race.maxEleM!).toBeGreaterThan(1350);
  });

  it('découpe en plat / montée / descente / plat', () => {
    expect(race.segments!.map((s) => s.kind)).toEqual(['plat', 'montee', 'descente', 'plat']);
    const climb = race.segments![1];
    expect(climb.avgSlopePct).toBeGreaterThan(10);
    expect(climb.avgSlopePct).toBeLessThan(13);
    expect(climb.distanceKm).toBeGreaterThan(2.6);
    expect(climb.distanceKm).toBeLessThan(3.4);
    expect(race.segments![race.segments!.length - 1].endKm).toBeCloseTo(race.distanceKm, 1);
  });

  it('répartition des pentes : ~3 km en montée et ~3 km en descente dans la tranche 10-20 %', () => {
    const band = race.slopeBands![1];
    expect(band.label).toBe('10 à 20 %');
    expect(band.upKm).toBeGreaterThan(2.4);
    expect(band.downKm).toBeGreaterThan(2.4);
  });

  it('point clé du GPX rattaché au bon kilomètre ; profil et tracé conservés', () => {
    expect(race.keyPoints).toHaveLength(1);
    expect(race.keyPoints[0].name).toBe('Col du Test');
    expect(race.keyPoints[0].kmFromStart!).toBeGreaterThan(4.8);
    expect(race.keyPoints[0].kmFromStart!).toBeLessThan(5.2);
    expect(race.profile!.length).toBeLessThanOrEqual(300);
    expect(race.line.length).toBeLessThanOrEqual(801);
  });

  it('point clé éloigné de la trace : non rattaché (null), jamais deviné', () => {
    const far = analyseRoute({ ...parseRouteGpx(gpx()), waypoints: [{ name: 'Loin', type: null, lat: 46, lon: 7, ele: null }] });
    expect(far.keyPoints[0].kmFromStart).toBeNull();
  });
});

describe('Course cible : besoins d’entraînement', () => {
  const race = analyseRoute(parseRouteGpx(gpx()));

  it('forte montée → côte ; longue descente → excentrique ; chaque besoin cite son chiffre', () => {
    const { needs } = raceNeeds(race);
    expect(needs.map((n) => n.id)).toEqual(['cote', 'excentrique']);
    expect(needs[0].reason).toMatch(/montée\(s\) à plus de 10 %/);
    expect(needs[0].reason).toMatch(/\+355 m à 11\.7 %/);
    expect(needs[0].reason).not.toMatch(/par km/); // 36 m/km : sous le seuil de 40, pas cité
  });

  it('technicité non fournie : signalée manquante, pas de proprioception inventée ; déclarée : proprioception', () => {
    const a = raceNeeds(race);
    expect(a.needs.some((n) => n.id === 'proprioception')).toBe(false);
    expect(a.missing.some((m) => m.startsWith('Technicité'))).toBe(true);
    expect(a.missing.some((m) => m.startsWith('Points clés'))).toBe(true);
    const b = raceNeeds({ ...race, technical: true });
    expect(b.needs.some((n) => n.id === 'proprioception')).toBe(true);
  });
});

describe('Course cible : données absentes', () => {
  it('GPX sans altitudes : tout ce qui en dépend est null, besoins indisponibles', () => {
    const r = analyseRoute(parseRouteGpx(gpx({ withEle: false })));
    expect(r.hasElevation).toBe(false);
    expect([r.gainM, r.lossM, r.minEleM, r.slopeBands, r.segments, r.profile]).toEqual([null, null, null, null, null, null]);
    expect(r.distanceKm).toBeGreaterThan(9.8);
    const { needs, missing } = raceNeeds(r);
    expect(needs).toHaveLength(0);
    expect(missing[0]).toMatch(/Altitudes absentes/);
  });

  it('altitudes constantes (0 partout) : traitées comme absentes', () => {
    expect(analyseRoute(parseRouteGpx(gpx({ flatEle: true }))).hasElevation).toBe(false);
  });

  it('fichier invalide ou sans trace : erreur explicite', () => {
    expect(() => parseRouteGpx('<gpx><oops')).toThrow(/invalide/);
    expect(() => parseRouteGpx('<gpx xmlns="http://www.topografix.com/GPX/1/1"></gpx>')).toThrow(/pas de trace/);
  });
});
