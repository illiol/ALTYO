// node --experimental-strip-types --no-warnings supabase/functions/_shared/garminPush.test.mjs
import assert from 'node:assert/strict';
import { detailsToInboxRow, ipInRanges, mapGarminSport, parseGarminPush, requestFromGarmin } from './garminPush.ts';

// --- Contrôle d'adresse : plages publiées par Garmin (Activity API, Push Service) ---
assert.ok(ipInRanges('204.77.163.244'));   // exemple de la spécification (204.77.162.0/23)
assert.ok(ipInRanges('185.132.79.10'));
assert.ok(ipInRanges('98.199.125.255'));   // fin de 98.199.124.0/23
assert.ok(!ipInRanges('98.199.126.1'));    // juste après
assert.ok(!ipInRanges('8.8.8.8'));
assert.ok(!ipInRanges('pas une adresse'));
assert.ok(!ipInRanges('300.1.1.1'));
assert.ok(requestFromGarmin('10.0.0.1, 204.77.162.5'));  // chaîne de relais : une adresse Garmin suffit
assert.ok(!requestFromGarmin('10.0.0.1, 1.2.3.4'));
assert.ok(!requestFromGarmin(null));

// --- Sports ---
assert.equal(mapGarminSport('TRAIL_RUNNING'), 'trail');
assert.equal(mapGarminSport('RUNNING'), 'running');
assert.equal(mapGarminSport('mountain_biking'), 'mtb');
assert.equal(mapGarminSport('KAYAKING_V2'), 'endurance_other');
assert.equal(mapGarminSport(undefined), 'endurance_other');

// --- Séance (forme du résumé « Activity Details » de la spécification) ---
const t0 = 1669313992;
const samples = Array.from({ length: 5000 }, (_, i) => ({
  startTimeInSeconds: t0 + i,
  latitudeInDegree: 38.83 + i * 1e-5,
  longitudeInDegree: -94.74 + i * 1e-5,
  elevationInMeters: 314 + i * 0.1,
  heartRate: 100 + (i % 50),
  stepsPerMinute: 84,
  powerInWatts: i % 5 === 1 ? 0 : 200,
  timerDurationInSeconds: i - 100 > 0 ? i - 100 : 0 // pauses : le chrono avance moins vite que l'horloge
}));
const detail = {
  userId: 'u-garmin-1', summaryId: '5001968355-detail', activityId: 5001968355,
  summary: {
    durationInSeconds: 5000, startTimeInSeconds: t0, activityType: 'TRAIL_RUNNING', activityName: 'Sortie test',
    averageHeartRateInBeatsPerMinute: 144, maxHeartRateInBeatsPerMinute: 159, averageRunCadenceInStepsPerMinute: 84,
    distanceInMeters: 10250.5, totalElevationGainInMeters: 16, totalElevationLossInMeters: 22, activeKilocalories: 367
  },
  samples
};
const row = detailsToInboxRow(detail);
assert.equal(row.summaryId, '5001968355-detail');
assert.equal(row.startDate, new Date(t0 * 1000).toISOString());
assert.equal(row.payload.name, 'Sortie test');
assert.equal(row.payload.sport, 'trail');
assert.ok(row.payload.points.length <= 1501, 'allégé à ~1500 points');
assert.equal(row.payload.points.at(-1).time, new Date((t0 + 4999) * 1000).toISOString(), 'arrivée conservée');
assert.equal(row.payload.points[0].cad, 84);
assert.equal(row.payload.points[1].power, 200);
assert.equal(row.payload.summary.distanceKm, 10.2505);
assert.equal(row.payload.summary.durationSec, 4899, 'temps chrono (pauses exclues), pas la durée brute');
assert.equal(row.payload.summary.avgPower, 200, 'moyenne des watts non nuls');
assert.equal(row.payload.summary.avgCadence, 84);
assert.equal(row.payload.summary.calories, 367);

// --- À ignorer : sans GPS, manuelle, séance parente d'un multisport, données absentes ---
assert.equal(detailsToInboxRow({ ...detail, samples: samples.map(({ latitudeInDegree, longitudeInDegree, ...s }) => s) }), null);
assert.equal(detailsToInboxRow({ ...detail, samples: [] }), null);
assert.equal(detailsToInboxRow({ ...detail, summary: { ...detail.summary, isParent: true } }), null);
assert.equal(detailsToInboxRow({ ...detail, summaryId: undefined }), null);
assert.equal(detailsToInboxRow(null), null);

// --- Corps PUSH : seul « activityDetails » avec userId est retenu ---
assert.equal(parseGarminPush({ activityDetails: [detail, { summaryId: 'sans-user' }] }).length, 1);
assert.equal(parseGarminPush({ activities: [detail] }).length, 0);
assert.equal(parseGarminPush({ activityFiles: [{ userId: 'x', callbackURL: 'https://apis.garmin.com/x' }] }).length, 0);
assert.equal(parseGarminPush(null).length, 0);

console.log('garminPush.test OK');
