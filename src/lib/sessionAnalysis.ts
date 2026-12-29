import { fullDate } from './journal';
import { knownGain } from './elevation';
import type { HrRef } from '../domain/loadEngine';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import { intensityLine } from '../domain/learn';
import { hrZoneSeconds } from '../domain/loadEngine';
import { formatNumber, formatPace } from './format';

/** Faits mesurés d'une séance : calculés ici, jamais par l'IA. Un champ absent signifie « donnée indisponible ». */
export interface SessionFacts {
  title: string;
  sport: string;
  date: string;
  distanceKm: number;
  durationMin: number;
  elevGainM?: number;
  avgPace?: string; // m:ss /km
  avgHr?: number;
  maxHr?: HrRef;
  load: number;
  zonesPct?: Record<'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5', number>;
  splits?: { count: number; firstKmPace: string; fastestPace: string; slowestPace: string; firstKmDeltaSec: number; secondHalfDeltaSec: number };
  hrDriftPct?: number; // FC moyenne de la 2e moitié par rapport à la 1re
  planned?: { title: string; zone: string; targetDurationMin: number; durationDeltaPct: number; status: string };
  previous?: { title: string; date: string; distanceKm: number; avgPace?: string; avgHr?: number; paceDeltaSec?: number; hrDelta?: number };
  missing: string[];
}

export interface SessionAnalysis {
  resume: string;
  pointsForts: string[];
  axes: string[];
  recommandations: string[];
  comparaison: string | null;
}

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const paceOf = (a: ActivityRecord) => a.avgPaceMinPerKm || (a.avgSpeedKmh > 0 ? 60 / a.avgSpeedKmh : 0);

export function buildSessionFacts(a: ActivityRecord, all: ActivityRecord[], sessions: PlannedSession[], maxHr?: HrRef): SessionFacts {
  const missing: string[] = [];
  const day = a.date.slice(0, 10);
  const pace = paceOf(a);
  const f: SessionFacts = {
    title: a.title, sport: a.sport, date: day, distanceKm: a.distanceKm, durationMin: Math.round(a.durationSec / 60),
    elevGainM: knownGain(a) ?? undefined, load: a.trainingLoad, missing
  };
  if (f.elevGainM === undefined) missing.push('dénivelé');
  if (!a.durationSec) missing.push('durée');
  if (pace > 0 && a.distanceKm > 0) f.avgPace = formatPace(pace); else missing.push('allure');
  if (a.avgHr) { f.avgHr = a.avgHr; if (a.maxHr) f.maxHr = a.maxHr; } else missing.push('fréquence cardiaque');

  const z = hrZoneSeconds(a, maxHr);
  const zTotal = z ? Object.values(z).reduce((s, v) => s + v, 0) : 0;
  if (z && zTotal > 0) f.zonesPct = Object.fromEntries((['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((k) => [k, Math.round((z[k] / zTotal) * 100)])) as SessionFacts['zonesPct'];
  else if (a.avgHr) missing.push('zones de fréquence cardiaque');

  const sp = a.splits ?? [];
  if (sp.length >= 3) {
    const paces = sp.map((s) => s.paceMinPerKm).filter((p) => p > 0);
    if (paces.length >= 3) {
      const mean = avg(paces), half = Math.floor(paces.length / 2);
      f.splits = {
        count: paces.length, firstKmPace: formatPace(paces[0]), fastestPace: formatPace(Math.min(...paces)), slowestPace: formatPace(Math.max(...paces)),
        firstKmDeltaSec: Math.round((paces[0] - mean) * 60), secondHalfDeltaSec: Math.round((avg(paces.slice(half)) - avg(paces.slice(0, half))) * 60)
      };
    }
  } else if (a.distanceKm >= 3) missing.push('temps de passage par km');

  const hrs = a.points.map((p) => p.hr).filter((h): h is number => !!h);
  if (hrs.length >= 20) {
    const h = Math.floor(hrs.length / 2);
    f.hrDriftPct = Math.round(((avg(hrs.slice(h)) - avg(hrs.slice(0, h))) / avg(hrs.slice(0, h))) * 1000) / 10;
  }

  const plan = sessions.find((s) => s.date === day && s.sport === a.sport && s.status !== 'rest');
  if (plan && plan.targetDurationMin > 0 && a.durationSec > 0) {
    f.planned = { title: plan.title, zone: plan.intensityZone, targetDurationMin: plan.targetDurationMin, status: plan.status, durationDeltaPct: Math.round(((a.durationSec / 60 - plan.targetDurationMin) / plan.targetDurationMin) * 100) };
  }

  const prev = all
    .filter((o) => o.id !== a.id && o.sport === a.sport && o.date.slice(0, 10) < day && a.distanceKm > 0 && o.distanceKm > 0 && Math.abs(o.distanceKm - a.distanceKm) / a.distanceKm <= 0.3)
    .sort((x, y) => y.date.localeCompare(x.date))[0];
  if (prev) {
    const pp = paceOf(prev);
    f.previous = { title: prev.title, date: prev.date.slice(0, 10), distanceKm: prev.distanceKm };
    if (pp > 0) { f.previous.avgPace = formatPace(pp); if (pace > 0) f.previous.paceDeltaSec = Math.round((pace - pp) * 60); }
    if (prev.avgHr) { f.previous.avgHr = prev.avgHr; if (a.avgHr) f.previous.hrDelta = a.avgHr - prev.avgHr; }
  }
  return f;
}

const sec = (n: number) => `${Math.abs(n)} s`;
/** Phrases affichées sans IA : ce qui est mesuré, rien d'autre. */
export function factLines(f: SessionFacts): string[] {
  const l: string[] = [];
  if (f.avgPace) l.push(`Allure moyenne ${f.avgPace} /km sur ${formatNumber(f.distanceKm)} km.`);
  if (f.splits) {
    const d = f.splits.firstKmDeltaSec;
    l.push(`Premier km à ${f.splits.firstKmPace}${d === 0 ? '' : ` (${sec(d)} ${d < 0 ? 'plus rapide' : 'plus lent'} que la moyenne)`} ; km le plus rapide ${f.splits.fastestPace}, le plus lent ${f.splits.slowestPace}.`);
    const h = f.splits.secondHalfDeltaSec;
    l.push(h === 0 ? 'Allure identique dans les deux moitiés.' : `Seconde moitié ${sec(h)}/km ${h < 0 ? 'plus rapide' : 'plus lente'} que la première.`);
  }
  if (f.avgHr) l.push(`FC moyenne ${f.avgHr} bpm${f.maxHr ? `, maximum ${f.maxHr} bpm` : ''}.`);
  if (f.hrDriftPct !== undefined) l.push(`FC de la seconde moitié ${f.hrDriftPct > 0 ? '+' : ''}${formatNumber(f.hrDriftPct)} % par rapport à la première.`);
  if (f.zonesPct) { const top = Object.entries(f.zonesPct).sort((a, b) => b[1] - a[1])[0]; l.push(`Zone dominante ${top[0]} (${top[1]} % du temps).`); }
  if (f.planned) l.push(`Prévu : « ${f.planned.title} » (${f.planned.zone}, ${f.planned.targetDurationMin} min) ; durée réelle ${f.planned.durationDeltaPct > 0 ? '+' : ''}${formatNumber(f.planned.durationDeltaPct)} %.`);
  if (f.planned && f.zonesPct) l.push(intensityLine(f.planned.zone, f.zonesPct, f.durationMin));
  if (f.previous) {
    const p = f.previous;
    const parts = [p.paceDeltaSec !== undefined ? `allure ${p.paceDeltaSec === 0 ? 'identique' : `${sec(p.paceDeltaSec)}/km ${p.paceDeltaSec < 0 ? 'plus rapide' : 'plus lente'}`}` : null, p.hrDelta !== undefined ? `FC ${p.hrDelta > 0 ? '+' : ''}${p.hrDelta} bpm` : null].filter(Boolean);
    l.push(`Comparaison avec « ${p.title} » (${fullDate(p.date)}, ${formatNumber(p.distanceKm)} km)${parts.length ? ` : ${parts.join(', ')}` : ''}.`);
  }
  return l;
}

const strs = (v: unknown, max: number) => Array.isArray(v) && v.length <= max && v.every((s) => typeof s === 'string' && s.length > 0 && s.length <= 500);
export function isSessionAnalysis(x: any): x is SessionAnalysis {
  return !!x && typeof x.resume === 'string' && x.resume.length > 0 && x.resume.length <= 600 && strs(x.pointsForts, 5) && strs(x.axes, 5) && strs(x.recommandations, 5) && (x.comparaison === null || typeof x.comparaison === 'string');
}
