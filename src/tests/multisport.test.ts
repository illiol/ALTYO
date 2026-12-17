import { describe, it, expect } from 'vitest';
import { groupMultisport, loadByDiscipline } from '../lib/multisport';
import type { ActivityRecord, SportId } from '../types/altyo';

const T0 = Date.parse('2026-06-14T07:00:00Z');
const min = (m: number) => m * 60000;

/** Séance de `dur` minutes commençant `startMin` minutes après T0 ; hr facultatif (points toutes les 10 s). */
function act(id: string, sport: SportId, startMin: number, dur: number, hr?: number, withPoints = true): ActivityRecord {
  const n = (dur * 60) / 10 + 1;
  const points = withPoints
    ? Array.from({ length: n }, (_, i) => ({ lat: 45, lon: 6 + i * 1e-4, ele: 100, hr, time: new Date(T0 + min(startMin) + i * 10000).toISOString() }))
    : [];
  return {
    id, userId: 'u', title: id, sport, date: '2026-06-14', durationSec: dur * 60, distanceKm: dur / 6, elevationGainM: 0, elevationLossM: 0,
    maxEleM: 100, minEleM: 100, avgSpeedKmh: 10, trainingLoad: 10, source: 'garmin', hash: id, points, splits: [],
    startTime: new Date(T0 + min(startMin)).toISOString()
  } as ActivityRecord;
}

describe('Triathlon : groupement des étapes', () => {
  // natation 0-30, T1 3 min, vélo 33-93, T2 2 min, course 95-125
  const tri = [act('swim', 'swimming', 0, 30, 130), act('bike', 'road_cycling', 33, 60, 130), act('run', 'running', 95, 30, 130)];

  it('regroupe natation, vélo, course en un triathlon avec les vraies transitions', () => {
    const g = groupMultisport(tri, 190);
    expect(g).toHaveLength(1);
    expect(g[0].kind).toBe('triathlon');
    expect(g[0].legs.map((l) => l.discipline)).toEqual(['natation', 'velo', 'course']);
    expect(g[0].transitions).toEqual([
      { from: 'natation', to: 'velo', seconds: 180 },
      { from: 'velo', to: 'course', seconds: 120 }
    ]);
    expect(g[0].totalSec).toBe(125 * 60);
    expect(g[0].trimp).toBe(g[0].legs.reduce((t, l) => t + l.trimp!, 0));
    expect(g[0].trimpComplete).toBe(true);
  });

  it('sans natation : duathlon ; l’ordre des fichiers importés n’a pas d’importance', () => {
    const g = groupMultisport([tri[2], tri[1]], 190);
    expect(g[0].kind).toBe('duathlon');
  });

  it('deux séances de la même discipline, ou trop éloignées, ne sont pas groupées', () => {
    expect(groupMultisport([act('r1', 'running', 0, 30), act('r2', 'trail', 32, 30)], 190)).toHaveLength(0);
    expect(groupMultisport([act('s', 'swimming', 0, 30), act('b', 'road_cycling', 90, 60)], 190)).toHaveLength(0); // 60 min d'écart
  });

  it('étape sans FC : TRIMP global partiel, jamais estimé', () => {
    const g = groupMultisport([act('s', 'swimming', 0, 30), act('b', 'road_cycling', 33, 60, 130)], 190);
    expect(g[0].legs[0].trimp).toBeNull();
    expect(g[0].trimpComplete).toBe(false);
  });

  it('séance sans trace : les heures viennent du résumé (startTime + durée)', () => {
    const g = groupMultisport([act('s', 'swimming', 0, 30, undefined, false), act('b', 'road_cycling', 33, 60, undefined, false)], 190);
    expect(g).toHaveLength(1);
    expect(g[0].transitions[0].seconds).toBe(180);
  });

  it('sans heure connue : la séance est ignorée (aucune transition inventée)', () => {
    const noTime = { ...act('s', 'swimming', 0, 30, undefined, false), startTime: undefined };
    expect(groupMultisport([noTime, act('b', 'road_cycling', 33, 60)], 190)).toHaveLength(0);
  });
});

describe('Charge par discipline', () => {
  it('somme les TRIMP par discipline et compte à part les séances sans FC', () => {
    const now = T0 + min(300);
    const r = loadByDiscipline([act('b', 'road_cycling', 33, 60, 130), act('s', 'swimming', 0, 30)], 190, now);
    expect(r.velo).toEqual({ trimp: 120, sessions: 1, withoutHr: 0 });
    expect(r.natation).toEqual({ trimp: 0, sessions: 1, withoutHr: 1 });
    expect(r.course.sessions).toBe(0);
  });
});
