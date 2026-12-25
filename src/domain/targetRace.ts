import { pluriel } from '../lib/pluriel';
// Course cible : analyse d'un GPX (distance, D+/D-, altitudes, répartition des pentes, montées/descentes, points clés)
// et besoins d'entraînement qui en découlent par des règles lisibles, chaque besoin citant le chiffre qui le déclenche.
// Déterministe, sans IA. Rien n'est inventé : une donnée absente du fichier (altitudes, ravitaillements, technicité) est
// signalée « indisponible » ou « non fournie ». Les seuils de RACE sont des réglages initiaux, à ajuster avec de vraies courses.
// Testé par src/tests/targetRace.test.ts.
import { haversineKm } from '../lib/gpxParser';
import { formatNumber } from '../lib/format';

export const RACE = {
  STEP_M: 25,            // pas de rééchantillonnage de la trace
  SMOOTH_M: 100,         // lissage de l'altitude et fenêtre de pente
  FLAT_PCT: 5,           // |pente| sous ce seuil : plat
  MIN_SEG_M: 300,        // tronçon plus court : absorbé par son voisin
  STORE_POINTS: 800,     // points de tracé conservés (carte)
  PROFILE_POINTS: 300,   // points du profil altimétrique conservés
  WPT_SNAP_M: 150,       // un point clé est rattaché à la trace s'il en est à moins de cette distance
  HILL_SLOPE_PCT: 10,    // montée « forte » : pente moyenne au moins
  HILL_MIN_GAIN_M: 100,  //   et D+ au moins
  CLIMB_RATE_M_KM: 40,   // ou D+ moyen sur la course au moins (m/km)
  DESC_MIN_LOSS_M: 300,  // descente « longue » : D- continu au moins
  DESC_RATE_M_KM: 40     // ou D- moyen sur la course au moins (m/km)
};

export interface RoutePoint { lat: number; lon: number; ele: number | null }
export interface RouteWaypoint { name: string; type: string | null; lat: number; lon: number; ele: number | null }

export interface RaceSegment {
  kind: 'montee' | 'descente' | 'plat';
  startKm: number;
  endKm: number;
  distanceKm: number;
  gainM: number;
  lossM: number;
  avgSlopePct: number;
}
export interface RaceKeyPoint { name: string; type: string | null; lat: number; lon: number; eleM: number | null; kmFromStart: number | null }
export interface SlopeBand { label: string; upKm: number; downKm: number }

export interface TargetRace {
  name: string;
  distanceKm: number;
  /** false : le fichier n'a pas d'altitudes exploitables ; tout ce qui en dépend vaut null. */
  hasElevation: boolean;
  gainM: number | null;
  lossM: number | null;
  minEleM: number | null;
  maxEleM: number | null;
  avgEleM: number | null;
  slopeBands: SlopeBand[] | null;
  segments: RaceSegment[] | null;
  keyPoints: RaceKeyPoint[];
  profile: { km: number; ele: number }[] | null;
  line: [number, number][]; // [lon, lat]
  technical: boolean;       // terrain technique : déclaré par l'utilisateur, le GPX ne le dit pas
  dismissedNeeds: string[]; // besoins refusés par l'utilisateur
  acceptedNeeds: string[];  // besoins transformés en séance planifiée
}

const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

// ---------------------------------------------------------------------------------------------------------------------
// Lecture du GPX

export function parseRouteGpx(xml: string): { name: string; points: RoutePoint[]; waypoints: RouteWaypoint[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Fichier GPX invalide ou corrompu.');
  const num = (v: string | null | undefined) => {
    const n = parseFloat(v ?? '');
    return Number.isFinite(n) ? n : null;
  };
  const readPt = (el: Element): RoutePoint | null => {
    const lat = num(el.getAttribute('lat')), lon = num(el.getAttribute('lon'));
    return lat === null || lon === null ? null : { lat, lon, ele: num(el.querySelector('ele')?.textContent) };
  };
  let els = Array.from(doc.querySelectorAll('trkpt'));
  if (els.length < 2) els = Array.from(doc.querySelectorAll('rtept'));
  const points = els.map(readPt).filter((p): p is RoutePoint => p !== null);
  if (points.length < 2) throw new Error('Le GPX ne contient pas de trace (moins de 2 points).');
  const waypoints: RouteWaypoint[] = [];
  for (const el of Array.from(doc.querySelectorAll('wpt'))) {
    const p = readPt(el);
    if (p) {
      const name = el.querySelector('name')?.textContent?.trim() || 'Point sans nom';
      const type = el.querySelector('type')?.textContent?.trim() || el.querySelector('sym')?.textContent?.trim() || null;
      waypoints.push({ name, type, ...p });
    }
  }
  const name = doc.querySelector('trk > name')?.textContent?.trim() || doc.querySelector('rte > name')?.textContent?.trim() || doc.querySelector('metadata > name')?.textContent?.trim() || 'Course cible';
  return { name, points, waypoints };
}

// ---------------------------------------------------------------------------------------------------------------------
// Analyse

/** Altitudes exploitables : au moins 80 % des points renseignés et pas constantes (trou comblé par la valeur voisine). */
function usableElevation(points: RoutePoint[]): number[] | null {
  const known = points.filter((p) => p.ele !== null);
  if (known.length < points.length * 0.8) return null;
  const vals = known.map((p) => p.ele!);
  if (Math.max(...vals) - Math.min(...vals) < 1) return null;
  const out: number[] = [];
  let last = known[0].ele!;
  for (const p of points) { if (p.ele !== null) last = p.ele; out.push(last); }
  return out;
}

/** Distances cumulées (m) le long d'une trace. */
export function cumulativeM(pts: { lat: number; lon: number }[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversineKm(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon) * 1000);
  return cum;
}

/** Altitude rééchantillonnée tous les STEP_M puis lissée sur SMOOTH_M : `es[k]` est l'altitude lissée à k × STEP_M. */
export function elevationGrid(cum: number[], eles: number[], totalM: number): { n: number; es: number[] } {
  const n = Math.floor(totalM / RACE.STEP_M) + 1;
  const grid: number[] = [];
  for (let k = 0, j = 0; k < n; k++) {
    const d = k * RACE.STEP_M;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const span = cum[j + 1] - cum[j];
    const t = span > 0 ? Math.min(1, Math.max(0, (d - cum[j]) / span)) : 0;
    grid.push(eles[j] + (eles[j + 1] - eles[j]) * t);
  }
  const h = Math.round(RACE.SMOOTH_M / RACE.STEP_M / 2);
  const es = grid.map((_, i) => {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - h); k <= Math.min(n - 1, i + h); k++) { s += grid[k]; c++; }
    return s / c;
  });
  return { n, es };
}

export function analyseRoute(
  route: { name: string; points: RoutePoint[]; waypoints: RouteWaypoint[] },
  opts: { technical?: boolean } = {}
): TargetRace {
  const pts = route.points;
  const cum = cumulativeM(pts);
  const totalM = cum[cum.length - 1];

  const step = Math.max(1, Math.ceil(pts.length / RACE.STORE_POINTS));
  const line: [number, number][] = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => [round(p.lon, 6), round(p.lat, 6)]);

  const keyPoints: RaceKeyPoint[] = route.waypoints.map((w) => {
    let best = Infinity, bestKm: number | null = null;
    pts.forEach((p, i) => {
      const d = haversineKm(w.lat, w.lon, p.lat, p.lon) * 1000;
      if (d < best) { best = d; bestKm = cum[i] / 1000; }
    });
    return { name: w.name, type: w.type, lat: w.lat, lon: w.lon, eleM: w.ele, kmFromStart: best <= RACE.WPT_SNAP_M && bestKm !== null ? round(bestKm, 2) : null };
  }).sort((a, b) => (a.kmFromStart ?? Infinity) - (b.kmFromStart ?? Infinity));

  const base = { name: route.name, distanceKm: round(totalM / 1000, 2), keyPoints, line, technical: !!opts.technical, dismissedNeeds: [] as string[], acceptedNeeds: [] as string[] };
  const eles = usableElevation(pts);
  if (!eles || totalM < RACE.MIN_SEG_M) {
    return { ...base, hasElevation: false, gainM: null, lossM: null, minEleM: null, maxEleM: null, avgEleM: null, slopeBands: null, segments: null, profile: null };
  }

  const { n, es } = elevationGrid(cum, eles, totalM);
  const h = Math.round(RACE.SMOOTH_M / RACE.STEP_M / 2);

  // Pente de chaque intervalle [i, i+1] sur une fenêtre centrée de SMOOTH_M
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = Math.max(0, i - h + 1), b = Math.min(n - 1, i + h);
    slope.push(b > a ? ((es[b] - es[a]) / ((b - a) * RACE.STEP_M)) * 100 : 0);
  }
  const kindOf = (s: number): RaceSegment['kind'] => (s >= RACE.FLAT_PCT ? 'montee' : s <= -RACE.FLAT_PCT ? 'descente' : 'plat');

  interface Run { kind: RaceSegment['kind']; a: number; b: number }
  let runs: Run[] = [];
  slope.forEach((s, i) => {
    const k = kindOf(s), last = runs[runs.length - 1];
    if (last && last.kind === k) last.b = i; else runs.push({ kind: k, a: i, b: i });
  });
  const lenM = (r: Run) => (r.b - r.a + 1) * RACE.STEP_M;
  for (let guard = 0; guard < 10000 && runs.length > 1; guard++) {
    const i = runs.findIndex((r) => lenM(r) < RACE.MIN_SEG_M);
    if (i < 0) break;
    const into = i > 0 ? i - 1 : 1, lo = Math.min(i, into), hi = Math.max(i, into);
    runs.splice(lo, 2, { kind: runs[into].kind, a: runs[lo].a, b: runs[hi].b });
    runs = runs.reduce<Run[]>((acc, r) => {
      const l = acc[acc.length - 1];
      if (l && l.kind === r.kind) l.b = r.b; else acc.push({ ...r });
      return acc;
    }, []);
  }

  const segments: RaceSegment[] = runs.map((r) => {
    let gain = 0, loss = 0;
    for (let i = r.a; i <= r.b; i++) { const d = es[i + 1] - es[i]; if (d > 0) gain += d; else loss -= d; }
    const startM = r.a * RACE.STEP_M, endM = Math.min(totalM, (r.b + 1) * RACE.STEP_M);
    return {
      kind: r.kind,
      startKm: round(startM / 1000, 2),
      endKm: round(endM / 1000, 2),
      distanceKm: round((endM - startM) / 1000, 2),
      gainM: round(gain),
      lossM: round(loss),
      avgSlopePct: round(((es[r.b + 1] - es[r.a]) / ((r.b - r.a + 1) * RACE.STEP_M)) * 100, 1)
    };
  });

  const bands: SlopeBand[] = [
    { label: 'moins de 10 %', upKm: 0, downKm: 0 }, { label: '10 à 20 %', upKm: 0, downKm: 0 },
    { label: '20 à 30 %', upKm: 0, downKm: 0 }, { label: 'plus de 30 %', upKm: 0, downKm: 0 }
  ];
  for (const s of slope) {
    const a = Math.abs(s), b = bands[a < 10 ? 0 : a < 20 ? 1 : a < 30 ? 2 : 3];
    if (s >= 0) b.upKm += RACE.STEP_M / 1000; else b.downKm += RACE.STEP_M / 1000;
  }
  bands.forEach((b) => { b.upKm = round(b.upKm, 2); b.downKm = round(b.downKm, 2); });

  const gainM = segments.reduce((t, s) => t + s.gainM, 0), lossM = segments.reduce((t, s) => t + s.lossM, 0);
  const pstep = Math.max(1, Math.ceil(n / RACE.PROFILE_POINTS));
  const profile = es.map((e, i) => ({ km: round((i * RACE.STEP_M) / 1000, 2), ele: round(e) })).filter((_, i) => i % pstep === 0);

  return {
    ...base,
    hasElevation: true,
    gainM: round(gainM), lossM: round(lossM),
    minEleM: round(Math.min(...eles)), maxEleM: round(Math.max(...eles)), avgEleM: round(eles.reduce((t, v) => t + v, 0) / eles.length),
    slopeBands: bands, segments, profile
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Besoins d'entraînement

export interface RaceNeed { id: 'cote' | 'excentrique' | 'proprioception'; label: string; reason: string }

export function raceNeeds(r: TargetRace): { needs: RaceNeed[]; missing: string[] } {
  const needs: RaceNeed[] = [];
  const missing: string[] = [];
  if (!r.hasElevation || !r.segments || r.gainM === null || r.lossM === null) {
    missing.push('Altitudes absentes ou constantes dans le GPX : montées, descentes et besoins associés indisponibles.');
  } else {
    const hills = r.segments.filter((s) => s.kind === 'montee' && s.avgSlopePct >= RACE.HILL_SLOPE_PCT && s.gainM >= RACE.HILL_MIN_GAIN_M);
    const rateUp = r.distanceKm > 0 ? r.gainM / r.distanceKm : 0;
    if (hills.length || rateUp >= RACE.CLIMB_RATE_M_KM) {
      const parts: string[] = [];
      if (hills.length) {
        const top = hills.reduce((a, b) => (b.avgSlopePct > a.avgSlopePct ? b : a));
        parts.push(pluriel(`${hills.length} montée(s) à plus de ${RACE.HILL_SLOPE_PCT} % de pente moyenne (la plus raide : +${formatNumber(top.gainM, 0)} m à ${formatNumber(top.avgSlopePct)} %, km ${top.startKm}-${top.endKm})`));
      }
      if (rateUp >= RACE.CLIMB_RATE_M_KM) parts.push(`${round(rateUp)} m de D+ par km sur l'ensemble (seuil ${RACE.CLIMB_RATE_M_KM})`);
      needs.push({ id: 'cote', label: 'Travail en côte', reason: parts.join(' ; ') });
    }
    const longs = r.segments.filter((s) => s.kind === 'descente' && s.lossM >= RACE.DESC_MIN_LOSS_M);
    const rateDown = r.distanceKm > 0 ? r.lossM / r.distanceKm : 0;
    if (longs.length || rateDown >= RACE.DESC_RATE_M_KM) {
      const parts: string[] = [];
      if (longs.length) {
        const top = longs.reduce((a, b) => (b.lossM > a.lossM ? b : a));
        parts.push(pluriel(`${longs.length} longue(s) descente(s) de plus de ${RACE.DESC_MIN_LOSS_M} m (la plus longue : -${formatNumber(top.lossM, 0)} m sur ${formatNumber(top.distanceKm)} km, km ${top.startKm}-${top.endKm})`));
      }
      if (rateDown >= RACE.DESC_RATE_M_KM) parts.push(`${round(rateDown)} m de D- par km sur l'ensemble (seuil ${RACE.DESC_RATE_M_KM})`);
      needs.push({ id: 'excentrique', label: 'Renforcement excentrique (descentes)', reason: parts.join(' ; ') });
    }
  }
  if (r.technical) needs.push({ id: 'proprioception', label: 'Proprioception (terrain technique)', reason: 'Terrain technique indiqué par toi.' });
  else missing.push('Technicité du terrain : non fournie par le GPX. Coche « terrain technique » si tu la connais.');
  if (!r.keyPoints.length) missing.push('Points clés (cols, ravitaillements, barrières horaires) : aucun point nommé dans le GPX.');
  return { needs, missing };
}

export const NEED_SESSION: Record<RaceNeed['id'], { title: string; sessionType: string; zone: 'Z2' | 'Z3' | 'Z4'; min: number; exercises?: string[] }> = {
  cote: { title: 'Travail en côte (préparation course cible)', sessionType: 'Côtes', zone: 'Z4', min: 60 },
  excentrique: {
    title: 'Renforcement excentrique (préparation descentes)', sessionType: 'Renforcement', zone: 'Z2', min: 45,
    exercises: ['Squats lents, descente en 4 s : 4x10', 'Fentes arrière contrôlées : 3x10 par jambe', 'Descentes d’escalier lentes : 3x2 min']
  },
  proprioception: {
    title: 'Proprioception (préparation terrain technique)', sessionType: 'Renforcement', zone: 'Z2', min: 30,
    exercises: ['Équilibre unipodal instable : 3x45 s par jambe', 'Sauts latéraux contrôlés : 3x10', 'Course sur sentier irrégulier : 10 min']
  }
};
