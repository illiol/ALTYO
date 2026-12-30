// Parcours pour la séance du jour, choisi parmi les parcours et les sorties de l'utilisateur : durée, dénivelé et, pour des côtes, une montée
// à la bonne pente. Règles fixes ; rien n'est tracé ni cherché en ligne. Seulement course, trail, randonnée et vélo : à ski, l'itinéraire se
// décide avec le bulletin avalanche. Testé par src/tests/routePick.test.ts.
import { analyseRoute } from '../domain/targetRace';
import { parseReps } from '../domain/sessionSteps';
import type { ActivityRecord, PlannedSession, SportId } from '../types/altyo';
import { knownGain } from './elevation';
import { haversineKm } from './gpxParser';
import { guideFromActivity, type GuideRoute } from './guide';
import { activityTitle } from './journal';
import { estimateDurationSec, typicalPlanSpeed } from './routePlanner';

export const PICK = { DUR_TOL: 0.25, NEAR_KM: 30, SLOPE: [6, 18] as const, MAX: 5, DAYS: 730 };
const FAMILY: Partial<Record<SportId, SportId[]>> = { running: ['running', 'trail'], trail: ['trail', 'running'], hiking: ['hiking'], road_cycling: ['road_cycling'], gravel: ['gravel'], mtb: ['mtb'] };

export interface Hill { startKm: number; gainM: number; km: number; slopePct: number }
export interface PickedRoute {
  id: string; from: 'parcours' | 'sortie'; name: string; km: number; gainM: number | null; min: number;
  times: number;        // sorties déjà faites sur ce tracé
  loop: boolean;        // l'arrivée est au départ, à 300 m près
  awayKm: number | null; // distance entre le point de référence et le départ
  hill?: Hill;          // montée retenue pour des côtes
  line: [number, number][];
  guide: () => GuideRoute;
}

/** Montées régulières d'un profil : une perte de plus de 10 m les coupe, et seules les pentes de 6 à 18 % servent à des répétitions. */
export function hillsOf(profile: { km: number; ele: number }[]): Hill[] {
  const out: Hill[] = [];
  let low = 0, high = 0;
  const close = () => {
    const a = profile[low], b = profile[high], gainM = b.ele - a.ele, km = b.km - a.km, slopePct = km > 0 ? gainM / km / 10 : 0;
    if (gainM > 0 && slopePct >= PICK.SLOPE[0] && slopePct <= PICK.SLOPE[1]) out.push({ startKm: a.km, gainM: Math.round(gainM), km, slopePct });
  };
  for (let i = 1; i < profile.length; i++) {
    if (profile[i].ele > profile[high].ele) high = i;
    else if (high === low && profile[i].ele <= profile[low].ele) { low = i; high = i; }
    else if (profile[high].ele - profile[i].ele > 10) { close(); low = i; high = i; }
  }
  if (profile.length) close();
  return out;
}

const wantsHill = (s: PlannedSession) => /c[oô]te|mont[ée]e|bosse/i.test(`${s.title} ${s.sessionType}`);
/** D+ écrit dans la séance par le programme : « Vise environ 600 m de D+ ». */
export const wantedGain = (s: Pick<PlannedSession, 'description'>) => { const m = s.description.match(/(\d[\d\s]*)\s*m de D\+/); return m ? Number(m[1].replace(/\s/g, '')) : null; };

const ends = (l: [number, number][]) => haversineKm(l[0][1], l[0][0], l[l.length - 1][1], l[l.length - 1][0]);

/** Les parcours qui collent à la séance, le meilleur d'abord. Vide : aucun ne convient, et l'écran le dit. */
export function pickRoutes(s: PlannedSession, guides: GuideRoute[], activities: ActivityRecord[], near: { lat: number; lon: number } | null, today: string): PickedRoute[] {
  const sports = FAMILY[s.sport];
  if (!sports) return [];
  const foot = ['running', 'trail', 'hiking'].includes(s.sport), kind = { id: s.sport, label: '', effort: foot };
  const speed = typicalPlanSpeed(activities, kind) ?? (s.sport === 'running' || s.sport === 'trail' ? typicalPlanSpeed(activities, { ...kind, id: sports[1] }) : undefined);
  const gain = wantedGain(s), hill = wantsHill(s), rep = parseReps(s.description)?.effort ?? 5, needM = Math.max(20, rep * 10); // 10 m/min : une montée tranquille tient l'effort demandé
  const away = (lon: number, lat: number) => (near ? haversineKm(near.lat, near.lon, lat, lon) : null);

  interface Cand extends PickedRoute { score: number; profile: () => { km: number; ele: number }[] | null }
  const score = (min: number, gainM: number | null, loop: boolean, otherSport: boolean) =>
    Math.abs(min / s.targetDurationMin - 1) + (gain ? (gainM === null ? 0.5 : 0.5 * Math.min(1, Math.abs(gainM / gain - 1))) : 0) + (loop ? 0 : 0.15) + (otherSport ? 0.1 : 0);
  const cands: Cand[] = [];
  const fits = (min: number, a: number | null) => Math.abs(min / s.targetDurationMin - 1) <= PICK.DUR_TOL && (a === null || a <= PICK.NEAR_KM);

  // À vélo, un parcours importé ne dit pas s'il est roulant : on s'en tient aux sorties déjà faites dans ce sport
  if (foot) for (const g of guides) {
    if (g.line.length < 2) continue;
    const sec = estimateDurationSec({ distanceKm: g.distanceKm, gainM: g.gainM, lossM: g.lossM ?? null }, kind, speed), a = away(g.line[0][0], g.line[0][1]);
    if (!sec || !fits(sec / 60, a)) continue;
    const loop = ends(g.line) <= 0.3;
    cands.push({ id: g.id, from: 'parcours', name: g.name, km: g.distanceKm, gainM: g.gainM, min: Math.round(sec / 60), times: 0, loop, awayKm: a, line: g.line, guide: () => g, profile: () => g.profile ?? null, score: score(sec / 60, g.gainM, loop, false) });
  }
  const recent = activities.filter((a) => sports.includes(a.sport) && a.source !== 'demo' && a.points.length >= 20 && a.distanceKm > 0 && a.date.slice(0, 10) <= today && (Date.parse(today) - Date.parse(a.date.slice(0, 10))) / 864e5 <= PICK.DAYS)
    .sort((a, b) => b.date.localeCompare(a.date));
  for (const a of recent) {
    const g0 = knownGain(a), p = a.points[0], q = a.points[a.points.length - 1];
    // Même sport : la durée vraiment mesurée ; sinon l'estimation
    const sec = a.sport === s.sport && a.durationSec > 0 ? a.durationSec : estimateDurationSec({ distanceKm: a.distanceKm, gainM: g0, lossM: null }, kind, speed), d = away(p.lon, p.lat);
    if (!sec || !fits(sec / 60, d)) continue;
    const same = cands.find((c) => haversineKm(c.line[0][1], c.line[0][0], p.lat, p.lon) <= 0.3 && Math.abs(c.km / a.distanceKm - 1) <= 0.05 && (c.gainM === null || g0 === null || Math.abs(c.gainM - g0) <= Math.max(30, c.gainM * 0.15)) && passesNear(c.line, a));
    if (same) { same.times++; continue; }
    const loop = haversineKm(p.lat, p.lon, q.lat, q.lon) <= 0.3, step = Math.max(1, Math.ceil(a.points.length / 300));
    let route: GuideRoute | null = null;
    const guide = () => (route ??= guideFromActivity({ ...a, title: activityTitle(a), elevationGainM: g0 }));
    cands.push({
      id: a.id, from: 'sortie', name: activityTitle(a), km: a.distanceKm, gainM: g0, min: Math.round(sec / 60), times: 1, loop, awayKm: d, score: score(sec / 60, g0, loop, a.sport !== s.sport), guide,
      line: a.points.filter((_, i) => i % step === 0 || i === a.points.length - 1).map((x) => [x.lon, x.lat]),
      profile: () => analyseRoute({ name: '', points: a.points.map((x) => ({ lat: x.lat, lon: x.lon, ele: x.ele })), waypoints: [] }).profile
    });
  }
  cands.sort((a, b) => a.score - b.score);
  const out: PickedRoute[] = [];
  for (const { score: _s, profile, ...c } of cands) {
    if (out.length >= PICK.MAX) break;
    if (!hill) { out.push(c); continue; }
    const best = hillsOf(profile() ?? []).filter((h) => h.gainM >= needM).sort((a, b) => b.gainM - a.gainM)[0];
    if (best) out.push({ ...c, hill: best });
  }
  return out;
}

/** Même tracé : le milieu et les quarts de l'un passent à moins de 150 m de l'autre. */
function passesNear(line: [number, number][], a: ActivityRecord): boolean {
  const step = Math.max(1, Math.floor(a.points.length / 400));
  return [0.25, 0.5, 0.75].every((f) => { const [lon, lat] = line[Math.floor((line.length - 1) * f)]; return a.points.some((p, i) => i % step === 0 && haversineKm(p.lat, p.lon, lat, lon) <= 0.15); });
}
