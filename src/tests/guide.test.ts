// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { GUIDE_MAX, addGuide, backToStart, buildGuide, guideFromActivity, reverseGuide, type GuideRoute } from '../lib/guide';
import { planTiles } from '../lib/offlineTiles';

const gpx = (pts: string, name = '<name>Tour du lac</name>') =>
  `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk>${name}<trkseg>${pts}</trkseg></trk></gpx>`;
const pt = (lat: number, lon: number, ele?: number) => `<trkpt lat="${lat}" lon="${lon}">${ele === undefined ? '' : `<ele>${ele}</ele>`}</trkpt>`;
const NOW = new Date('2026-07-01T09:00:00Z');

describe('Parcours de guidage', () => {
  it('lit un GPX : nom, distance, dénivelé, tracé [lon, lat]', () => {
    const pts = Array.from({ length: 60 }, (_, i) => pt(45 + i * 0.001, 6, 1000 + i * 5)).join('');
    const g = buildGuide(gpx(pts), NOW);
    expect(g.name).toBe('Tour du lac');
    expect(g.addedAt).toBe('2026-07-01');
    expect(g.distanceKm).toBeGreaterThan(6);
    expect(g.gainM).toBeGreaterThan(200);
    expect(g.line[0]).toEqual([6, 45]);
    expect(g.line.length).toBeLessThanOrEqual(800);
  });

  it('sans altitudes : dénivelé indisponible (null), distance conservée', () => {
    const g = buildGuide(gpx(pt(45, 6) + pt(45.01, 6) + pt(45.02, 6)), NOW);
    expect(g.gainM).toBeNull();
    expect(g.distanceKm).toBeGreaterThan(2);
  });

  it('sans nom : libellé par défaut ; fichier invalide ou vide : erreur lisible', () => {
    expect(buildGuide(gpx(pt(45, 6) + pt(45.01, 6), ''), NOW).name).toBe('Parcours sans nom');
    expect(() => buildGuide('pas du xml <<<', NOW)).toThrow(/invalide/);
    expect(() => buildGuide(gpx(pt(45, 6)), NOW)).toThrow(/moins de 2 points/);
  });

  it('liste plafonnée', () => {
    const g = (i: number): GuideRoute => ({ id: `g${i}`, name: 'x', addedAt: '2026-07-01', distanceKm: 1, gainM: null, line: [[0, 0], [1, 1]] });
    let list: GuideRoute[] = [];
    for (let i = 0; i < GUIDE_MAX; i++) list = addGuide(list, g(i)).list;
    const full = addGuide(list, g(99));
    expect(full.error).toMatch(/maximum/);
    expect(full.list).toBe(list);
  });
});

describe('import KML, TCX et GeoJSON', () => {
  const coords = [[6.0, 45.0, 1000], [6.0, 45.005, 1060], [6.005, 45.01, 1120]];
  it('GeoJSON : LineString dans une collection, nom de la Feature, altitudes', () => {
    const g = buildGuide(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Crêtes' }, geometry: { type: 'LineString', coordinates: coords } }, { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [6, 45] } }] }), NOW);
    expect(g.name).toBe('Crêtes');
    expect(g.distanceKm).toBeGreaterThan(1.2);
    expect(g.gainM).not.toBeNull();
  });
  it('GeoJSON : MultiLineString mis bout à bout ; sans ligne ou invalide = message clair', () => {
    const g = buildGuide(JSON.stringify({ type: 'MultiLineString', coordinates: [coords.slice(0, 2), coords.slice(1)] }), NOW);
    expect(g.line.length).toBe(4);
    expect(() => buildGuide(JSON.stringify({ type: 'Point', coordinates: [6, 45] }), NOW)).toThrow(/aucune ligne/);
    expect(() => buildGuide('{pas du json', NOW)).toThrow(/GeoJSON invalide/);
  });
  it('KML : LineString (lon,lat,alt) et nom du Placemark', () => {
    const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Doc</name><Placemark><name>Boucle KML</name><LineString><coordinates>${coords.map((c) => c.join(',')).join(' ')}</coordinates></LineString></Placemark></Document></kml>`;
    const g = buildGuide(kml, NOW);
    expect(g.name).toBe('Boucle KML');
    expect(g.line.length).toBe(3);
    expect(() => buildGuide('<kml><Document/></kml>', NOW)).toThrow(/aucun tracé/);
  });
  it('TCX : Trackpoint avec position', () => {
    const tp = (c: number[]) => `<Trackpoint><Position><LatitudeDegrees>${c[1]}</LatitudeDegrees><LongitudeDegrees>${c[0]}</LongitudeDegrees></Position><AltitudeMeters>${c[2]}</AltitudeMeters></Trackpoint>`;
    const g = buildGuide(`<?xml version="1.0"?><TrainingCenterDatabase><Courses><Course><Name>Col TCX</Name><Track>${coords.map(tp).join('')}</Track></Course></Courses></TrainingCenterDatabase>`, NOW);
    expect(g.name).toBe('Col TCX');
    expect(g.gainM).not.toBeNull();
  });
  it('le GPX reste lu comme avant ; coordonnées hors limites ignorées', () => {
    expect(buildGuide(gpx(pt(45, 6, 1000) + pt(45.01, 6, 1100)), NOW).name).toBe('Tour du lac');
    expect(() => buildGuide(JSON.stringify({ type: 'LineString', coordinates: [[200, 95], [300, 99]] }), NOW)).toThrow(/aucune ligne/);
  });
});

describe('refaire une sortie', () => {
  it('la trace devient un parcours, au plus 800 points, extrémités gardées', () => {
    const points = Array.from({ length: 3000 }, (_, i) => ({ lat: 45 + i * 1e-5, lon: 6 }));
    const g = guideFromActivity({ title: 'Boucle', points, distanceKm: 3.3333, elevationGainM: 250 }, NOW);
    expect(g.line.length).toBeLessThanOrEqual(801);
    expect(g.line[g.line.length - 1][1]).toBeCloseTo(45 + 2999e-5, 5);
    expect(g.distanceKm).toBe(3.33);
    expect(g.gainM).toBe(250);
    expect(() => guideFromActivity({ title: 'x', points: [], distanceKm: 0 }, NOW)).toThrow(/pas de trace/);
  });
});

describe('inverser et revenir au départ', () => {
  const climb = Array.from({ length: 40 }, (_, i) => ({ lat: 45 + i * 0.001, lon: 6, ele: 1000 + (i < 30 ? i * 10 : 300 - (i - 30) * 10) }));
  it('inverser : départ, montée, descente et profil échangés ; deux fois rend l’original', () => {
    const g = guideFromActivity({ title: 'Crête', points: climb, distanceKm: 4.34 }, NOW), r = reverseGuide(g);
    expect(r).toMatchObject({ id: g.id, name: 'Crête (sens inverse)', distanceKm: g.distanceKm, gainM: g.lossM, lossM: g.gainM });
    expect(g.gainM).toBeGreaterThan(g.lossM!);
    expect(r.line[0]).toEqual(g.line[g.line.length - 1]);
    expect(r.profile![0]).toEqual({ km: 0, ele: g.profile![g.profile!.length - 1].ele });
    expect(r.profile!.every((p, i, a) => !i || p.km >= a[i - 1].km)).toBe(true);
    const twice = reverseGuide(r);
    expect(twice).toMatchObject({ name: 'Crête', line: g.line, gainM: g.gainM, lossM: g.lossM });
    twice.profile!.forEach((p, i) => { expect(p.km).toBeCloseTo(g.profile![i].km, 2); expect(p.ele).toBe(g.profile![i].ele); });
  });
  it('inverser un parcours sans altitude ou d’avant la 4.29 : rien d’inventé', () => {
    const old = { id: 'a', name: 'Vieux', addedAt: '2026-01-01', distanceKm: 1, gainM: 120, line: [[6, 45], [6, 45.01]] as [number, number][] };
    expect(reverseGuide(old)).toMatchObject({ gainM: null, lossM: 120 });
    expect(reverseGuide({ ...old, gainM: null, lossM: null, profile: null })).toMatchObject({ gainM: null, lossM: null, profile: null });
  });
  it('inverser garde la même carte hors ligne : mêmes tuiles', () => {
    const line = climb.map((p, i) => [p.lon + i * 0.0007, p.lat] as [number, number]);
    const keys = (l: [number, number][]) => planTiles(l, 11, 16).tiles.map((t) => `${t.z}/${t.x}/${t.y}`).sort();
    expect(keys([...line].reverse())).toEqual(keys(line));
  });
  it('retour au départ : la trace à l’envers, mesurée ; un seul point ne suffit pas', () => {
    const b = backToStart(climb, NOW);
    expect(b.name).toBe('Retour au départ');
    expect(b.line[0]).toEqual([6, 45.039]);
    expect(b.line[b.line.length - 1]).toEqual([6, 45]);
    expect(b.distanceKm).toBeCloseTo(4.34, 1);
    expect(() => backToStart(climb.slice(0, 1), NOW)).toThrow();
  });
  it('retour au départ : une impasse déjà faite n’est pas refaite', () => {
    const go = (from: [number, number], to: [number, number], n: number) => Array.from({ length: n }, (_, i) => ({ lat: from[0] + ((to[0] - from[0]) * i) / n, lon: from[1] + ((to[1] - from[1]) * i) / n, ele: 1000 }));
    // 1 km vers le nord, impasse de 500 m à l'est aller et retour (trace décalée de 3 m), puis 1 km au nord
    const walk = [...go([45, 6], [45.009, 6], 100), ...go([45.009, 6], [45.009, 6.0063], 50), ...go([45.00903, 6.0063], [45.00903, 6], 50), ...go([45.009, 6], [45.018, 6], 100)];
    const b = backToStart(walk, NOW);
    expect(b.distanceKm).toBeGreaterThan(1.9);
    expect(b.distanceKm).toBeLessThan(2.1); // 3 km parcourus, 2 km pour rentrer
    expect(Math.max(...b.line.map((p) => p[0]))).toBeLessThan(6.0005);
    // une ligne sans retour en arrière garde tous ses points
    expect(backToStart(climb, NOW).line).toHaveLength(climb.length);
  });
});
