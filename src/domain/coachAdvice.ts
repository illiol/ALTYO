// Lot 3 – Coach explicable : le conseil du jour, décidé par des règles à partir de chiffres calculés (jamais par l'IA).
// Chaque conseil a toujours la même forme : le conseil (une phrase d'action), pourquoi (avec les chiffres), une alternative,
// les conditions pour une sortie en montagne, et éventuellement une séance à ajouter au plan.
// Seuils (documentés dans docs/DECISIONS.md) : ACWR 1,3 prudence / 1,5 surcharge (Gabbett) ; dénivelé hebdomadaire +30 %
// par rapport à la moyenne des 3 semaines précédentes ; reprise après 14 jours sans séance ; douleur signalée depuis moins
// de 3 jours ; montre non synchronisée = séance validée après la dernière sortie importée, sortie vieille de plus de 2 jours.
// Testé par src/tests/coachAdvice.test.ts (semaine normale, surcharge, reprise, sans FC, montre non synchronisée…).
import { shortDate } from '../lib/journal';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import type { LoadSummary, Readiness } from './loadEngine';
import { formatNumber } from '../lib/format';

export type AdviceKind = 'sync' | 'douleur' | 'surcharge' | 'reprise' | 'denivele' | 'prudence' | 'peu' | 'seance' | 'frais' | 'libre';
export interface AdviceSession { title: string; zone: PlannedSession['intensityZone']; durationMin: number; sessionType: string }
export interface Advice {
  kind: AdviceKind;
  conseil: string;
  pourquoi: string[];
  alternative: string;
  conditions?: string;
  session?: AdviceSession; // proposée par « Ajouter au plan »
}

export interface AdviceFacts {
  historyDays: number;
  loadBasis: LoadSummary['loadBasis'];
  acwr: number | null;
  tsb: number | null;
  readiness: Readiness['state'];
  readinessWhy: string[];       // signaux dégradés, déjà rédigés (« FC de repos +7 bpm »…)
  lastActivityDate: string | null;
  validatedAfterLastActivity: number; // séances validées depuis la dernière sortie importée
  gainWeek: number;             // D+ des 7 derniers jours (m)
  gainPrev3Avg: number;         // D+ hebdomadaire moyen des 3 semaines d'avant (m)
  breakDays: number;            // plus longue coupure récente (terminée il y a moins de 14 jours)
  pain: { title: string; date: string } | null;
  today?: PlannedSession;
  mountain: boolean;            // la séance du jour se passe en montagne
}

const DAY = 86400000;
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const fr = (n: number, d = 0) => formatNumber(n, d, d);
const pct = (r: number) => r > 3 ? `×${fr(r)}` : `${r >= 1 ? '+' : '−'}${fr(Math.abs(Math.round((r - 1) * 100)))} %`;
const MOUNTAIN_SPORTS = new Set<string>(['trail', 'ski_touring', 'hiking']);

/** Faits du jour, calculés à partir des données de l'appli. Ne lit rien d'autre que ses arguments. */
export function adviceFacts(i: {
  today: string; activities: ActivityRecord[]; sessions: PlannedSession[]; load: LoadSummary; readiness: Readiness | null;
}): AdviceFacts {
  const acts = [...i.activities].filter((a) => a.date.slice(0, 10) <= i.today).sort((a, b) => b.date.localeCompare(a.date));
  const last = acts[0]?.date.slice(0, 10) ?? null;
  const within = (from: number, to: number) => acts.filter((a) => { const d = days(a.date.slice(0, 10), i.today); return d >= from && d < to; });
  const gain = (l: ActivityRecord[]) => l.reduce((t, a) => t + (a.elevationGainM || 0), 0);
  // Coupure : plus grand écart entre deux sorties consécutives, quand la reprise date de moins de 14 jours
  let breakDays = 0;
  for (let k = 0; k + 1 < acts.length; k++) {
    const restart = acts[k].date.slice(0, 10), before = acts[k + 1].date.slice(0, 10);
    if (days(restart, i.today) >= 14) break;
    breakDays = Math.max(breakDays, days(before, restart) - 1);
  }
  const pained = i.sessions.filter((s) => s.pain && s.status === 'completed' && days(s.date, i.today) >= 0 && days(s.date, i.today) < 3)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const today = i.sessions.find((s) => s.date === i.today && s.status === 'planned');
  return {
    historyDays: i.load.historyDays,
    loadBasis: i.load.loadBasis,
    acwr: i.load.acwr,
    tsb: i.load.tsb,
    readiness: i.readiness?.state ?? 'indisponible',
    readinessWhy: (i.readiness?.signals ?? []).filter((s) => s.verdict !== 'normal').map((s) => `${s.label} : ${s.value}`),
    lastActivityDate: last,
    validatedAfterLastActivity: i.sessions.filter((s) => s.status === 'completed' && s.date <= i.today && (!last || s.date > last)).length,
    gainWeek: gain(within(0, 7)),
    gainPrev3Avg: gain(within(7, 28)) / 3,
    breakDays,
    pain: pained ? { title: pained.title, date: pained.date } : null,
    today,
    mountain: !!today && (MOUNTAIN_SPORTS.has(today.sport) || /montagne|sommet|rando|alpin|ski/i.test(today.title))
  };
}

/** Le conseil du jour. Ordre de priorité : la douleur, la montre pas à jour (sauf prudence déjà justifiée), puis la charge. */
export function dailyAdvice(f: AdviceFacts, todayStr: string): Advice {
  const loadWhy: string[] = [];
  if (f.acwr != null) loadWhy.push(`Charge des 7 derniers jours ${pct(f.acwr)} par rapport à ta moyenne des 28 jours (rapport ${fr(f.acwr, 2)}).`);
  if (f.tsb != null && f.historyDays >= 28) loadWhy.push(`Fraîcheur (forme de fond moins fatigue récente) : ${f.tsb > 0 ? '+' : ''}${fr(f.tsb)}.`);
  if (f.loadBasis === 'estimee') loadWhy.push('Aucune séance avec fréquence cardiaque : charge estimée à partir de la durée et du dénivelé.');
  const mountain = f.mountain ? 'Sortie en montagne : avant de partir, consulte la météo et le bulletin avalanche datés (carte « Conditions du jour »). Dans le doute, renonce.' : undefined;
  const easy = (min: number, title = 'Sortie très facile'): AdviceSession => ({ title, zone: 'Z1', durationMin: min, sessionType: 'recuperation' });

  if (f.pain) {
    return {
      kind: 'douleur',
      conseil: 'Pas d’intensité aujourd’hui : repos, ou activité douce qui ne réveille pas la douleur.',
      pourquoi: [`Douleur signalée après « ${f.pain.title} » le ${shortDate(f.pain.date)}.`],
      alternative: 'Si la douleur persiste ou augmente, demande l’avis d’un professionnel de santé avant de reprendre l’intensité.',
      conditions: mountain
    };
  }
  // Montre pas à jour : les chiffres sont trop bas. Une prudence déjà justifiée reste donc valable et passe devant
  if (f.readiness !== 'prudence' && f.readiness !== 'recuperation' && f.validatedAfterLastActivity > 0 && (!f.lastActivityDate || days(f.lastActivityDate, todayStr) > 2)) {
    return {
      kind: 'sync',
      conseil: 'Synchronise ta montre avant de suivre les conseils de charge.',
      pourquoi: [`${f.validatedAfterLastActivity} séance${f.validatedAfterLastActivity > 1 ? 's' : ''} validée${f.validatedAfterLastActivity > 1 ? 's' : ''} sans sortie importée depuis ${f.lastActivityDate ? `le ${f.lastActivityDate}` : 'le début'} : la charge récente est sous-estimée.`],
      alternative: 'Sans la montre : importe le fichier .FIT ou .GPX de la sortie depuis Journal.',
      conditions: mountain
    };
  }
  if (f.readiness === 'recuperation' || (f.acwr != null && f.acwr > 1.5)) {
    return {
      kind: 'surcharge',
      conseil: 'Repos, ou 40 minutes très faciles aujourd’hui.',
      pourquoi: [...loadWhy, ...(f.acwr != null && f.acwr > 1.5 ? ['C’est plus de moitié au-dessus de ton habitude : beaucoup en peu de temps.'] : []), ...f.readinessWhy],
      alternative: 'Manque de temps : 20 minutes de marche ou de mobilité. Mauvais temps : tapis ou home-trainer, très facile.',
      conditions: mountain,
      session: easy(40, 'Récupération active')
    };
  }
  if (f.breakDays >= 14) {
    return {
      kind: 'reprise',
      conseil: 'Reprends progressivement : des séances courtes et faciles cette semaine.',
      pourquoi: [`${f.breakDays} jours sans séance avant la reprise : ta forme de fond a baissé.`, ...loadWhy],
      alternative: 'Fatigue : 30 minutes suffisent. Mauvais temps : la même chose en intérieur.',
      conditions: mountain,
      session: { title: 'Reprise en endurance', zone: 'Z2', durationMin: 45, sessionType: 'endurance' }
    };
  }
  if (f.gainPrev3Avg > 0 && f.gainWeek >= 500 && f.gainWeek > f.gainPrev3Avg * 1.3) {
    return {
      kind: 'denivele',
      conseil: 'Pas de nouvelle hausse de dénivelé cette semaine.',
      pourquoi: [`Dénivelé positif des 7 derniers jours : ${fr(Math.round(f.gainWeek))} m, ${pct(f.gainWeek / f.gainPrev3Avg)} par rapport à ta moyenne des 3 semaines précédentes (${fr(Math.round(f.gainPrev3Avg))} m).`, 'Au-delà de +30 % par semaine, tendons et quadriceps encaissent mal la descente.', ...loadWhy],
      alternative: 'Pour garder le volume sans dénivelé : sortie sur le plat ou à vélo.',
      conditions: mountain
    };
  }
  if (f.readiness === 'prudence' || (f.acwr != null && f.acwr > 1.3)) {
    return {
      kind: 'prudence',
      conseil: f.today ? `Fais « ${f.today.title} » en restant en zone 2, sans intensité.` : 'Si tu sors, reste en zone 2, sans intensité.',
      pourquoi: [...loadWhy, ...(f.acwr != null && f.acwr > 1.3 ? ['Au-delà de 1,3, la charge monte plus vite que ta forme de fond.'] : []), ...f.readinessWhy],
      alternative: 'Fatigue : raccourcis de moitié. Manque de temps : 30 minutes faciles valent mieux qu’une séance intense écourtée.',
      conditions: mountain
    };
  }
  if (f.historyDays < 14 || (f.acwr == null && f.tsb == null)) {
    return {
      kind: 'peu',
      conseil: f.today ? `Fais « ${f.today.title} » en restant à l’écoute de tes sensations.` : 'Sors à allure confortable, sans forcer.',
      pourquoi: [`${f.historyDays} jour${f.historyDays > 1 ? 's' : ''} d’historique : il en faut 14 pour juger ta charge.`, ...(f.loadBasis === 'estimee' ? [loadWhy[loadWhy.length - 1]] : [])],
      alternative: 'Fatigue ou manque de temps : 30 minutes faciles comptent aussi.',
      conditions: mountain
    };
  }
  if (f.today) {
    return {
      kind: 'seance',
      conseil: `Fais la séance prévue : « ${f.today.title} » (${f.today.targetDurationMin} min, ${f.today.intensityZone}).`,
      pourquoi: [...loadWhy, 'Charge et récupération dans la zone normale.'],
      alternative: 'Fatigue ou manque de temps : version courte de 30 minutes en zone 2. Mauvais temps : la même séance en intérieur.',
      conditions: mountain
    };
  }
  if (f.tsb != null && f.tsb > 5) {
    return {
      kind: 'frais',
      conseil: 'Tu es frais : une séance de qualité est possible aujourd’hui.',
      pourquoi: loadWhy,
      alternative: 'Sans envie d’intensité : une sortie longue et facile.',
      session: { title: 'Séance au seuil', zone: 'Z3', durationMin: 60, sessionType: 'seuil' }
    };
  }
  return {
    kind: 'libre',
    conseil: 'Journée libre : une sortie facile de 45 minutes si l’envie est là.',
    pourquoi: [...loadWhy, 'Rien n’est prévu aujourd’hui.'],
    alternative: 'Repos complet : tout aussi valable aujourd’hui.',
    session: { title: 'Sortie facile', zone: 'Z2', durationMin: 45, sessionType: 'endurance' }
  };
}

/** Règle du plan : jamais deux séances difficiles (Z4-Z5) sans jour de récupération entre elles ; la seconde passe en zone 2. */
export function spaceHardSessions(sessions: PlannedSession[]): PlannedSession[] {
  const hard = (s: PlannedSession) => s.intensityZone === 'Z4' || s.intensityZone === 'Z5';
  let prev: PlannedSession | null = null;
  const fixed = new Map<string, PlannedSession>();
  for (const s of [...sessions].filter((x) => x.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))) {
    if (prev && hard(prev) && hard(s) && days(prev.date, s.date) <= 1) {
      fixed.set(s.id, { ...s, intensityZone: 'Z2', title: `${s.title} (allégée : lendemain de séance difficile)`, targetLoad: Math.round(s.targetDurationMin * 0.85) });
      prev = fixed.get(s.id)!;
    } else prev = s;
  }
  return sessions.map((s) => fixed.get(s.id) ?? s);
}
