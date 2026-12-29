import { shortDate } from '../lib/journal';
import { gainText, knownGain } from '../lib/elevation';
import { spaceHardSessions } from './coachAdvice';
import { hrAt, type HrRef } from './loadEngine';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { NO_STRENGTH_SPORTS, pickStrengthDay, strengthTemplate } from './strengthSessions';
import { slotMinutes } from './planSlots';
import { addDays, fromIso, toIso } from './planCalendar';
import { dayDiff, defaultSlots, hardDays, hardPerWeek, longShare, maxLongMin, planPace, raceMinutes, taperWeeks, weeksToRace } from './planShape';
import { HR_ZONES as ZONES, computeLoad, hrZoneSeconds, sumZones, type HrZone, type LoadSummary, type Readiness } from './loadEngine';
import {
  ActivityRecord,
  CoachRecommendation,
  CoachStyle,
  PlannedSession,
  TrainingProgram
} from '../types/altyo';
import { formatNumber } from '../lib/format';

/** Rythme de montée du volume : pas par semaine, plafond, et une semaine allégée toutes les N semaines. */
export const PROGRESSION = {
  prudente: { step: 0.02, cap: 0.12, deloadEvery: 3 },
  standard: { step: 0.03, cap: 0.18, deloadEvery: 4 },
  ambitieuse: { step: 0.04, cap: 0.24, deloadEvery: 4 }
} as const;

const SHORTEST_MIN = 25; // en dessous, une séance ne vaut pas le déplacement

/**
 * Programme construit à rebours depuis la date de la course : rien la veille, le jour même ni après.
 * Semaine type : une sortie longue en endurance, une ou deux séances intenses courtes, loin d'elle, et de l'endurance facile pour le reste.
 */
export function generateTrainingPlan(program: TrainingProgram): PlannedSession[] {
  const catalog = SPORTS_CATALOG[program.sport] || SPORTS_CATALOG.running;
  const today = toIso(), goal = program.goalDate.slice(0, 10);
  const days = dayDiff(today, goal);
  const totalWeeks = weeksToRace(today, goal) + 1;
  const pace = planPace(program); // min/km pour les sports avec distance
  const prog = PROGRESSION[program.progression ?? 'standard'];
  const raceMin = raceMinutes(program), climb = program.goalDistanceKm && program.goalElevationGainM !== undefined ? program.goalElevationGainM / program.goalDistanceKm : null; // m de D+ par km
  const taper = taperWeeks(raceMin, totalWeeks), lastFull = totalWeeks - 1 - taper;

  // Volume de la semaine en minutes : la distance visée, si elle est donnée, prime sur les heures
  const weeklyMin = program.weeklyDistanceKm && pace ? program.weeklyDistanceKm * pace : program.weeklyHours * 60;

  // Créneaux exacts de l'utilisateur (les plus longs d'abord), sinon jours par défaut
  interface Slot { day: number; startTime?: string; cap: number; weight: number }
  const own = program.availability ?? [], n = Math.max(1, Math.min(7, program.daysPerWeek, own.length || 7));
  const slots: Slot[] = own.length
    ? [...own].sort((a, b) => slotMinutes(b) - slotMinutes(a) || a.day - b.day).slice(0, n).sort((a, b) => a.day - b.day).map((s) => ({ day: s.day, startTime: s.start, cap: slotMinutes(s), weight: slotMinutes(s) }))
    : defaultSlots(n).map((s) => ({ day: s.day, cap: Infinity, weight: 1 }));

  type Template = (typeof catalog.sessionTypes)[number];
  const all = catalog.sessionTypes, indoor = catalog.category === 'renforcement';
  const easyAll = all.filter((t) => (t.zone === 'Z1' || t.zone === 'Z2') && !(t.role === 'longue' || t.role === 'ultra' || (t.role === 'denivele' && climb !== null && climb < 20)));
  const longT = indoor ? undefined : all.find((t) => t.role === 'longue') ?? [...easyAll].sort((a, b) => b.defaultMin - a.defaultMin)[0] ?? all[0];
  const easyT = indoor ? all : easyAll.length ? easyAll : [longT!];
  const intense = indoor ? [] : all.filter((t) => t.zone !== 'Z1' && t.zone !== 'Z2');
  const slower = intense.filter((t) => t.zone !== 'Z5');
  const hardT = raceMin !== null && raceMin >= 180 && slower.length ? slower : intense; // course longue : seuil et côtes plutôt que VMA
  const ultraT = raceMin !== null && raceMin >= 360 && n >= 4 ? all.find((t) => t.role === 'ultra') : undefined;

  const longSlot = longT ? slots.reduce((b, s) => (s.weight >= b.weight ? s : b)) : null;
  const beforeLong = longSlot && slots.find((s) => s.day === (longSlot.day === 1 ? 7 : longSlot.day - 1));
  const testWeek = Math.floor(totalWeeks / 2);

  const generated: PlannedSession[] = [];
  const weeks: string[][] = Array.from({ length: totalWeeks }, () => []);
  for (let i = 0; i < days - 1; i++) { const d = addDays(today, i); weeks[totalWeeks - 1 - weeksToRace(d, goal)].push(d); } // jusqu'à l'avant-veille de la course
  let peak = 0; // semaine pleine la plus chargée, plafonds compris : les semaines légères se règlent sur elle

  for (let w = 0; w < totalWeeks; w++) {
    const dates = weeks[w], last = w === totalWeeks - 1, isTaper = w > lastFull;
    const isDeload = !isTaper && w !== lastFull && (w + 1) % prog.deloadEvery === 0;
    const phase: PlannedSession['phase'] = isTaper ? 'affutage' : isDeload ? 'allegee' : 'developpement';
    const full = 1 + Math.min(Math.min(w, Math.max(0, lastFull)) * prog.step, prog.cap);
    const light = last ? 0.5 : isTaper ? 0.65 : isDeload ? 0.72 : 1;
    const weekly = light < 1 && peak ? Math.min(weeklyMin * full, peak) * light : weeklyMin * full * light;

    // Qui fait quoi cette semaine
    const role = new Map<number, Template>();
    if (longT && longSlot && !last) role.set(longSlot.day, longT);
    // Course de plus de 6 h : une semaine pleine sur deux, un second jour long la veille de la sortie longue ; une seule séance intense cette semaine-là
    const back = ultraT && beforeLong && !isTaper && !isDeload && lastFull - w <= 9 && (lastFull - w) % 2 === 1 ? beforeLong : null;
    const free = slots.map((s) => s.day).filter((d) => d !== back?.day);
    const hard = isTaper || isDeload || !longSlot ? [] : hardDays(free, longSlot.day, back ? 1 : hardPerWeek(n, w, totalWeeks - 1 - w >= 16));
    if (hardT.length) hard.forEach((d, i) => role.set(d, hardT[(w + i) % hardT.length]));
    if (back) role.set(back.day, ultraT!);

    // Combien de temps : intensité plafonnée par son modèle, sortie longue selon la course, l'endurance facile prend le reste
    const min = new Map<number, number>();
    const hardSlots = slots.filter((s) => hard.includes(s.day) && role.has(s.day)), easy = slots.filter((s) => !role.has(s.day));
    hardSlots.forEach((s) => min.set(s.day, Math.min(role.get(s.day)!.defaultMin * 1.1, weekly * (n === 2 ? 0.4 : 1 / n), s.cap)));
    let left = weekly - [...min.values()].reduce((t, v) => t + v, 0);
    if (longSlot && role.get(longSlot.day) === longT) {
      const cap = Math.min(longSlot.cap, maxLongMin(program.sport));
      const wanted = weekly * longShare(raceMin, n, lastFull > 0 ? Math.min(1, w / lastFull) : 1);
      const enough = Math.min(wanted, raceMin === null ? Infinity : Math.max(60, raceMin * 1.25)); // inutile de courir bien plus longtemps que la course
      const others = easy.length + (back ? 1 : 0);
      const long = Math.min(cap, others ? Math.max(Math.min(enough, left - SHORTEST_MIN * others), left / (others + 1)) : left); // jamais plus courte que les sorties faciles
      min.set(longSlot.day, long);
      left -= long;
      if (back) { const v = Math.min(back.cap, Math.max(Math.min(long * 0.5, left - SHORTEST_MIN * easy.length), left / (easy.length + 1))); min.set(back.day, v); left -= v; }
    }
    const weight = easy.reduce((t, s) => t + s.weight, 0), roof = last ? 60 : longSlot ? min.get(longSlot.day) ?? Infinity : Infinity;
    easy.forEach((s, i) => { role.set(s.day, easyT[(w * easy.length + i) % easyT.length]); min.set(s.day, Math.min(s.cap, roof, (Math.max(0, left) * s.weight) / weight)); });
    if (light === 1) peak = Math.max(peak, [...min.values()].reduce((t, v) => t + v, 0));

    const testDay = program.jalons && totalWeeks >= 6 && w === testWeek + ((testWeek + 1) % prog.deloadEvery === 0 ? 1 : 0) ? hard[0] ?? slots[0].day : null;
    let tested = false;
    for (const date of dates) {
      const slot = slots.find((s) => s.day === ((fromIso(date).getDay() + 6) % 7) + 1);
      if (!slot) continue;
      const t = hard.includes(slot.day) && dayDiff(date, goal) < 7 ? easyT[0] : role.get(slot.day)!, isLong = t === longT && slot === longSlot;
      const durationMin = Math.max(SHORTEST_MIN, Math.round(min.get(slot.day)! / 5) * 5);
      const jalon = program.jalons && isLong && w === lastFull && totalWeeks >= 4
        ? { title: 'Jalon : répétition générale', note: ' Répétition générale : même équipement, même ravitaillement et même allure que le jour J.' }
        : slot.day === testDay && !tested ? { title: 'Jalon : test de forme', note: ' Test de forme : 20 min à allure soutenue régulière ; note l’allure et la FC pour mesurer tes progrès.' } : null;
      if (jalon && slot.day === testDay) tested = true;
      // Sorties longues d'une course avec D+ : même pente moyenne que la course, atteinte petit à petit
      const long = isLong || t === ultraT, km = long && raceMin && climb ? (durationMin * program.goalDistanceKm!) / raceMin : pace ? durationMin / pace : null;
      const gain = long && km && climb && raceMin ? Math.round((km * climb * (0.6 + 0.4 * (lastFull > 0 ? Math.min(1, w / lastFull) : 1))) / 50) * 50 : 0;
      generated.push({
        id: crypto.randomUUID(), // UUID : clé primaire de altyo_sessions côté Supabase
        userId: program.userId,
        programId: program.id,
        date,
        sport: program.sport,
        title: jalon ? jalon.title : t.title,
        sessionType: t.type,
        phase,
        targetDurationMin: durationMin,
        startTime: slot.startTime,
        targetDistanceKm: km ? Math.round(km * 10) / 10 : undefined,
        intensityZone: t.zone,
        targetLoad: Math.round(durationMin * (t.zone === 'Z5' ? 1.25 : t.zone === 'Z4' ? 1.1 : 0.85)),
        description: t.description + (gain >= 100 ? ` Vise environ ${formatNumber(gain, 0)} m de D+.` : '') + (jalon?.note ?? ''),
        exercises: t.exercises,
        status: 'planned'
      });
    }

    // Renforcement : une séance par semaine, sur le jour libre le plus éloigné des séances dures ; aucune en semaine d'affûtage
    if (program.strength && !isTaper && !NO_STRENGTH_SPORTS.includes(program.sport)) {
      const week = generated.filter((s) => dates.includes(s.date));
      const day = pickStrengthDay(dates, week, new Set(week.map((s) => s.date)));
      if (day) {
        const t = strengthTemplate(program.sport, isDeload ? 'allegee' : 'developpement', program.goalElevationGainM);
        generated.push({
          id: crypto.randomUUID(), userId: program.userId, programId: program.id, date: day, sport: 'strength',
          title: t.title, sessionType: 'renforcement', phase, targetDurationMin: t.durationMin, intensityZone: 'Z2',
          targetLoad: Math.round(t.durationMin * 0.7), description: t.description, exercises: t.exercises, status: 'planned'
        });
      }
    }
  }

  // Filet : jamais deux séances difficiles sans récupération entre elles, même sur des créneaux qui se suivent
  return spaceHardSessions(generated).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
}

function formatByStyle(style: CoachStyle, coreMessage: string): string {
  switch (style) {
    case 'encourageant':
      return `Super engagement ! ${coreMessage} Continue sur cette dynamique régulière.`;
    case 'exigeant':
      return `Analyse rigoureuse : ${coreMessage} Respecte strictement les zones cibles pour maximiser le rendement.`;
    case 'analytique':
      return `Bilan métrique : ${coreMessage} L'ajustement préserve le ratio charge aiguë / chronique.`;
    case 'bienveillant':
      return `À l'écoute de tes sensations : ${coreMessage} La progression durable passe par l'équilibre effort-récupération.`;
    case 'direct':
      return `${coreMessage}`;
  }
}

// Zones de FC : définies dans loadEngine.ts (moteur de charge), ré-exportées pour les anciens imports
export { hrZoneOf, effectiveMaxHr, hrZoneSeconds } from './loadEngine';
export type { HrZone } from './loadEngine';

/** Effet exact d'une proposition acceptée sur une séance : utilisé à la fois pour l'appliquer et pour l'annoncer. */
export function applyProposalToSession(s: PlannedSession, a: CoachRecommendation['proposedAction']): PlannedSession {
  if (a.type === 'add_recovery') {
    return { ...s, title: `Récupération : ${s.title}`, intensityZone: 'Z1', targetDurationMin: Math.max(25, Math.round(s.targetDurationMin * 0.7)), targetLoad: Math.round(s.targetLoad * 0.6) };
  }
  if (a.type === 'reduce_volume' || a.type === 'increase_volume') {
    const delta = a.deltaDurationMin || 0;
    return { ...s, targetDurationMin: Math.max(20, s.targetDurationMin + delta), targetLoad: Math.max(15, s.targetLoad + Math.round(delta * 0.8)) };
  }
  return s;
}

export function describeConsequences(next: PlannedSession | undefined, a: CoachRecommendation['proposedAction']): string {
  if (a.type === 'keep_plan' || !next || !a.targetSessionId) return 'Aucune séance du plan n’est modifiée.';
  const after = applyProposalToSession(next, a);
  const zone = after.intensityZone !== next.intensityZone ? ` et passe de ${next.intensityZone} à ${after.intensityZone}` : '';
  return `« ${next.title} » (${shortDate(next.date)}) passe de ${next.targetDurationMin} à ${after.targetDurationMin} min${zone}, charge visée ${next.targetLoad} → ${after.targetLoad}. Les autres séances et les séances déjà réalisées ne changent pas.`;
}

export function analyzeCompletedActivity(
  activity: ActivityRecord,
  sessions: PlannedSession[],
  recentActivities: ActivityRecord[],
  style: CoachStyle,
  maxHr?: HrRef,
  readiness?: Readiness
): CoachRecommendation {
  const matchingSession = sessions.find((s) => s.completedActivityId === activity.id) ?? sessions.find(
    (s) => s.status === 'planned' && s.sport === activity.sport && Math.abs(Date.parse(s.date) - Date.parse(activity.date)) <= 2 * 86400000
  );

  const avgRecentLoad =
    recentActivities.slice(0, 5).reduce((acc, a) => acc + a.trainingLoad, 0) /
    Math.max(1, Math.min(5, recentActivities.length));

  const nextPlanned = sessions
    .filter((s) => s.status === 'planned' && s.date >= activity.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const isOverreaching = activity.trainingLoad > Math.max(95, avgRecentLoad * 1.35);
  const isUnderTarget = matchingSession && activity.durationSec > 0 && activity.durationSec / 60 < matchingSession.targetDurationMin * 0.7;

  let coreSummary = `Séance ${activity.title} (${formatNumber(activity.distanceKm)} km, ${knownGain(activity) !== null ? `${gainText(activity)} D+` : gainText(activity)}, ${activity.durationSec ? `charge ${activity.trainingLoad}` : 'durée inconnue : pas de charge'}) analysée.`;
  let rationale = matchingSession
    ? `Comparaison avec la séance prévue « ${matchingSession.title} » (${matchingSession.targetDurationMin} min) effectuée.`
    : `Séance libre intégrée au calcul de charge hebdomadaire.`;

  let proposedAction: CoachRecommendation['proposedAction'] = {
    type: 'keep_plan',
    label: 'Maintenir la suite du programme tel quel'
  };

  // Données de la montre : FC, zones, effet d'entraînement
  const zones = hrZoneSeconds(activity, maxHr);
  const zTotal = zones ? sumZones(zones) : 0;
  const hardShare = zones && zTotal ? (zones.Z4 + zones.Z5) / zTotal : 0;
  const isHard = hardShare >= 0.25 || (activity.trainingEffect ?? 0) >= 4;
  if (activity.avgHr) coreSummary += ` FC moyenne ${activity.avgHr} bpm${activity.maxHr ? ` (max ${activity.maxHr})` : ''}.`;
  if (zones && zTotal) coreSummary += ` Temps en Z4-Z5 : ${Math.round((zones.Z4 + zones.Z5) / 60)} min (${Math.round(hardShare * 100)} %).`;
  if (activity.trainingEffect) coreSummary += ` Effet d'entraînement de la montre : ${formatNumber(activity.trainingEffect, 1, 1)}.`;
  const nextIsIntense = nextPlanned && (nextPlanned.intensityZone === 'Z4' || nextPlanned.intensityZone === 'Z5');
  const nextIsSoon = nextPlanned && Date.parse(nextPlanned.date) - Date.parse(activity.date) <= 2 * 86400000;

  // Semaine : plus d'un tiers du temps en Z3 = sorties faciles trop rapides (« zone grise »)
  const weekStart = Date.parse(activity.date) - 7 * 86400000;
  const week = recentActivities.filter((a) => Date.parse(a.date) >= weekStart).map((a) => hrZoneSeconds(a, maxHr)).filter(Boolean) as Record<HrZone, number>[];
  const weekTotal = week.reduce((t, z) => t + sumZones(z), 0);
  const weekZ3Share = weekTotal ? week.reduce((t, z) => t + z.Z3, 0) / weekTotal : 0;

  // État de forme (charge, ressenti, FC de repos, HRV) : seuls les signaux dégradés motivent une décision et sont cités
  const tired = readiness && (readiness.state === 'prudence' || readiness.state === 'recuperation') ? readiness : null;
  const tiredWhy = tired ? tired.signals.filter((s) => s.verdict !== 'normal').map((s) => `${s.label} ${s.value}`).join(' ; ') : '';

  if (tired?.state === 'recuperation' && nextPlanned && nextPlanned.intensityZone !== 'Z1') {
    rationale += ` État de forme « récupération » (${tiredWhy}) : la prochaine séance devient une séance de récupération.`;
    proposedAction = {
      type: 'add_recovery',
      label: `Transformer « ${nextPlanned.title} » en récupération (Z1, -30 % durée)`,
      targetSessionId: nextPlanned.id
    };
  } else if (isHard && nextIsIntense && nextIsSoon && !isOverreaching) {
    rationale += ` Séance intense d'après ta montre, suivie d'une séance intense prévue dans moins de 48 h : récupération conseillée avant de remettre de l'intensité.`;
    proposedAction = {
      type: 'add_recovery',
      label: `Transformer « ${nextPlanned!.title} » en récupération (Z1, -30 % durée)`,
      targetSessionId: nextPlanned!.id
    };
  } else if (isOverreaching && nextPlanned) {
    coreSummary += ` Charge élevée détectée par rapport à ta moyenne récente (${Math.round(avgRecentLoad)}).`;
    rationale += ` Risque de fatigue accumulée : allègement conseillé sur la prochaine séance.`;
    proposedAction = {
      type: 'reduce_volume',
      label: `Alléger « ${nextPlanned.title} » (-20 % de durée)`,
      targetSessionId: nextPlanned.id,
      deltaDurationMin: -Math.round(nextPlanned.targetDurationMin * 0.2)
    };
  } else if (tired && nextIsIntense && nextIsSoon) {
    rationale += ` État de forme « prudence » (${tiredWhy}) avant une séance intense : allègement conseillé.`;
    proposedAction = {
      type: 'reduce_volume',
      label: `Alléger « ${nextPlanned!.title} » (-20 % de durée)`,
      targetSessionId: nextPlanned!.id,
      deltaDurationMin: -Math.round(nextPlanned!.targetDurationMin * 0.2)
    };
  } else if (isUnderTarget && nextPlanned && !tired) { // fatigué : on ne rattrape pas le volume manquant
    coreSummary += ` Volume réalisé inférieur de plus de 30% au prévu.`;
    rationale += ` Rééquilibrage progressif proposé sans surcharge brutale.`;
    proposedAction = {
      type: 'increase_volume',
      label: `Allonger légèrement « ${nextPlanned.title} » (+10 min endurance)`,
      targetSessionId: nextPlanned.id,
      deltaDurationMin: 10
    };
  } else {
    coreSummary += ` Exécution cohérente avec ton niveau de forme actuel.`;
    if (tired) rationale += ` À surveiller : ${tiredWhy}.`;
  }
  if (weekZ3Share > 0.35 && maxHr) {
    rationale += ` Sur 7 jours, ${Math.round(weekZ3Share * 100)} % du temps en Z3 : fais tes sorties faciles vraiment faciles (sous ${hrAt(maxHr, 0.7)} bpm) pour mieux récupérer et progresser.`;
  }

  return {
    id: `rec_${Date.now()}`,
    userId: activity.userId,
    createdAt: new Date().toISOString(),
    style,
    activityId: activity.id,
    summary: formatByStyle(style, coreSummary),
    rationale,
    situation: `Dernière séance : « ${activity.title} », charge ${activity.trainingLoad}. ${
      nextPlanned ? `Prochaine séance prévue : « ${nextPlanned.title} » le ${shortDate(nextPlanned.date)} (${nextPlanned.targetDurationMin} min, ${nextPlanned.intensityZone}).` : 'Aucune séance planifiée à venir.'
    }`,
    consequences: describeConsequences(nextPlanned, proposedAction),
    proposedAction,
    status: 'pending'
  };
}

export interface TrainingMetricsSummary extends LoadSummary {
  weeklyDistanceKm: number;
  weeklyHours: number;
  weeklyElevGainM: number;
  zoneDistribution: Record<HrZone, number> | null; // % du temps sur 7 jours, null sans données de FC
}

export function computeTrainingMetrics(activities: ActivityRecord[], maxHr?: HrRef, now = Date.now()): TrainingMetricsSummary {
  const sevenDaysAgo = now - 7 * 86400000;
  const recent7d = activities.filter((a) => {
    const t = Date.parse(a.date);
    return Number.isNaN(t) || t >= sevenDaysAgo;
  });

  const weeklyDistanceKm = Math.round(recent7d.reduce((s, a) => s + (a.distanceKm || 0), 0) * 10) / 10;
  const weeklyHours = Math.round((recent7d.reduce((s, a) => s + (a.durationSec || 0), 0) / 3600) * 10) / 10;
  const weeklyElevGainM = Math.round(recent7d.reduce((s, a) => s + (a.elevationGainM || 0), 0));

  // Répartition réelle des intensités (V4.6 affichait des valeurs fixes)
  const weekZones = recent7d.map((a) => hrZoneSeconds(a, maxHr)).filter(Boolean) as Record<HrZone, number>[];
  const zTotal = weekZones.reduce((t, z) => t + sumZones(z), 0);
  const zoneDistribution = zTotal
    ? (Object.fromEntries(ZONES.map((k) => [k, Math.round((weekZones.reduce((t, z) => t + z[k], 0) / zTotal) * 100)])) as Record<HrZone, number>)
    : null;

  return { weeklyDistanceKm, weeklyHours, weeklyElevGainM, zoneDistribution, ...computeLoad(activities, maxHr, now) };
}

export function generateAdaptiveRecommendation(
  _userId: string,
  style: CoachStyle,
  activity: ActivityRecord,
  recentActivities: ActivityRecord[],
  sessions: PlannedSession[],
  maxHr?: HrRef,
  readiness?: Readiness
): CoachRecommendation {
  return analyzeCompletedActivity(activity, sessions, recentActivities, style, maxHr, readiness);
}

export function generateMultiWeekProgram(params: {
  userId: string;
  title: string;
  sport: TrainingProgram['sport'];
  level?: string;
  experienceYears?: number;
  goalDescription?: string;
  goalDistanceKm?: number;
  goalElevationGainM?: number;
  easyPaceSecKm?: number;
  progression?: TrainingProgram['progression'];
  strength?: boolean;
  jalons?: boolean;
  goalDate: string;
  daysPerWeek: number;
  weeklyHours: number;
  weeklyDistanceKm?: number;
  availability?: TrainingProgram['availability'];
  preferences?: string;
  equipment?: string;
  constraints: string;
  limitations?: string;
}): { program: TrainingProgram; sessions: PlannedSession[] } {
  const id = `prog_${Date.now()}`;
  const goalLabel = [params.goalDistanceKm ? `${formatNumber(params.goalDistanceKm)} km` : '', params.goalElevationGainM ? `${formatNumber(params.goalElevationGainM, 0)} m D+` : ''].filter(Boolean).join(', ') || params.goalDescription || params.title;
  const program: TrainingProgram = {
    id,
    userId: params.userId,
    title: params.title,
    sport: params.sport,
    level: params.level,
    experienceYears: params.experienceYears,
    goalDescription: params.goalDescription ?? goalLabel,
    goalDistanceKm: params.goalDistanceKm,
    goalElevationGainM: params.goalElevationGainM,
    easyPaceSecKm: params.easyPaceSecKm,
    progression: params.progression,
    strength: params.strength,
    jalons: params.jalons,
    goalDate: params.goalDate,
    daysPerWeek: params.daysPerWeek,
    weeklyHours: params.weeklyHours,
    weeklyDistanceKm: params.weeklyDistanceKm,
    availability: params.availability,
    preferences: params.preferences,
    equipment: params.equipment,
    constraints: params.constraints,
    limitations: params.limitations ?? '',
    milestones: [
      { date: params.goalDate, label: `Objectif : ${goalLabel}` },
      { date: toIso(new Date(Date.now() + 14 * 86400000)), label: 'Point d’étape charge & endurance' }
    ],
    createdAt: new Date().toISOString()
  };

  const sessions = generateTrainingPlan(program);
  return { program, sessions };
}

export function generateSessionLibrary(userId: string): PlannedSession[] {
  const today = toIso();
  const items: PlannedSession[] = [];
  (Object.keys(SPORTS_CATALOG) as Array<keyof typeof SPORTS_CATALOG>).forEach((sportKey, sIdx) => {
    const sportDef = SPORTS_CATALOG[sportKey];
    sportDef.sessionTypes.forEach((tpl, tIdx) => {
      items.push({
        id: `tpl_${sportKey}_${sIdx}_${tIdx}`,
        userId,
        date: today,
        sport: sportKey,
        title: tpl.title,
        sessionType: tpl.type,
        phase: 'developpement',
        targetDurationMin: tpl.defaultMin,
        intensityZone: tpl.zone,
        targetLoad: Math.round(tpl.defaultMin * 0.9),
        description: tpl.description,
        exercises: tpl.exercises,
        status: 'planned'
      });
    });
  });
  return items;
}
