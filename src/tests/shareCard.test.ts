// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { safePixelRatio, poisNearRoute, trimEnds, fmtInt } from '../lib/shareCard';
import { mergePois, poisFromGpx, isRouteOnlyGpx } from '../lib/poiImport';

const line: [number, number][] = Array.from({ length: 41 }, (_, i) => [6 + i * 0.001, 45]); // ≈ 3,1 km vers l'est

describe('carte de partage', () => {
  it('masque le départ et l’arrivée', () => {
    const t = trimEnds(line, 300)!;
    expect(t.length).toBe(33);
    expect(trimEnds(line.slice(0, 3), 300)).toBeNull();
  });
  it('points remarquables : seulement ceux du tracé, les plus proches d’abord', () => {
    const p = (id: string, lat: number, lon: number) => ({ id, name: id, type: 'refuge' as const, lat, lon, source: 's', date: null });
    const r = poisNearRoute([p('loin', 45.1, 6.02), p('près', 45.0005, 6.02), p('sur', 45, 6.01)], line);
    expect(r.map((x) => x.id)).toEqual(['sur', 'près']);
  });
  it('plafonne la résolution selon l’appareil', () => {
    expect(safePixelRatio(3, 360, 640, 8192)).toBe(3);
    expect(safePixelRatio(3, 360, 640, 1536)).toBe(2.4);
  });
  it('milliers à l’espace', () => expect(fmtInt(2980)).toBe('2 980'));
});

describe('import de points', () => {
  const gpx = `<gpx><wpt lat="45.1" lon="6.1"><name>Refuge du Col</name><type>hut</type></wpt><wpt lat="45.2" lon="6.2"><name>Ravito 1</name></wpt><wpt lat="200" lon="6"><name>Faux</name></wpt><wpt lat="45" lon="6"/></gpx>`;
  it('lit tous les points valides, nommés ou non, et devine le type', () => {
    const l = poisFromGpx(gpx, 'x.gpx');
    expect(l.map((p) => [p.name, p.type])).toEqual([['Refuge du Col', 'refuge'], ['Ravito 1', 'ravitaillement'], ['Point 4', 'autre']]); // lat 200 : refusé
    expect(new Set(l.map((p) => p.id)).size).toBe(3);
  });
  it('point sans nom : description, puis symbole ; coordonnées absentes : ignoré, jamais posé en 0,0', () => {
    const l = poisFromGpx('<gpx><wpt lat="45" lon="6"><desc>Source sous le rocher</desc></wpt><wpt lat="45" lon="6.1"><sym>Summit</sym></wpt><wpt lon="6"><name>Bancal</name></wpt></gpx>', 'x.gpx');
    expect(l.map((p) => [p.name, p.type, p.note])).toEqual([['Source sous le rocher', 'eau', undefined], ['Summit', 'sommet', undefined]]);
  });
  it('fichier sans point (trace, TCX, GeoJSON) : rien, sans erreur', () => {
    expect(poisFromGpx('{"type":"FeatureCollection"}', 'x')).toEqual([]);
    expect(poisFromGpx('<gpx><trk/></gpx>', 'x')).toEqual([]);
  });
  it('itinéraire sans trace : reconnu comme parcours', () => {
    const rt = (n: number) => '<rtept lat="45" lon="6"/>'.repeat(n);
    expect([isRouteOnlyGpx(`<gpx><rte>${rt(2)}</rte></gpx>`), isRouteOnlyGpx(`<gpx><rte>${rt(1)}</rte></gpx>`), isRouteOnlyGpx(`<gpx><rte>${rt(2)}</rte><trk><trkseg><trkpt lat="45" lon="6"/></trkseg></trk></gpx>`)]).toEqual([true, false, false]);
  });
  it('ignore les doublons', () => {
    const l = poisFromGpx(gpx, 'x.gpx');
    const r = mergePois(l, l);
    expect(r.added).toBe(0); expect(r.skipped).toBe(3);
  });
});
