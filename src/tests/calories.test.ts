// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyWatchSummary, buildActivityFromPoints, measuredCalories, parseActivityXml } from '../lib/gpxParser';

const pts = Array.from({ length: 121 }, (_, i) => ({ lat: 44.56 + i * 0.0005, lon: 6.5, ele: 1000 + i * 5, time: new Date(Date.parse('2026-12-20T08:00:00Z') + i * 20000).toISOString() }));
const build = () => buildActivityFromPoints(pts, 'x', 'u', 'trail', 'gpx');

describe('calories : celles de la montre, ou rien', () => {
  it('aucune calorie calculée depuis la distance', () => expect(build().calories).toBeUndefined());
  it('anciennes calories calculées : reconnues, même si la montre a remplacé la distance', () => {
    const old = { ...build(), calories: Math.round(build().distanceKm * 62 + 600 * 0.4) };
    expect(measuredCalories(old)).toBeUndefined();
    expect(measuredCalories(applyWatchSummary(old, { distanceKm: 6.9, elevationGainM: 640 }))).toBeUndefined();
  });
  it('calories mesurées : gardées', () => {
    expect(measuredCalories(applyWatchSummary(build(), { calories: 512 }))).toBe(512);
    expect(measuredCalories(build())).toBeUndefined();
  });
  it('TCX : somme des tours comptée par la montre', () => {
    const tp = pts.map((p) => `<Trackpoint><Time>${p.time}</Time><Position><LatitudeDegrees>${p.lat}</LatitudeDegrees><LongitudeDegrees>${p.lon}</LongitudeDegrees></Position></Trackpoint>`).join('');
    const tcx = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap><Calories>210</Calories><Track>${tp}</Track></Lap><Lap><Calories>95</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`;
    expect(parseActivityXml(tcx, 'x', 'u').calories).toBe(305);
  });
});
