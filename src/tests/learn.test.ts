import { describe, expect, it } from 'vitest';
import { settingsOf, settingsPatch } from '../lib/accountSettings';
import { zoneCue } from '../domain/sessionSteps';
import { raceMinutes } from '../domain/planShape';
import { intensityLine, learnedRefs, pieces, raceEstimate, weakPoint, weekReview } from '../domain/learn';
import { addDays } from '../domain/planCalendar';
import { originalVersion } from '../domain/dayChoice';
import type { TargetRace } from '../domain/targetRace';
import type { ActivityRecord, AthleteProfile, PlannedSession, TrackPoint } from '../types/altyo';

const TODAY = '2026-12-20'; // dimanche
const REF = { max: 190, rest: 50 }; // zone 2 : 134 à 148 ; zone 3 : 148 à 162 ; zone 4 dès 162
type Leg = [km: number, slopePct: number, kmh: number, hr?: number];
/** Trace synthétique : un point toutes les 5 s, vers le nord. */
function run(id: string, date: string, legs: Leg[], o: Partial<ActivityRecord> = {}): ActivityRecord {
  const points: TrackPoint[] = []; let lat = 45, ele = 1000, t = Date.parse(`${date}T08:00:00Z`);
  for (const [km, slope, kmh, hr] of legs) for (let d = 0, step = kmh / 720; d < km; d += step) { points.push({ lat, lon: 6, ele, hr, time: new Date(t).toISOString() }); lat += step / 111.195; ele += step * slope * 10; t += 5000; }
  return { id, userId: 'u', title: id, sport: 'trail', date, durationSec: (t - Date.parse(`${date}T08:00:00Z`)) / 1000, distanceKm: legs.reduce((s, l) => s + l[0], 0), elevationGainM: 0, elevationLossM: 0, maxEleM: 0, minEleM: 0, avgSpeedKmh: 0, trainingLoad: 50, source: 'fit', hash: id, points, splits: [], ...o } as ActivityRecord;
}
const profile = (p: Partial<AthleteProfile> = {}) => ({ id: 'u', maxHr: 190, restingHr: 50, vmaKmh: 15, ...p }) as AthleteProfile;
const back = (n: number) => addDays(TODAY, -n);
/** Footing : 2 km d'échauffement, plat en zone 2, montée à 12 % en zone 3, descente. */
const footing = (id: string, n: number, kmh = 10, climbKmh = 5) => run(id, back(n), [[2, 0, kmh, 125], [4, 0, kmh, 141], [1.5, 12, climbKmh, 155], [1.5, -12, 11, 140]]);
const month = [footing('a', 3), footing('b', 10, 10.2), footing('c', 17, 9.8)];

describe('mesures', () => {
  it('150 m par morceau, arrêts et pauses retirés', () => {
    const a = run('x', TODAY, [[1, 0, 10, 140]]), moved = pieces(a);
    expect(moved.length).toBe(6);
    expect(moved[0].km / (moved[0].sec / 3600)).toBeCloseTo(10, 0);
    const still = a.points[60], stop = Array.from({ length: 30 }, (_, i) => ({ ...still, time: new Date(Date.parse(still.time!) + 5000 * (i + 1)).toISOString() }));
    const later = a.points.slice(61).map((p) => ({ ...p, time: new Date(Date.parse(p.time!) + 150000).toISOString() }));
    const b = { ...a, points: [...a.points.slice(0, 61), ...stop, ...later] };
    expect(pieces(b).reduce((t, p) => t + p.sec, 0)).toBeCloseTo(moved.reduce((t, p) => t + p.sec, 0), -1);
  });
  it('sans heures ou sans altitudes : rien', () => {
    const a = run('x', TODAY, [[1, 0, 10, 140]]);
    expect(pieces({ ...a, points: a.points.map(({ time, ...p }) => p) })).toEqual([]);
    expect(pieces({ ...a, points: a.points.map((p) => ({ ...p, ele: 0 })) })).toEqual([]);
  });
});

describe('repères appris', () => {
  it('allure facile et montée : la valeur du milieu de 3 sorties, avec leurs dates', () => {
    const { refs } = learnedRefs(profile(), month, REF, TODAY), easy = refs.find((r) => r.id === 'easy')!, climb = refs.find((r) => r.id === 'climb')!;
    expect(easy.value).toBeGreaterThan(355); expect(easy.value).toBeLessThan(365); // 10 km/h = 6:00 /km
    expect(easy.from.map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(climb.value).toBeGreaterThan(560); expect(climb.value).toBeLessThan(640); // 5 km/h à 12 %
    expect(easy.patch).toEqual({ easyPaceSecKm: easy.value });
  });
  it('moins de 3 sorties comparables, ou pas de FC : rien n’est inventé', () => {
    expect(learnedRefs(profile(), month.slice(1), REF, TODAY).refs).toEqual([]);
    expect(learnedRefs(profile(), month.slice(1), REF, TODAY).missing[0]).toMatch(/2 sur 3/);
    expect(learnedRefs(profile(), month, undefined, TODAY)).toMatchObject({ refs: [], missing: [expect.stringMatching(/fréquence cardiaque/)] });
    expect(learnedRefs(profile(), month.map((a) => ({ ...a, source: 'demo' as const })), REF, TODAY).refs).toEqual([]);
  });
  it('trop vite pour la zone 2 : ne compte pas comme allure facile', () => {
    const fast = month.map((a, i) => run(`f${i}`, a.date, [[8, 0, 12, 170]]));
    expect(learnedRefs(profile(), fast, REF, TODAY).refs.some((r) => r.id === 'easy')).toBe(false);
  });
  it('un point d’étape toutes les 4 semaines, et rien à changer si l’écart est minime', () => {
    const w = learnedRefs(profile({ refsAt: back(10) }), month, REF, TODAY);
    expect(w.nextDate).toBe(addDays(back(10), 28)); expect(w.refs.every((r) => r.patch === null)).toBe(true);
    expect(learnedRefs(profile({ refsAt: back(28) }), month, REF, TODAY).nextDate).toBeNull();
    const v = learnedRefs(profile(), month, REF, TODAY).refs.find((r) => r.id === 'easy')!.value;
    expect(learnedRefs(profile({ easyPaceSecKm: v + 2 }), month, REF, TODAY).refs.find((r) => r.id === 'easy')!.patch).toBeNull();
  });
  it('30 min dures relèvent le seuil et la VMA, un footing jamais, et rien ne les baisse', () => {
    const hard = run('dur', back(5), [[2, 0, 9, 130], [7, 0, 13, 172]]);
    const { refs } = learnedRefs(profile({ vmaKmh: 13.5, thresholdPaceSecKm: 290 }), [hard], REF, TODAY);
    expect(refs.find((r) => r.id === 'threshold')!.value).toBeCloseTo(277, -1);
    expect(refs.find((r) => r.id === 'vma')!.value).toBeCloseTo(14.1, 0);
    expect(learnedRefs(profile({ vmaKmh: 18, thresholdPaceSecKm: 200 }), [hard], REF, TODAY).refs).toEqual([]);
    expect(learnedRefs(profile(), month, REF, TODAY).refs.map((r) => r.id)).toEqual(['easy', 'climb']);
    const downhill = run('pente', back(5), [[2, 0, 9, 130], [8, -4, 15, 172]]);
    expect(learnedRefs(profile({ vmaKmh: 13.5 }), [downhill], REF, TODAY).refs).toEqual([]);
  });
});

/** Profil de course : montée de `up` m à `slope` %, puis descente, le reste plat. */
const race = (km: number, up: number, slope: number): TargetRace => {
  const c = up / slope / 10, profileOf = (k: number) => (k < c ? k * slope * 10 : k < 2 * c ? up - (k - c) * slope * 10 : 0);
  return { name: 'Course', distanceKm: km, hasElevation: true, profile: Array.from({ length: 301 }, (_, i) => ({ km: (i * km) / 300, ele: 1000 + profileOf((i * km) / 300) })), segments: [], keyPoints: [], line: [], technical: false, dismissedNeeds: [], acceptedNeeds: [] } as unknown as TargetRace;
};
const eight = [3, 8, 13, 18, 24, 33, 40, 50].map((n) => footing(`s${n}`, n));

describe('temps de course', () => {
  it('une fourchette, autour de ce que donnent tes vitesses', () => {
    const e = raceEstimate(race(30, 1200, 12), eight, TODAY);
    if (!('ok' in e)) throw new Error(e.missing);
    // 10 km à 5 km/h, 10 km à 11 km/h, 10 km à 10 km/h : 3 h 55 sans fatigue
    expect(e.ok.lowMin).toBeGreaterThan(230); expect(e.ok.highMin).toBeGreaterThan(e.ok.lowMin + 10); expect(e.ok.highMin).toBeLessThan(310);
    expect(e.ok).toMatchObject({ outings: 8, holeKm: 0 });
  });
  it('plus lent en montée : la course s’allonge', () => {
    const slow = eight.map((a) => footing(a.id, Math.round((Date.parse(TODAY) - Date.parse(a.date)) / 864e5), 10, 4));
    const a = raceEstimate(race(30, 1200, 12), eight, TODAY), b = raceEstimate(race(30, 1200, 12), slow, TODAY);
    if (!('ok' in a) || !('ok' in b)) throw new Error();
    expect(b.ok.lowMin).toBeGreaterThan(a.ok.lowMin + 20);
  });
  it('dit ce qui manque au lieu d’inventer', () => {
    const miss = (e: ReturnType<typeof raceEstimate>) => ('missing' in e ? e.missing : 'estimé');
    expect(miss(raceEstimate(undefined, eight, TODAY))).toMatch(/GPX/);
    expect(miss(raceEstimate({ ...race(30, 1200, 12), profile: null }, eight, TODAY))).toMatch(/altitudes/);
    expect(miss(raceEstimate(race(30, 1200, 12), eight.slice(0, 3), TODAY))).toMatch(/tu en as 3/);
    expect(miss(raceEstimate(race(30, 1200, 12), eight.slice(0, 5).concat(footing('z', 26)), TODAY))).toMatch(/28 jours/);
    expect(miss(raceEstimate(race(30, 2500, 28), eight, TODAY))).toMatch(/plus de 20 %/);
    expect(miss(raceEstimate(race(10, 0.001, 1), eight, TODAY))).toMatch(/30 min/);
  });
  it('course courte avec un seuil connu : 10 km plat à 13 km/h de seuil', () => {
    const e = raceEstimate(race(10, 0.001, 1), eight, TODAY, 277);
    if (!('ok' in e)) throw new Error(e.missing);
    expect(e.ok.lowMin).toBeGreaterThanOrEqual(44); expect(e.ok.lowMin).toBeLessThanOrEqual(49); expect(e.ok.highMin).toBeLessThanOrEqual(56);
  });
});

const ses = (id: string, date: string, o: Partial<PlannedSession> = {}) => ({ id, userId: 'u', date, sport: 'trail', title: id, sessionType: 'EF', phase: 'developpement', targetDurationMin: 50, intensityZone: 'Z2', targetLoad: 40, description: 'Footing', status: 'planned', ...o }) as PlannedSession;

describe('priorité', () => {
  const plan = [ses('facile', addDays(TODAY, 2)), ses('seuil', addDays(TODAY, 4), { intensityZone: 'Z4' }), ses('longue', addDays(TODAY, 6), { targetDurationMin: 120 })];
  it('montée de la course jamais approchée : la séance facile devient une montée, même durée, réversible', () => {
    const w = weakPoint(month, plan, REF, race(30, 1200, 12), TODAY, true)!;
    expect(w.kind).toBe('montee'); expect(w.why).toMatch(/1200\sm/);
    expect(w.swap!.before.id).toBe('facile'); expect(w.swap!.after).toMatchObject({ targetDurationMin: 50, intensityZone: 'Z2', targetLoad: 40 });
    expect(originalVersion(w.swap!.after)).toMatchObject({ title: 'facile', description: 'Footing' });
    expect(weakPoint(month, [{ ...w.swap!.after }, plan[1], plan[2], ses('autre', addDays(TODAY, 3))], REF, race(30, 1200, 12), TODAY, true)!.swap).toBeNull(); // une par semaine
  });
  it('forme basse, affûtage ou seule séance longue : le plan ne bouge pas', () => {
    expect(weakPoint(month, plan, REF, race(30, 1200, 12), TODAY, false)!.swap).toBeNull();
    expect(weakPoint(month, plan.map((s) => ({ ...s, phase: 'affutage' as const })), REF, race(30, 1200, 12), TODAY, true)!.swap).toBeNull();
    expect(weakPoint(month, [plan[2]], REF, race(30, 1200, 12), TODAY, true)!.swap).toBeNull();
  });
  it('l’endurance passe avant : deux sorties longues qui s’essoufflent', () => {
    const fade = (id: string, n: number) => run(id, back(n), [[2, 0, 10, 130], [8, 0, 10, 145], [8, 0, 8.5, 150]]);
    const w = weakPoint([fade('l1', 4), fade('l2', 11), ...month], plan, REF, race(30, 1200, 12), TODAY, true)!;
    expect(w.kind).toBe('endurance'); expect(w.advice).toContain('148'); expect(w.swap).toBeNull();
  });
  it('monter d’abord et descendre ensuite n’est pas une perte d’endurance', () => {
    const upDown = [4, 11, 18].map((n) => run(`m${n}`, back(n), [[3, 0, 10, 140], [4, 12, 5, 155], [4, -12, 9, 135], [3, 0, 10, 140]]));
    expect(weakPoint(upDown, plan, REF, undefined, TODAY, true)).toBeNull();
  });
  it('altitude imprécise de quelques mètres : le plat ne devient pas une montée', () => {
    const shaky = month.map((a) => ({ ...a, points: a.points.map((p, i) => ({ ...p, ele: p.ele + 5 * Math.sin(i / 9) })) }));
    const climb = learnedRefs(profile(), shaky, REF, TODAY).refs.find((r) => r.id === 'climb')!;
    expect(climb.value).toBeGreaterThan(550); expect(climb.value).toBeLessThan(660);
  });
  it('descente plus lente que le plat', () => {
    const shy = [3, 9].map((n) => run(`d${n}`, back(n), [[3, 0, 10, 140], [1, 6, 7, 150], [3, -6, 8, 135]]));
    expect(weakPoint(shy, plan, REF, undefined, TODAY, true)!.kind).toBe('descente');
    expect(weakPoint(month, plan, REF, undefined, TODAY, true)).toBeNull();
  });
});

describe('bilan de la semaine', () => {
  it('le dimanche, la semaine qui finit ; le lundi, celle d’avant', () => {
    const a = footing('a', 2), s = [ses('fait', back(2), { status: 'completed', completedActivityId: 'a' }), ses('raté', back(4)), ses('suite', addDays(TODAY, 2))];
    const w = weekReview(s, [a], REF, TODAY)!;
    expect(w).toMatchObject({ start: '2026-12-14', planned: 2, done: 1, plannedMin: 100, nextCount: 1, nextMin: 50, easy: { of: 1 } });
    expect(weekReview(s, [a], REF, addDays(TODAY, 1))!.start).toBe('2026-12-14');
    expect(weekReview(s, [a], REF, back(1))).toBeNull();
  });
  it('prévu et fait, en temps d’intensité', () => {
    const pct = { Z1: 20, Z2: 40, Z3: 30, Z4: 10, Z5: 0 };
    expect(intensityLine('Z2', pct, 60)).toMatch(/60 % du temps .* trop rapide/);
    expect(intensityLine('Z4', pct, 60)).toBe('Prévue en zone 4 : 6 min à cette intensité ou au-dessus.');
  });
});

describe('ce que les repères changent', () => {
  it('allures et FC des séances, avec la FC de repos comme dans l’analyse', () => {
    expect(zoneCue('trail', 'Z2', { easyPaceSecKm: 360, vmaKmh: 16, climbMh: 600, maxHr: REF })).toBe('5:46 à 6:22 /km sur le plat · en montée, environ 600 m/h · FC 134 à 148');
    expect(zoneCue('running', 'Z5', { easyPaceSecKm: 360, vmaKmh: 15 })).toBe(zoneCue('running', 'Z5', { vmaKmh: 15 }));
  });
  it('durée de course du programme ; ils suivent le compte en ligne', () => {
    expect(raceMinutes({ sport: 'trail', goalDistanceKm: 20, goalElevationGainM: 1000, easyPaceSecKm: 420 })).toBe(210);
    const p = profile({ easyPaceSecKm: 361, climbMh: 610, refsAt: TODAY });
    expect(settingsPatch(settingsOf(p))).toMatchObject({ easyPaceSecKm: 361, climbMh: 610, refsAt: TODAY });
    expect(settingsPatch([{ id: 'refsAt', value: 'demain' }])).toEqual({});
  });
});
