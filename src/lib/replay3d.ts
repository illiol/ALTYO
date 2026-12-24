import { TrackPoint } from '../types/altyo';
import { slopeBandColor, type SlopeBands } from './mapLayers';

export interface ReplaySample {
  index: number;
  tMs: number;
  lat: number;
  lon: number;
  ele: number;
  distKm: number;
  elevGainM: number;
  slopePct: number;
  hr?: number;
  cad?: number;
  /** Puissance (W) mesurée, si la trace en contient. */
  power?: number;
  speedKmh: number;
  /** Vitesse ascensionnelle (m/h) sur ~60 s ; absente si la trace n'a pas d'horodatage réel. */
  vamMh?: number;
  bearingDeg: number;
}

export type Camera3DMode = 'follow' | 'overview' | 'free';
export type ColorMetric3D = 'slope' | 'hr' | 'speed' | 'vam' | 'slopeBands' | 'pace' | 'power';

/** Échantillon le plus proche d'un point de la carte (distance plane corrigée de la latitude) ; -1 si aucun. */
export function nearestSampleIndex(samples: ReplaySample[], lon: number, lat: number): number {
  const k = Math.cos((lat * Math.PI) / 180);
  let best = -1, bestD = Infinity;
  samples.forEach((s, i) => {
    const d = ((s.lon - lon) * k) ** 2 + (s.lat - lat) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function decimateTrackPoints(points: TrackPoint[], maxPoints = 900): TrackPoint[] {
  if (points.length <= maxPoints || maxPoints < 3) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  const result: TrackPoint[] = [];
  for (let i = 0; i < maxPoints - 1; i++) {
    result.push(points[Math.round(i * step)]);
  }
  result.push(points[points.length - 1]);
  return result;
}

export function buildReplaySamples(
  points: TrackPoint[],
  totalDurationSec: number,
  maxRenderPoints = 900
): ReplaySample[] {
  if (!points.length) return [];

  const sampledPoints = decimateTrackPoints(points, maxRenderPoints);
  const hasTimestamps = sampledPoints.some((p) => Boolean(p.time));
  // Ni heures ni durée : la lecture avance à vitesse constante (330 s par km, pour l'animation seule) et aucune vitesse n'est donnée
  const unknown = !hasTimestamps && totalDurationSec <= 0;
  const lengthKm = unknown ? sampledPoints.reduce((t, p, i) => (i ? t + haversineMeters(sampledPoints[i - 1].lat, sampledPoints[i - 1].lon, p.lat, p.lon) / 1000 : 0), 0) : 0;
  const parsedTimes = sampledPoints.map((p, idx) => {
    if (hasTimestamps && p.time) {
      const ms = Date.parse(p.time);
      if (!Number.isNaN(ms)) return ms;
    }
    const ratio = sampledPoints.length > 1 ? idx / (sampledPoints.length - 1) : 0;
    return ratio * Math.max(60, unknown ? lengthKm * 330 : totalDurationSec) * 1000;
  });

  const t0 = parsedTimes[0];
  let cumDistM = 0;
  let cumElevGain = 0;

  const out: ReplaySample[] = sampledPoints.map((pt, i) => {
    if (i > 0) {
      const prev = sampledPoints[i - 1];
      const segM = haversineMeters(prev.lat, prev.lon, pt.lat, pt.lon);
      const dEle = pt.ele - prev.ele;
      const dtSec = Math.max(1, (parsedTimes[i] - parsedTimes[i - 1]) / 1000);
      cumDistM += segM;
      if (dEle > 0.3) cumElevGain += dEle;
      const slopePct = segM > 2 ? Math.max(-45, Math.min(45, (dEle / segM) * 100)) : 0;
      const speedKmh = unknown ? 0 : (segM / dtSec) * 3.6;
      const bearingDeg =
        segM > 0.5
          ? computeBearingDeg(prev.lat, prev.lon, pt.lat, pt.lon)
          : i > 1
          ? computeBearingDeg(sampledPoints[i - 2].lat, sampledPoints[i - 2].lon, prev.lat, prev.lon)
          : 0;

      return {
        index: i,
        tMs: Math.max(0, parsedTimes[i] - t0),
        lat: pt.lat,
        lon: pt.lon,
        ele: pt.ele,
        distKm: Math.round((cumDistM / 1000) * 100) / 100,
        elevGainM: Math.round(cumElevGain),
        slopePct: Math.round(slopePct * 10) / 10,
        hr: pt.hr,
        cad: pt.cad,
        power: pt.power,
        speedKmh: Math.round(Math.min(120, speedKmh) * 10) / 10,
        bearingDeg: Math.round(bearingDeg)
      };
    }

    const nextPt = sampledPoints[1];
    return {
      index: 0,
      tMs: 0,
      lat: pt.lat,
      lon: pt.lon,
      ele: pt.ele,
      distKm: 0,
      elevGainM: 0,
      slopePct: 0,
      hr: pt.hr,
      cad: pt.cad,
      power: pt.power,
      speedKmh: 0,
      bearingDeg: nextPt ? Math.round(computeBearingDeg(pt.lat, pt.lon, nextPt.lat, nextPt.lon)) : 0
    };
  });

  // Vitesse ascensionnelle : D+ net sur ~60 s, seulement avec de vraies heures (sinon le temps est reconstitué : pas de VAM)
  if (hasTimestamps) {
    for (let i = 0, j = 0; i < out.length; i++) {
      while (j + 1 < i && out[i].tMs - out[j + 1].tMs >= 60000) j++;
      const dt = out[i].tMs - out[j].tMs;
      if (dt >= 60000) out[i].vamMh = Math.round(((out[i].ele - out[j].ele) / dt) * 3600000);
    }
  }
  return out;
}

export function getSampleAtElapsedMs(samples: ReplaySample[], elapsedMs: number): ReplaySample | null {
  if (!samples.length) return null;
  if (elapsedMs <= samples[0].tMs) return samples[0];
  if (elapsedMs >= samples[samples.length - 1].tMs) return samples[samples.length - 1];

  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (samples[mid].tMs <= elapsedMs) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const ratio = b.tMs === a.tMs ? 0 : (elapsedMs - a.tMs) / (b.tMs - a.tMs);

  return {
    index: lo,
    tMs: elapsedMs,
    lat: a.lat + (b.lat - a.lat) * ratio,
    lon: a.lon + (b.lon - a.lon) * ratio,
    ele: Math.round((a.ele + (b.ele - a.ele) * ratio) * 10) / 10,
    distKm: Math.round((a.distKm + (b.distKm - a.distKm) * ratio) * 100) / 100,
    elevGainM: Math.round(a.elevGainM + (b.elevGainM - a.elevGainM) * ratio),
    slopePct: Math.round((a.slopePct + (b.slopePct - a.slopePct) * ratio) * 10) / 10,
    hr:
      a.hr !== undefined && b.hr !== undefined
        ? Math.round(a.hr + (b.hr - a.hr) * ratio)
        : a.hr ?? b.hr,
    cad:
      a.cad !== undefined && b.cad !== undefined
        ? Math.round(a.cad + (b.cad - a.cad) * ratio)
        : a.cad ?? b.cad,
    power: a.power !== undefined && b.power !== undefined ? Math.round(a.power + (b.power - a.power) * ratio) : a.power ?? b.power,
    speedKmh: Math.round((a.speedKmh + (b.speedKmh - a.speedKmh) * ratio) * 10) / 10,
    vamMh: a.vamMh !== undefined && b.vamMh !== undefined ? Math.round(a.vamMh + (b.vamMh - a.vamMh) * ratio) : a.vamMh ?? b.vamMh,
    bearingDeg: a.bearingDeg
  };
}

/**
 * `ref` : pour « pace », la vitesse moyenne de la sortie (km/h) ; pour « power », la FTP (W). Sans référence, la couleur est grise (jamais inventée).
 */
export function getMetricColor(sample: ReplaySample, metric: ColorMetric3D, bands?: SlopeBands, ref?: number): string {
  if (metric === 'slopeBands') return slopeBandColor(sample.slopePct, bands);
  const NO_DATA = '#64748b'; // donnée absente : gris, jamais une couleur de pente à la place
  if (metric === 'hr') {
    if (!sample.hr) return NO_DATA;
    if (sample.hr >= 170) return '#ef4444';
    if (sample.hr >= 152) return '#FF6B00';
    if (sample.hr >= 132) return '#FF9500';
    return '#00D2FF';
  }
  if (metric === 'speed') {
    if (sample.speedKmh >= 25) return '#0072FF';
    if (sample.speedKmh >= 12) return '#00D2FF';
    return '#FF9500';
  }
  if (metric === 'pace') {
    if (!ref || sample.speedKmh <= 0.5) return NO_DATA;
    return sample.speedKmh >= ref * 1.1 ? '#0072FF' : sample.speedKmh >= ref * 0.9 ? '#00D2FF' : '#FF9500';
  }
  if (metric === 'power') {
    if (!ref || !sample.power) return NO_DATA;
    const p = sample.power / ref; // zones de puissance classiques, en % de la FTP
    return p < 0.55 ? '#00D2FF' : p < 0.76 ? '#3DDC97' : p < 0.91 ? '#FF9500' : p < 1.06 ? '#FF6B00' : '#ef4444';
  }
  if (metric === 'vam') {
    if (sample.vamMh === undefined) return NO_DATA;
    if (sample.vamMh >= 900) return '#ef4444';
    if (sample.vamMh >= 500) return '#FF9500';
    if (sample.vamMh >= 150) return '#00D2FF';
    return sample.vamMh <= -150 ? '#0072FF' : NO_DATA;
  }
  if (sample.slopePct >= 12) return '#ef4444';
  if (sample.slopePct >= 5) return '#FF9500';
  if (sample.slopePct <= -8) return '#0072FF';
  return '#00D2FF';
}
