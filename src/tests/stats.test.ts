import { describe, it, expect } from 'vitest';
import { bestEffortSec, computeRecords, weeklyPlannedVsDone } from '../lib/stats';
import { buildActivityFromPoints } from '../lib/gpxParser';
import { PlannedSession, TrackPoint } from '../types/altyo';
import { weekStart } from '../domain/planCalendar';

// ~1 km de latitude = 1/111.19 degré ; un point toutes les 10 s
const KM_DEG = 1 / 111.195;
function run(startIso: string, paceSecPerKm: number[], stepSec = 10): TrackPoint[] {
  const pts: TrackPoint[] = [{ lat: 45, lon: 6, ele: 500, time: startIso }];
  let t = Date.parse(startIso);
  let lat = 45;
  for (const pace of paceSecPerKm) {
    const steps = pace / stepSec;
    for (let s = 0; s < steps; s++) {
      lat += KM_DEG / steps;
      t += stepSec * 1000;
      pts.push({ lat, lon: 6, ele: 500, time: new Date(t).toISOString() });
    }
  }
  pts.push({ lat: lat + KM_DEG / 50, lon: 6, ele: 500, time: new Date(t + 10000).toISOString() }); // +20 m : distances pile au-dessus des cibles
  return pts;
}

describe('Records et prévu/réalisé (lot 1.6)', () => {
  it('meilleur effort : trouve le km le plus rapide au milieu de la sortie', () => {
    const pts = run('2026-12-01T08:00:00Z', [360, 360, 240, 360, 360]); // 3e km en 4:00
    expect(bestEffortSec(pts, 1)).toBeGreaterThanOrEqual(238);
    expect(bestEffortSec(pts, 1)).toBeLessThanOrEqual(242);
    expect(bestEffortSec(pts, 5)).toBeCloseTo(1680, -1);
    expect(bestEffortSec(pts, 10)).toBeNull(); // trace trop courte
  });

  it('records par sport, meilleurs temps pour la course seulement', () => {
    const a = buildActivityFromPoints(run('2026-12-01T08:00:00Z', [300, 300, 300, 300, 300]), 'Rapide', 'u', 'running', 'gpx');
    const b = buildActivityFromPoints(run('2026-12-03T08:00:00Z', Array(10).fill(330)), 'Longue', 'u', 'running', 'gpx');
    const c = buildActivityFromPoints(run('2026-12-04T08:00:00Z', Array(20).fill(120)), 'Vélo', 'u', 'road_cycling', 'gpx');
    const recs = computeRecords([a, b, c]);
    const running = recs.find((r) => r.sport === 'running')!;
    const get = (label: string) => running.records.find((r) => r.label === label);
    expect(get('Plus longue distance')!.activityTitle).toBe('Longue');
    expect(get('Meilleur 5 km')!.activityTitle).toBe('Rapide');
    expect(get('Meilleur 5 km')!.value).toBeCloseTo(1500, -1);
    expect(get('Meilleur 10 km')!.activityTitle).toBe('Longue');
    const bike = recs.find((r) => r.sport === 'road_cycling')!;
    expect(bike.records.some((r) => r.label.startsWith('Meilleur'))).toBe(false);
  });

  it('semaine commençant le lundi', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // lundi
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // dimanche
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
  });

  it('prévu vs réalisé par semaine', () => {
    const s = (date: string, min: number, status: PlannedSession['status']): PlannedSession =>
      ({ id: date + min, userId: 'u', date, sport: 'running', title: 't', sessionType: 'EF', phase: 'developpement',
        targetDurationMin: min, targetDistanceKm: 10, intensityZone: 'Z2', targetLoad: 40, description: '', status }) as PlannedSession;
    const act = buildActivityFromPoints(run('2026-12-08T08:00:00Z', [360, 360]), 'x', 'u', 'running', 'gpx');
    const weeks = weeklyPlannedVsDone(
      [s('2026-12-08', 60, 'completed'), s('2026-12-10', 45, 'planned'), s('2026-12-12', 0, 'rest'), s('2026-12-15', 30, 'planned')],
      [act],
      '2026-12-16'
    );
    expect(weeks).toHaveLength(8);
    expect(weeks[0]).toMatchObject({ week: '2026-12-14', plannedSessions: 1, plannedMin: 30, activityCount: 0 });
    expect(weeks[1]).toMatchObject({ week: '2026-12-07', plannedSessions: 2, completedSessions: 1, plannedMin: 105, doneMin: 12, activityCount: 1 });
  });
});
