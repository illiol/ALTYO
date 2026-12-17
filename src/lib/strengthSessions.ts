import type { PlannedSession, SportId } from '../types/altyo';

/** Sports dont les séances sont déjà du renforcement : on n'en ajoute pas. */
export const NO_STRENGTH_SPORTS: SportId[] = ['strength', 'ppg', 'fitness'];
/** À partir de ce D+ visé, on ajoute le travail excentrique de descente. */
export const DOWNHILL_GAIN_M = 800;

type Focus = 'terrain' | 'velo' | 'natation' | 'general';
const focusOf = (sport: SportId): Focus =>
  sport === 'trail' || sport === 'running' || sport === 'hiking' || sport === 'ski_touring' || sport === 'ski_nordic' ? 'terrain'
  : sport === 'road_cycling' || sport === 'mtb' || sport === 'gravel' ? 'velo'
  : sport === 'swimming' ? 'natation' : 'general';

export interface StrengthTemplate { title: string; durationMin: number; description: string; exercises: string[] }

/** Séance de renforcement adaptée au sport (et au D+ visé), en version normale ou allégée (2 séries, 30 min). */
export function strengthTemplate(sport: SportId, phase: 'developpement' | 'allegee', goalGainM?: number): StrengthTemplate {
  const light = phase === 'allegee';
  const s = light ? 2 : 3;
  const warm = 'Échauffement 8 min : mobilité des hanches et des chevilles, gainage léger';
  const focus = focusOf(sport);
  let title: string, exercises: string[];
  if (focus === 'terrain') {
    title = 'Renforcement jambes et gainage';
    exercises = [warm, `Squat bulgare : ${s} x 8 par jambe`, `Montées sur banc avec charge : ${s} x 10 par jambe`, `Soulevé de terre roumain : ${s} x 8`, `Mollets sur marche, descente lente de 3 s : ${s} x 12`];
    if (goalGainM && goalGainM >= DOWNHILL_GAIN_M) exercises.push(`Descente de marche très lente (excentrique), pour les descentes de votre objectif : ${s} x 6 par jambe`);
    exercises.push(`Gainage planche : ${s} x 40 s`, `Gainage latéral : ${s} x 30 s par côté`, `Équilibre sur une jambe, yeux fermés : ${s} x 30 s par jambe`);
  } else if (focus === 'velo') {
    title = 'Renforcement jambes, bassin et dos';
    exercises = [warm, `Squat : ${s} x 8`, `Fente arrière : ${s} x 10 par jambe`, `Soulevé de terre roumain : ${s} x 8`, `Pont fessier sur une jambe : ${s} x 12 par jambe`, `Gainage planche : ${s} x 40 s`, `Superman (extension du dos) : ${s} x 12`];
  } else if (focus === 'natation') {
    title = 'Renforcement épaules, dos et gainage';
    exercises = ['Échauffement 8 min : rotations d’épaules et d’omoplates avec élastique léger', `Tirage vertical à l’élastique : ${s} x 12`, `Rotation externe d’épaule à l’élastique : ${s} x 15 par bras`, `Pull-over avec haltère : ${s} x 10`, `Élévations Y, T, W au sol : ${s} x 8 de chaque`, `Gainage planche : ${s} x 40 s`, `Dead bug : ${s} x 10 par côté`];
  } else {
    title = 'Renforcement complet';
    exercises = [warm, `Squat gobelet : ${s} x 10`, `Fente marchée : ${s} x 10 par jambe`, `Tirage à l’élastique : ${s} x 12`, `Pompes : ${s} x 8 à 12`, `Pont fessier : ${s} x 12`, `Gainage planche : ${s} x 40 s`];
  }
  return {
    title: light ? `${title} (allégé)` : title,
    durationMin: light ? 30 : 40,
    description: light
      ? 'Semaine allégée : mêmes exercices, 2 séries, charge réduite d’environ 20 % et 2 répétitions en réserve.'
      : 'Charge modérée : arrêtez chaque série avec 2 répétitions en réserve. Placée loin de la sortie longue et des séances intenses.',
    exercises
  };
}

const dayMs = 86400000;
const dayNum = (iso: string) => Math.round(Date.parse(iso + 'T12:00:00Z') / dayMs);

/** Jour de la semaine (parmi `candidates`, au format YYYY-MM-DD) le plus éloigné des séances dures ou longues ; null si aucun jour libre. */
export function pickStrengthDay(candidates: string[], week: PlannedSession[], busy: Set<string>): string | null {
  const free = candidates.filter((d) => !busy.has(d));
  if (!free.length) return null;
  const longest = week.reduce<PlannedSession | null>((b, s) => (!b || s.targetDurationMin > b.targetDurationMin ? s : b), null);
  const hard = week.filter((s) => s.intensityZone === 'Z4' || s.intensityZone === 'Z5' || s === longest).map((s) => dayNum(s.date));
  const anchors = hard.length ? hard : week.map((s) => dayNum(s.date));
  const score = (d: string) => (anchors.length ? Math.min(...anchors.map((a) => Math.abs(a - dayNum(d)))) : 0);
  return free.reduce((best, d) => (score(d) > score(best) ? d : best));
}
