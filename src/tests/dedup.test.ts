// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { parseActivityXml } from '../lib/gpxParser';
import { stravaToActivity } from '../lib/cloudServices';
import { mergeActivities } from '../lib/dedup';
import { streamsToPoints, mapStravaSport } from '../../supabase/functions/_shared/strava';
import { ActivityRecord } from '../types/altyo';

const USER = 'u1';

/** Une sortie « réelle » : 1 point/s, comme l'enregistre une montre. */
function track(startIso: string, seconds: number, lat0: number, speedDegPerSec = 0.00003) {
  const start = Date.parse(startIso);
  return Array.from({ length: seconds }, (_, i) => ({
    lat: lat0 + i * speedDegPerSec,
    lon: 6.0 + Math.sin(i / 60) * 0.001,
    ele: 900 + Math.sin(i / 300) * 40,
    t: i,
    time: new Date(start + i * 1000).toISOString(),
    hr: 140 + (i % 10)
  }));
}

function watchGpx(name: string, pts: ReturnType<typeof track>): ActivityRecord {
  const body = pts
    .map((p) => `<trkpt lat="${p.lat}" lon="${p.lon}"><ele>${p.ele}</ele><time>${p.time}</time></trkpt>`)
    .join('');
  return parseActivityXml(`<?xml version="1.0"?><gpx version="1.1"><trk><name>${name}</name><trkseg>${body}</trkseg></trk></gpx>`, name, USER, 'running');
}

/** Même sortie vue par Strava : flux allégés (≤1500 points), départ décalé de 3 s, sport « TrailRun ». */
function stravaCopy(name: string, pts: ReturnType<typeof track>): ActivityRecord {
  const startDate = new Date(Date.parse(pts[0].time) + 3000).toISOString();
  const points = streamsToPoints(
    {
      latlng: { data: pts.map((p) => [p.lat, p.lon] as [number, number]) },
      altitude: { data: pts.map((p) => p.ele) },
      time: { data: pts.map((p) => p.t) },
      heartrate: { data: pts.map((p) => p.hr) }
    },
    startDate
  );
  return stravaToActivity({ name, sport: mapStravaSport('TrailRun'), points } as any, USER);
}

// 50 sorties sur 25 jours : une le matin, une le soir (même jour, à ne PAS fusionner entre elles)
const tracks = Array.from({ length: 50 }, (_, k) => {
  const day = String(1 + Math.floor(k / 2)).padStart(2, '0');
  const hour = k % 2 === 0 ? '07' : '18';
  return { name: `Sortie ${k}`, pts: track(`2026-11-${day}T${hour}:00:00Z`, 1800 + k * 30, 44.5 + (k % 2) * 0.01) };
});
const fromWatch = tracks.map((t) => watchGpx(t.name, t.pts));
const fromStrava = tracks.map((t) => stravaCopy(t.name, t.pts));

describe('Anti-doublons multi-sources (lot 1.1)', () => {
  it('montre puis Strava : 0 doublon sur 50 sorties, la trace montre (plus dense) est gardée', () => {
    const first = mergeActivities([], fromWatch);
    expect(first.added).toHaveLength(50);
    const second = mergeActivities(first.activities, fromStrava);
    expect(second.activities).toHaveLength(50);
    expect(second.added).toHaveLength(0);
    expect(second.duplicates).toBe(50);
    expect(second.replaced).toHaveLength(0);
    expect(second.activities.every((a) => a.source === 'gpx')).toBe(true);
  });

  it('Strava puis montre : la trace plus dense remplace la copie Strava en gardant son identifiant', () => {
    const first = mergeActivities([], fromStrava);
    const second = mergeActivities(first.activities, fromWatch);
    expect(second.activities).toHaveLength(50);
    expect(second.replaced).toHaveLength(50);
    expect(second.activities.every((a) => a.source === 'gpx')).toBe(true);
    const ids = new Set(first.activities.map((a) => a.id));
    expect(second.activities.every((a) => ids.has(a.id))).toBe(true);
  });

  it('les deux sources mélangées dans un même import ne créent pas de doublon', () => {
    const mixed = fromWatch.flatMap((w, i) => [fromStrava[i], w]);
    const res = mergeActivities([], mixed);
    expect(res.activities).toHaveLength(50);
    expect(res.added).toHaveLength(50);
    expect(res.added.every((a) => a.source === 'gpx')).toBe(true);
  });

  it('ne fusionne pas des sorties différentes', () => {
    const base = tracks[0].pts;
    const later = track('2026-11-01T07:03:00Z', 1800, 44.5); // départ 3 min plus tard
    const longer = track('2026-11-01T07:00:00Z', 1800, 44.5, 0.00004); // même départ, distance nettement plus longue
    const res = mergeActivities([watchGpx('a', base)], [watchGpx('b', later), watchGpx('c', longer)]);
    expect(res.activities).toHaveLength(3);
  });

  it('une saisie manuelle (sans trace) n’est jamais fusionnée avec une trace GPS', () => {
    const manual: ActivityRecord = { ...fromWatch[0], id: 'm1', hash: 'manual_1', points: [], splits: [] };
    const res = mergeActivities([manual], [fromWatch[0]]);
    expect(res.activities).toHaveLength(2);
  });
});

it('seuil de distance : 4 % d’écart = doublon, 6 % = deux sorties', () => {
  const a = fromWatch[0];
  expect(mergeActivities([a], [{ ...a, hash: 'x', distanceKm: a.distanceKm * 1.04 }]).activities).toHaveLength(1);
  expect(mergeActivities([a], [{ ...a, hash: 'y', distanceKm: a.distanceKm * 1.06 }]).activities).toHaveLength(2);
});
