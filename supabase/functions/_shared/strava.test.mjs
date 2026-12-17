// Lancer : node --experimental-strip-types supabase/functions/_shared/strava.test.mjs
import assert from 'node:assert/strict';
import { mapStravaSport, streamsToPoints, processStravaBatch } from './strava.ts';

const n = 3001;
const streams = {
  latlng: { data: Array.from({ length: n }, (_, i) => [44 + i / 1e4, 6 + i / 1e4]) },
  altitude: { data: Array.from({ length: n }, (_, i) => 800 + i) },
  time: { data: Array.from({ length: n }, (_, i) => i * 2) },
  heartrate: { data: Array.from({ length: n }, () => 150) }
};
const pts = streamsToPoints(streams, '2026-12-01T08:00:00Z', 1500);
assert.ok(pts.length <= 1501, `trop de points : ${pts.length}`);
assert.deepEqual(pts[0], { lat: 44, lon: 6, ele: 800, time: '2026-12-01T08:00:00.000Z', hr: 150 });
assert.equal(pts.at(-1).lat, 44 + 3000 / 1e4);                 // arrivée conservée
assert.equal(pts.at(-1).time, '2026-12-01T09:40:00.000Z');      // 3000 x 2 s = 1 h 40
assert.deepEqual(streamsToPoints({}, '2026-12-01T08:00:00Z'), []); // activité sans GPS
assert.equal(streamsToPoints({ latlng: { data: [[1, 2], [3, 4]] } }, '2026-12-01T08:00:00Z')[1].hr, undefined);
assert.equal(mapStravaSport('TrailRun'), 'trail');
assert.equal(mapStravaSport('Kitesurf'), 'endurance_other');

// processStravaBatch : arrêts sans perte de curseur
const act = (id, gps = true) => ({ id, name: `A${id}`, start_date: `2026-11-${String(id).padStart(2, '0')}T08:00:00Z`, sport_type: 'Run', start_latlng: gps ? [44, 6] : [] });
const ok = { status: 200, json: async () => ({ latlng: { data: [[44, 6], [44.01, 6]] }, time: { data: [0, 60] } }) };
const statusOf = (m) => async (id) => m[id] ? { status: m[id], json: async () => ({}) } : ok;

let b = await processStravaBatch([act(1), act(2, false), act(3), act(4)], statusOf({ 4: 429 }), 10);
assert.equal(b.activities.length, 2);             // 1 et 3 (2 sans GPS passée)
assert.equal(b.lastProcessed, act(3).start_date); // 4 sera retentée
assert.equal(b.processed, 3);
assert.equal(b.rateLimited, true);

b = await processStravaBatch([act(1), act(2), act(3)], statusOf({ 2: 404 }), 10);
assert.equal(b.activities.length, 2);             // activité supprimée : passée, pas de blocage
assert.equal(b.lastProcessed, act(3).start_date);

b = await processStravaBatch([act(1), act(2)], statusOf({ 1: 503 }), 10);
assert.deepEqual([b.activities.length, b.lastProcessed, b.unavailable], [0, null, true]);

b = await processStravaBatch([act(1), act(2), act(3)], statusOf({}), 2);
assert.deepEqual([b.activities.length, b.processed], [2, 2]);

// Webhook (lot A2)
import { parseStravaEvent, withInbox } from './strava.ts';
assert.deepEqual(parseStravaEvent({ object_type: 'activity', aspect_type: 'create', object_id: 42, owner_id: 7 }),
  { kind: 'activity', athleteId: '7', activityId: 42 });
assert.equal(parseStravaEvent({ object_type: 'activity', aspect_type: 'update', object_id: 42, owner_id: 7 }), null);
assert.deepEqual(parseStravaEvent({ object_type: 'athlete', aspect_type: 'update', object_id: 7, owner_id: 7, updates: { authorized: 'false' } }),
  { kind: 'deauthorize', athleteId: '7' });
assert.equal(parseStravaEvent({}), null);
{
  let calls = 0;
  const cached = { latlng: { data: [[44, 6], [44.01, 6.01]] } };
  const f = withInbox(new Map([[1, cached]]), async () => { calls++; return { status: 200, json: async () => ({}) }; });
  const r = await processStravaBatch(
    [{ id: 1, name: 'A', start_date: '2026-12-01T08:00:00Z', sport_type: 'Run', start_latlng: [44, 6] },
     { id: 2, name: 'B', start_date: '2026-12-02T08:00:00Z', sport_type: 'Run', start_latlng: [44, 6] }], f, 10);
  assert.equal(calls, 1, 'seule l’activité absente de la boîte est demandée à Strava');
  assert.equal(r.activities.length, 1);
  assert.equal(r.activities[0].name, 'A');
}
// Données montre (cadence, puissance, résumé Strava)
{
  const p = streamsToPoints({ latlng: { data: [[1, 2], [3, 4]] }, cadence: { data: [80, 82] }, watts: { data: [210, 0] } }, '2026-12-01T08:00:00Z');
  assert.equal(p[0].cad, 80);
  assert.equal(p[0].power, 210);
  assert.equal(p[1].power, undefined);
  const r = await processStravaBatch([{ id: 9, name: 'V', start_date: '2026-12-01T08:00:00Z', sport_type: 'Ride', start_latlng: [44, 6],
    distance: 42195, moving_time: 5400, total_elevation_gain: 612, average_heartrate: 141.6, max_heartrate: 171, average_watts: 188, average_cadence: 86 }],
    async () => ({ status: 200, json: async () => ({ latlng: { data: [[44, 6], [44.1, 6]] } }) }), 10);
  assert.deepEqual(r.activities[0].summary, { distanceKm: 42.195, durationSec: 5400, elevationGainM: 612, avgHr: 141.6, maxHr: 171, avgCadence: 86, avgPower: 188, calories: undefined });
}
console.log('strava.test OK');
