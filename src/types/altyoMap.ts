// Cartographie unifiée d'ALTYO : trois expériences (live, analyse, exploration) autour d'une seule carte (AltyoMapCanvas).
// Écarts voulus avec la spécification d'origine, pour ne jamais afficher une donnée inventée : recoveryHours, zoneDistributionSec
// et avgVamMh peuvent être null (pas de source), et AscentSplit porte ses bornes (startKm / endKm) pour se repérer sur la carte.
export type AltyoMapMode = 'LIVE_SPLIT' | 'ANALYSIS_COCKPIT' | 'EXPLORE_CLAY';
export type MapLayerVariant = 'TOPO_DARK' | 'SATELLITE' | 'IGN_SCAN25' | 'CLAY_3D';

export interface TrackPoint {
  index: number;
  lat: number;
  lng: number;
  altitudeM: number;
  distanceKm: number;
  elapsedSec: number;
  heartRateBpm?: number;
  /** 0 quand la trace n'a pas d'horodatage exploitable. */
  paceSecPerKm: number;
  vapSecPerKm: number;
  gradePct: number;
}

export interface AscentSplit {
  id: string;
  name: string;
  elevationGainM: number;
  durationSec: number;
  avgPaceSecPerKm: number;
  /** null sans vraies heures sur la trace. */
  avgVamMh: number | null;
  startKm: number;
  endKm: number;
}

export interface ActivitySummary {
  id: string;
  title: string;
  dateLabel: string;
  totalDistanceKm: number;
  totalElevationGainM: number;
  totalDurationSec: number;
  trainingLoadScore: number;
  /** Aucune source de récupération en heures dans ALTYO : null. */
  recoveryHours: number | null;
  avgVapSecPerKm: number;
  avgVamMh: number | null;
  /** Secondes en Z1…Z5 ; null sans fréquence cardiaque (ou sans FC max connue). */
  zoneDistributionSec: [number, number, number, number, number] | null;
  points: TrackPoint[];
  ascents: AscentSplit[];
}

/** Mesures d'une sortie en cours d'enregistrement, recalculées chaque seconde. */
export interface LiveTelemetry {
  elapsedSec: number;
  movingSec: number;
  distanceKm: number;
  elevationGainM: number;
  /** Allure sur ~1 min ; 0 si inconnue. */
  paceSecPerKm: number;
  vapSecPerKm: number;
  /** Vitesse ascensionnelle sur ~3 min ; null si trop peu de recul. */
  vamMh: number | null;
  gradePct: number;
  heartRateBpm?: number;
  hrZone?: 1 | 2 | 3 | 4 | 5;
  /** Dénivelé gagné depuis le bas de la montée en cours ; null hors montée. */
  currentAscentGainM: number | null;
  signalLost: boolean;
}

export function formatPace(secPerKm: number): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '--:--';
  const min = Math.floor(secPerKm / 60);
  const sec = Math.round(secPerKm % 60);
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  if (h > 0) {
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s
      .toString()
      .padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}
