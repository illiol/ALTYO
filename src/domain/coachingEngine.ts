import { spaceHardSessions } from './coachAdvice';
import { hrAt, type HrRef } from './loadEngine';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { paceMinPerKm } from '../lib/performance';
import { NO_STRENGTH_SPORTS, pickStrengthDay, strengthTemplate } from './strengthSessions';
import { slotMinutes } from './planSlots';
import { toIso } from './planCalendar';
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

export function generateTrainingPlan(program: TrainingProgram, existingSessions: PlannedSession[]): PlannedSession[] {
  const catalog = SPORTS_CATALOG[program.sport] || SPORTS_CATALOG.running;
  const start = new Date();
  const targetDate = new Date(program.goalDate);
  const totalDays = Math.max(14, Math.min(112, Math.round((targetDate.getTime() - start.getTime()) / 86400000)));
  const totalWeeks = Math.max(2, Math.ceil(totalDays / 7));
  const pace = paceMinPerKm(program.sport); // min/km pour les sports avec distance
  const prog = PROGRESSION[program.progression ?? 'standard'];

  // Volume de la semaine en minutes : la distance visée, si elle est donnée, prime sur les heures
  const weeklyMin = program.weeklyDistanceKm && pace ? program.weeklyDistanceKm * pace : program.weeklyHours * 60;

  // Jours et poids de chaque séance : créneaux exacts de l'utilisateur, sinon motif par défaut (comme avant)
  interface Slot { day: number | null; offset: number; startTime?: string; capMin: number; weight: number }
  let slots: Slot[];
  if (program.availability?.length) {
    const n = Math.max(1, Math.min(7, program.daysPerWeek, program.availability.length));
    const chosen = [...program.availability].sort((a, b) => slotMinutes(b) - slotMinutes(a) || a.day - b.day).slice(0, n).sort((a, b) => a.day - b.day);
    slots = chosen.map((s) => ({ day: s.day, offset: 0, startTime: s.start, capMin: slotMinutes(s), weight: slotMinutes(s) }));
  } else {
    const offsets = [1, 3, 5, 6, 2, 4, 0].slice(0, Math.max(1, Math.min(7, program.daysPerWeek)));
    slots = offsets.map((o) => ({ day: null, offset: o, capMin: Infinity, weight: 1 }));
  }
  const weightSum = slots.reduce((t, s) => t + s.weight, 0);
  // La séance la plus longue de la semaine reçoit la sortie longue du catalogue, quand il y en a une
  const longIdx = catalog.sessionTypes.findIndex((s) => /longue|rando/i.test(s.type + ' ' + s.title));
  const longest = slots.reduce((b, s, i) => (s.weight > slots[b].weight ? i : b), 0);
  const others = longIdx >= 0 && catalog.sessionTypes.length > 1 ? catalog.sessionTypes.filter((_, i) => i !== longIdx) : catalog.sessionTypes;

  const generated: PlannedSession[] = [];
  for (let w = 0; w < totalWeeks; w++) {
    const isTaper = w >= totalWeeks - 1;
    const isDeload = !isTaper && (w + 1) % prog.deloadEvery === 0;
    const phase: PlannedSession['phase'] = isTaper ? 'affutage' : isDeload ? 'allegee' : 'developpement';
    const volumeFactor = isTaper ? 0.55 : isDeload ? 0.72 : 1 + Math.min(w * prog.step, prog.cap);
    let other = 0;

    slots.forEach((slot, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + (slot.day === null ? slot.offset : ((slot.day - 1 - ((start.getDay() + 6) % 7) + 7) % 7)));
      const dateIso = toIso(d);

      // Conflit de charge : si une séance existe déjà ce jour-là sur un autre objectif, alléger
      const conflict = existingSessions.some((s) => s.date === dateIso && s.status === 'planned');
      const template = longIdx >= 0 && idx === longest && slots.length > 1 ? catalog.sessionTypes[longIdx] : others[other++ % others.length];
      const baseMinutes = (weeklyMin * volumeFactor * slot.weight) / weightSum;
      const durationMin = Math.max(25, Math.round(Math.min(conflict ? baseMinutes * 0.7 : baseMinutes, slot.capMin) / 5) * 5);

      const jalon = program.jalons && !isTaper && !isDeload
        ? (w === totalWeeks - 2 && totalWeeks >= 4 && idx === longest ? { title: 'Jalon : répétition générale', note: ' Répétition générale : même équipement, même ravitaillement et même allure que le jour J.' }
          : w === Math.floor(totalWeeks / 2) && totalWeeks >= 6 && idx === 0 ? { title: 'Jalon : test de forme', note: ' Test de forme : 20 min à allure soutenue régulière ; note l’allure et la FC pour mesurer tes progrès.' } : null)
        : null;
      generated.push({
        id: crypto.randomUUID(), // UUID : clé primaire de altyo_sessions côté Supabase
        userId: program.userId,
        programId: program.id,
        date: dateIso,
        sport: program.sport,
        title: jalon ? jalon.title : conflict ? `${template.title} (adapté multi-objectifs)` : template.title,
        sessionType: template.type,
        phase,
        targetDurationMin: durationMin,
        startTime: slot.startTime,
        targetDistanceKm: pace ? Math.round((durationMin / pace) * 10) / 10 : undefined,
        intensityZone: isTaper || isDeload ? 'Z2' : template.zone,
        targetLoad: Math.round(durationMin * (template.zone === 'Z5' ? 1.25 : template.zone === 'Z4' ? 1.1 : 0.85)),
        description: template.description + (jalon?.note ?? ''),
        exercises: template.exercises,
        status: 'planned'
      });
    });

    // Renforcement : une séance par semaine, sur le jour libre le plus éloigné des séances dures ; aucune en semaine d'affûtage
    if (program.strength && !isTaper && !NO_STRENGTH_SPORTS.includes(program.sport)) {
      const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + w * 7 + k); return toIso(d); });
      const week = generated.filter((s) => days.includes(s.date));
      const busy = new Set([...week.map((s) => s.date), ...existingSessions.filter((s) => s.status === 'planned').map((s) => s.date)]);
      const day = pickStrengthDay(days, week, busy);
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

  // Jamais deux séances difficiles sans récupération entre elles (lot 3)
  return spaceHardSessions(generated).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
}

export function rescheduleSessionWithLoadCheck(
  sessions: PlannedSession[],
  sessionId: string,
  newDate: string
): PlannedSession[] {
  const moved = sessions.find((s) => s.id === sessionId);
  if (!moved) return sessions;

  const sameDayLoad = sessions
    .filter((s) => s.id !== sessionId && s.date === newDate && s.status === 'planned')
    .reduce((sum, s) => sum + s.targetLoad, 0);

  return sessions.map((s) => {
    if (s.id === sessionId) {
      const overloaded = sameDayLoad + s.targetLoad > 130;
      const nextDuration = overloaded ? Math.max(25, Math.round(s.targetDurationMin * 0.8)) : s.targetDurationMin;
      const nextZone = overloaded && (s.intensityZone === 'Z4' || s.intensityZone === 'Z5') ? 'Z2' : s.intensityZone;
      const nextLoad = overloaded
        ? Math.round(nextDuration * (nextZone === 'Z5' ? 1.25 : nextZone === 'Z4' ? 1.1 : 0.85))
        : s.targetLoad;
      return {
        ...s,
        date: newDate,
        targetDurationMin: nextDuration,
        intensityZone: nextZone,
        targetLoad: nextLoad,
        description: overloaded
          ? `${s.description} [Charge ajustée automatiquement suite au déplacement sur une journée déjà chargée]`
          : s.description
      };
    }
    return s;
  });
}

export function applyUnavailabilityWindow(
  sessions: PlannedSession[],
  startDate: string,
  endDate: string
): PlannedSession[] {
  const endObj = new Date(endDate);
  let shiftCounter = 1;
  return sessions.map((s) => {
    if (s.status === 'planned' && s.date >= startDate && s.date <= endDate) {
      const nextDate = new Date(endObj);
      nextDate.setDate(endObj.getDate() + shiftCounter);
      shiftCounter += 2;
      return {
        ...s,
        date: nextDate.toISOString().slice(0, 10),
        phase: 'allegee',
        targetDurationMin: Math.max(25, Math.round(s.targetDurationMin * 0.85)),
        description: `${s.description} [Replanifié après période d'indisponibilité]`
      };
    }
    return s;
  });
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
  return `« ${next.title} » (${next.date}) passe de ${next.targetDurationMin} à ${after.targetDurationMin} min${zone}, charge visée ${next.targetLoad} → ${after.targetLoad}. Les autres séances et les séances déjà réalisées ne changent pas.`;
}

export function analyzeCompletedActivity(
  activity: ActivityRecord,
  sessions: PlannedSession[],
  recentActivities: ActivityRecord[],
  style: CoachStyle,
  maxHr?: HrRef,
  readiness?: Readiness
): CoachRecommendation {
  const matchingSession = sessions.find(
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

  let coreSummary = `Séance ${activity.title} (${formatNumber(activity.distanceKm)} km, +${formatNumber(activity.elevationGainM, 0)} m D+, ${activity.durationSec ? `charge ${activity.trainingLoad}` : 'durée inconnue : pas de charge'}) analysée.`;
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
  if (activity.trainingEffect) coreSummary += ` Effet d'entraînement de la montre : ${activity.trainingEffect.toFixed(1)}.`;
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
      nextPlanned ? `Prochaine séance prévue : « ${nextPlanned.title} » le ${nextPlanned.date} (${nextPlanned.targetDurationMin} min, ${nextPlanned.intensityZone}).` : 'Aucune séance planifiée à venir.'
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
      { date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10), label: 'Point d’étape charge & endurance' }
    ],
    createdAt: new Date().toISOString()
  };

  const sessions = generateTrainingPlan(program, []);
  return { program, sessions };
}

export function generateSessionLibrary(userId: string): PlannedSession[] {
  const today = new Date().toISOString().slice(0, 10);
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
