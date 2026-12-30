// Déroulé précis d'une séance planifiée : échauffement, corps de séance, retour au calme, calés sur la durée réelle
// de la séance (et non sur le texte fixe du modèle), avec une cible par bloc : allure (VMA ou seuil), puissance (FTP),
// fréquence cardiaque (FC max du profil) ou, à défaut, la sensation d'effort. Rien n'est inventé : une cible chiffrée
// n'apparaît que si la référence correspondante est renseignée. Calculé à l'affichage, donc valable aussi pour les
// plans déjà générés. Testé par src/tests/sessionSteps.test.ts.
import type { PlannedSession, SportId } from '../types/altyo';
import { BIKE_PCT_FTP, RUN_PCT_VMA, type Refs } from '../lib/performance';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { formatNumber, formatPace } from '../lib/format';
import { hrAt, type HrRef } from './loadEngine';

type Zone = PlannedSession['intensityZone'];
/** L'intensité en mots, pour l'accueil et les séances types. */
export const EFFORT = { Z1: 'très facile', Z2: 'facile', Z3: 'soutenu', Z4: 'intense', Z5: 'très intense' } as const;
export interface Step { label: string; min: number; zone: Zone; detail?: string; target: string; reps?: { n: number; effort: number; rest: number } }

export const HR_PCT: Record<Zone, [number, number]> = { Z1: [0.5, 0.6], Z2: [0.6, 0.7], Z3: [0.7, 0.8], Z4: [0.8, 0.9], Z5: [0.9, 1] };
const FEEL: Record<Zone, string> = {
  Z1: 'très facile, conversation aisée',
  Z2: 'facile, tu parles en phrases',
  Z3: 'soutenu, phrases courtes',
  Z4: 'difficile, quelques mots',
  Z5: 'très difficile, impossible de parler'
};
const isRun = (s: SportId) => s === 'running' || s === 'trail';
const isBike = (s: SportId) => s === 'road_cycling' || s === 'gravel' || s === 'mtb';

/** Allure visée d'une zone à pied, sur le plat, en s/km : [la plus rapide, la plus lente]. null : aucun repère. */
export function paceRange(sport: SportId, zone: Zone, refs: Refs): [number, number] | null {
  if (!isRun(sport)) return null;
  const by = (ref: number, lo: number, hi: number): [number, number] => [ref * lo, ref * hi];
  if (zone === 'Z4' && refs.thresholdPaceSecKm) return by(refs.thresholdPaceSecKm, 0.98, 1.04);
  if (refs.easyPaceSecKm && zone === 'Z2') return by(refs.easyPaceSecKm, 0.96, 1.06);
  if (refs.easyPaceSecKm && zone === 'Z1') return by(refs.easyPaceSecKm, 1.06, 1.2);
  return refs.vmaKmh ? [3600 / (refs.vmaKmh * RUN_PCT_VMA[zone][1]), 3600 / (refs.vmaKmh * RUN_PCT_VMA[zone][0])] : null;
}

/** Cible courte d'une zone : chiffres si la référence existe, sinon la sensation. */
export function zoneCue(sport: SportId, zone: Zone, refs: Refs & { maxHr?: HrRef }): string {
  const parts: string[] = [];
  if (isRun(sport)) {
    const range = paceRange(sport, zone, refs);
    if (range) parts.push(`${formatPace(range[0] / 60)} à ${formatPace(range[1] / 60)} /km`);
    if (parts.length && sport === 'trail') parts[0] += ' sur le plat';
    if (sport === 'trail' && zone === 'Z2' && refs.climbMh) parts.push(`en montée, environ ${formatNumber(refs.climbMh, 0)} m/h`);
  } else if (isBike(sport) && refs.ftpWatts) {
    const [lo, hi] = BIKE_PCT_FTP[zone];
    parts.push(`${Math.round(refs.ftpWatts * lo)} à ${Math.round(refs.ftpWatts * hi)} W`);
  }
  if (refs.maxHr) { const [lo, hi] = HR_PCT[zone]; parts.push(`FC ${hrAt(refs.maxHr, lo)} à ${hrAt(refs.maxHr, hi)}`); }
  return parts.length ? parts.join(' · ') : FEEL[zone];
}

/** Distance visée par répétition, à l'allure de la zone (course à pied, si la VMA ou l'allure seuil est connue). */
export function repDistance(sport: SportId, zone: Zone, effortMin: number, refs: Refs): string | null {
  if (!isRun(sport)) return null;
  const kmh = zone === 'Z4' && refs.thresholdPaceSecKm ? 3600 / refs.thresholdPaceSecKm
    : refs.vmaKmh ? refs.vmaKmh * (RUN_PCT_VMA[zone][0] + RUN_PCT_VMA[zone][1]) / 2 : null;
  if (!kmh) return null;
  const m = (kmh / 3.6) * effortMin * 60;
  const d = m >= 1000 ? `${formatNumber(Math.round(m / 100) / 10)} km` : `${Math.round(m / 10) * 10} m`;
  return `≈ ${d} par répétition${sport === 'trail' ? ' sur le plat' : ''}`;
}

type Src = Pick<PlannedSession, 'sport' | 'title' | 'sessionType' | 'intensityZone' | 'targetDurationMin' | 'exercises' | 'description'>;

/** Séance tirée d'un modèle du catalogue : son texte a des chiffres fixes, le déroulé est recalculé sur la durée réelle. */
/** Séances enregistrées avant le passage au tutoiement : même modèle, ancien texte. */
export const currentText = (d: string) => d.replace('Consultez la météo et le bulletin', 'Consulte la météo et le bulletin');
export function templateOf(s: Pick<PlannedSession, 'sport' | 'sessionType' | 'description'>) {
  const tpl = SPORTS_CATALOG[s.sport]?.sessionTypes.find((t) => t.type === s.sessionType);
  return tpl && currentText(s.description).startsWith(tpl.description) ? tpl : null;
}

const toMin = (v: string, unit: string) => (/^s|^sec|"/i.test(unit) ? Number(v.replace(',', '.')) / 60 : Number(v.replace(',', '.')));
const fmtMin = (m: number) => (m < 1 ? `${Math.round(m * 60)} s` : `${formatNumber(Math.round(m * 10) / 10)} min`);

/** Répétitions écrites dans la séance elle-même (« 8 x 2 min », « 12x30s/30s », « r=2 min ») ; null si absentes ou en mètres. */
export function parseReps(text: string): { n: number; effort: number; rest: number | null; wu: number | null; cd: number | null } | null {
  const m = text.match(/(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(min|mn|sec|s|")(?![a-zé])(?:\s*\/\s*(\d+(?:[.,]\d+)?)\s*(min|mn|sec|s|")?)?/i);
  if (!m) return null;
  const effort = toMin(m[2], m[3]);
  const r = text.match(/(?<![a-zà-ÿ])r(?:écup(?:ération)?)?\s*[=:]?\s*(\d+(?:[.,]\d+)?)\s*(min|mn|sec|s)(?![a-zé])/i);
  const rest = m[4] ? toMin(m[4], m[5] ?? m[3]) : r ? toMin(r[1], r[2]) : null;
  const wu = text.match(/(\d+)\s*min\s*(?:d['’]\s*)?échauffement|échauffement\s*(?:de\s*)?(\d+)\s*min/i);
  const cd = text.match(/(\d+)\s*min\s*(?:de\s*)?(?:retour au )?calme/i);
  return { n: Number(m[1]), effort, rest, wu: wu ? Number(wu[1] ?? wu[2]) : null, cd: cd ? Number(cd[1]) : null };
}

/** null pour le renforcement (sa liste d'exercices fait foi) et les séances trop courtes pour être découpées. */
export function sessionSteps(s: Src, refs: Refs & { maxHr?: HrRef }): Step[] | null {
  const D = s.targetDurationMin;
  if (s.sport === 'strength' || s.exercises?.length || !(D >= 15)) return null;
  const cue = (z: Zone) => zoneCue(s.sport, z, refs);
  const easy = isRun(s.sport) ? 'trottinés' : isBike(s.sport) ? 'en pédalant souple' : 'en récupération active';
  const step = (label: string, min: number, zone: Zone, detail?: string, reps?: Step['reps']): Step => ({ label, min, zone, detail, target: cue(zone), ...(reps && reps.n > 1 ? { reps } : {}) });

  if (s.intensityZone === 'Z1') return [step('Séance de récupération', D, 'Z1', 'Effort très léger du début à la fin')];
  if (s.intensityZone === 'Z2') {
    const wu = D >= 40 ? 10 : 5, cd = 5;
    if (/progressi/i.test(s.title + ' ' + s.sessionType)) {
      const fin = Math.max(5, Math.round(((D - wu) * 0.2) / 5) * 5);
      return [step('Mise en route', wu, 'Z1'), step('Endurance', D - wu - fin, 'Z2'), step('Fin progressive', fin, 'Z3', 'Accélère un peu, sans finir à bout')];
    }
    return [step('Mise en route', wu, 'Z1'), step('Endurance', D - wu - cd, 'Z2', 'Régulier, en aisance respiratoire'), step('Retour au calme', cd, 'Z1')];
  }

  // Séance qui écrit elle-même ses répétitions (séance personnalisée, démo) : on respecte sa structure
  if (!templateOf(s)) {
    const p = parseReps(`${s.title}. ${s.description}`); // le point empêche « 2 min » du titre de se lier à « Échauffement » de la description
    if (!p) return null; // structure illisible : la description d'origine fait foi
    const rest = p.rest ?? Math.max(1, p.effort);
    const body = Math.round(p.n * p.effort + (p.n - 1) * rest);
    const left = D - body;
    if (left < 5) return null;
    const cd = p.cd ?? (p.wu != null ? Math.max(0, left - p.wu) : Math.min(10, Math.round(left * 0.35)));
    const wu = p.wu ?? Math.max(0, left - cd);
    return [
      ...(wu > 0 ? [step('Échauffement', wu, 'Z2', 'Finir par 3 accélérations progressives de 20 s')] : []),
      step(`${p.n} × ${fmtMin(p.effort)}`, body, s.intensityZone, [repDistance(s.sport, s.intensityZone, p.effort, refs), `Récupération ${p.rest != null ? '' : '≈ '}${fmtMin(rest)} ${easy} entre chaque`].filter(Boolean).join(' · '), { n: p.n, effort: p.effort, rest }),
      ...(cd > 0 ? [step('Retour au calme', cd, 'Z1')] : [])
    ];
  }

  // Intensité : blocs répétés, récupérations, et l'échauffement absorbe les minutes restantes
  const short = D < 45;
  const cd = short ? 8 : 10;
  const avail = Math.max(4, D - cd - (short ? 12 : 20));
  const [block, rest, label, unit] =
    s.intensityZone === 'Z5' ? [Math.min(10, avail), 3, 'Série', (n: number) => `${n} × (30 s vite / 30 s ${easy})`]
    : s.intensityZone === 'Z4' ? [Math.min(8, avail), 2, 'Répétition', (n: number) => `${n} min`]
    : [Math.min(10, avail), 2, 'Bloc', (n: number) => `${n} min`];
  const n = Math.max(1, Math.min(s.intensityZone === 'Z5' ? 4 : 6, Math.floor((avail + rest) / (block + rest))));
  const body = n * block + (n - 1) * rest;
  const what = unit(block);
  return [
    step('Échauffement', D - cd - body, 'Z2', 'Finir par 3 accélérations progressives de 20 s'),
    step(`${n} ${label.toLowerCase()}${n > 1 ? 's' : ''} de ${what}`, body, s.intensityZone,
      [repDistance(s.sport, s.intensityZone, s.intensityZone === 'Z5' ? 0.5 : block, refs), n > 1 ? `Récupération ${rest} min ${easy} entre chaque` : null].filter(Boolean).join(' · ') || undefined, { n, effort: block, rest }),
    step('Retour au calme', cd, 'Z1')
  ];
}
