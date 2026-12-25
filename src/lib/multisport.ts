// Triathlon / duathlon / multisport : regroupe, à l'affichage, les séances enchaînées de disciplines différentes
// (natation, vélo, course) et mesure les transitions à partir des vraies heures de début et de fin. Rien n'est stocké ni inventé :
// sans heure connue, la transition est « indisponible » (null). Testé par src/tests/multisport.test.ts.
import type { HrRef } from '../domain/loadEngine';
import type { ActivityRecord } from '../types/altyo';
import { trimpOf } from '../domain/loadEngine';
import { toIso } from '../domain/planCalendar';

export type Discipline = 'natation' | 'velo' | 'course';
const DISCIPLINE: Partial<Record<ActivityRecord['sport'], Discipline>> = {
  swimming: 'natation',
  road_cycling: 'velo', mtb: 'velo', gravel: 'velo',
  running: 'course', trail: 'course'
};
export const DISCIPLINE_LABEL: Record<Discipline, string> = { natation: 'Natation', velo: 'Vélo', course: 'Course à pied' };

export const startMs = (a: ActivityRecord): number => Date.parse(a.points[0]?.time ?? a.startTime ?? '');
export const endMs = (a: ActivityRecord): number => {
  const last = a.points[a.points.length - 1]?.time;
  return last ? Date.parse(last) : startMs(a) + a.durationSec * 1000;
};

export interface Leg {
  activityId: string;
  discipline: Discipline;
  startMs: number;
  endMs: number;
  durationSec: number;
  distanceKm: number;
  elevationGainM: number;
  trimp: number | null;
}
export interface MultisportGroup {
  id: string;
  kind: 'triathlon' | 'duathlon' | 'multisport';
  date: string;
  legs: Leg[];
  transitions: { from: Discipline; to: Discipline; seconds: number }[];
  totalSec: number;       // du départ de la première à l'arrivée de la dernière, transitions comprises
  distanceKm: number;
  trimp: number | null;   // somme des TRIMP des étapes ; partielle si une étape n'a pas de FC
  trimpComplete: boolean;
}

/** Séances de disciplines différentes enchaînées à moins de `maxGapMin` minutes (recouvrement toléré jusqu'à 60 s). */
export function groupMultisport(activities: ActivityRecord[], maxHr: HrRef | undefined, maxGapMin = 20): MultisportGroup[] {
  const items = activities
    .filter((a) => DISCIPLINE[a.sport] && Number.isFinite(startMs(a)) && Number.isFinite(endMs(a)))
    .sort((a, b) => startMs(a) - startMs(b));

  const chains: ActivityRecord[][] = [];
  for (const a of items) {
    const chain = chains[chains.length - 1];
    const prev = chain?.[chain.length - 1];
    const gap = prev ? (startMs(a) - endMs(prev)) / 1000 : NaN;
    if (prev && DISCIPLINE[a.sport] !== DISCIPLINE[prev.sport] && gap >= -60 && gap <= maxGapMin * 60) chain.push(a);
    else chains.push([a]);
  }

  return chains.filter((c) => c.length >= 2).map((c) => {
    const legs: Leg[] = c.map((a) => ({
      activityId: a.id,
      discipline: DISCIPLINE[a.sport]!,
      startMs: startMs(a),
      endMs: endMs(a),
      durationSec: a.durationSec,
      distanceKm: a.distanceKm,
      elevationGainM: a.elevationGainM,
      trimp: trimpOf(a, maxHr)?.value ?? null
    }));
    const has = (d: Discipline) => legs.some((l) => l.discipline === d);
    const known = legs.filter((l) => l.trimp != null);
    return {
      id: legs[0].activityId,
      kind: has('natation') && has('velo') && has('course') ? 'triathlon' : !has('natation') && has('velo') && has('course') ? 'duathlon' : 'multisport',
      date: toIso(new Date(legs[0].startMs)),
      legs,
      transitions: legs.slice(1).map((l, i) => ({
        from: legs[i].discipline,
        to: l.discipline,
        seconds: Math.max(0, Math.round((l.startMs - legs[i].endMs) / 1000))
      })),
      totalSec: Math.round((legs[legs.length - 1].endMs - legs[0].startMs) / 1000),
      distanceKm: Math.round(legs.reduce((t, l) => t + l.distanceKm, 0) * 100) / 100,
      trimp: known.length ? known.reduce((t, l) => t + l.trimp!, 0) : null,
      trimpComplete: known.length === legs.length
    } as MultisportGroup;
  });
}

/** TRIMP par discipline sur les `days` derniers jours ; les séances sans FC sont comptées à part, jamais estimées. */
export function loadByDiscipline(activities: ActivityRecord[], maxHr: HrRef | undefined, now = Date.now(), days = 28) {
  const since = toIso(new Date(now - (days - 1) * 86400000));
  const out: Record<Discipline, { trimp: number; sessions: number; withoutHr: number }> = {
    natation: { trimp: 0, sessions: 0, withoutHr: 0 }, velo: { trimp: 0, sessions: 0, withoutHr: 0 }, course: { trimp: 0, sessions: 0, withoutHr: 0 }
  };
  for (const a of activities) {
    const d = DISCIPLINE[a.sport];
    if (!d || a.date.slice(0, 10) < since) continue;
    const t = trimpOf(a, maxHr);
    out[d].sessions += 1;
    if (t) out[d].trimp += t.value; else out[d].withoutHr += 1;
  }
  return out;
}
