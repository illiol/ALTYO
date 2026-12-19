import type { CutoffRisk, ElevationQualityReport, PacingParameters, PacingPlanResult, SegmentPacingResult, TerrainCategory, TrackPoint, WaypointInput } from '../types/racePlan';
export const DEFAULT_PACING_PARAMETERS: PacingParameters = { baseFlatSpeedMps: 3.05, smoothingWindowM: 150, maxSpikeGradePct: 45, slopeThresholds: { flatMaxAbsPct: 3, steepClimbMinPct: 12, technicalDescentMinAbsPct: 15 }, vapCoefficients: { flat: 1, climb_moderate: 1.35, climb_steep: 2.15, descent_rolling: 0.9, descent_technical: 1.25 }, technicalityFactor: 1, fatigue: { enabled: true, distanceFactorPerKm: 0.012, elevationFactorPer1000mDPlus: 0.04, maxFatigueMultiplier: 1.6 } };
const valid = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
export function haversineDistanceM(a: TrackPoint, b: TrackPoint): number {
  if (!valid(a.lat, a.lon) || !valid(b.lat, b.lon)) return 0;
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h))));
}
export const classifyTerrain = (g: number, p: PacingParameters): TerrainCategory => Math.abs(g) <= p.slopeThresholds.flatMaxAbsPct ? 'flat' : g > 0 ? (g >= p.slopeThresholds.steepClimbMinPct ? 'climb_steep' : 'climb_moderate') : (Math.abs(g) >= p.slopeThresholds.technicalDescentMinAbsPct ? 'descent_technical' : 'descent_rolling');
const riskOf = (m: number | null): CutoffRisk => m === null || !Number.isFinite(m) ? 'unknown' : m < 0 ? 'missed' : m < 900 ? 'at_risk' : m < 2700 ? 'tight' : 'ok';
export function computePacingPlan(points: TrackPoint[], waypoints: WaypointInput[] = [], startTimeMs: number | null = null, overrides: Partial<PacingParameters> = {}, source?: string): PacingPlanResult {
  const p: PacingParameters = { ...DEFAULT_PACING_PARAMETERS, ...overrides, slopeThresholds: { ...DEFAULT_PACING_PARAMETERS.slopeThresholds, ...overrides.slopeThresholds }, vapCoefficients: { ...DEFAULT_PACING_PARAMETERS.vapCoefficients, ...overrides.vapCoefficients }, fatigue: { ...DEFAULT_PACING_PARAMETERS.fatigue, ...overrides.fatigue } };
  const warnings: string[] = [], dist: number[] = [0], raw: Array<number | null> = [];
  let missing = 0, outliers = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) {
      const prev = points[i - 1], cur = points[i];
      const d = valid(prev.lat, prev.lon) && valid(cur.lat, cur.lon) ? (typeof cur.distanceFromStartM === 'number' && Number.isFinite(cur.distanceFromStartM) && cur.distanceFromStartM >= dist[i - 1] ? cur.distanceFromStartM - dist[i - 1] : haversineDistanceM(prev, cur)) : 0;
      dist.push(dist[i - 1] + Math.max(0, d));
    }
    const z = typeof points[i].elevationM === 'number' && Number.isFinite(points[i].elevationM) ? points[i].elevationM : null;
    if (z === null) { missing++; raw.push(null); continue; }
    let k = i - 1; while (k >= 0 && raw[k] === null) k--;
    if (k >= 0) { const dd = Math.max(1, dist[i] - dist[k]); if ((Math.abs(z - (raw[k] as number)) / dd) * 100 > p.maxSpikeGradePct && dd < 250) { outliers++; raw.push(null); continue; } }
    raw.push(z);
  }
  const hasElevationData = raw.some((v) => v !== null);
  if (!hasElevationData) warnings.push('Aucune altitude exploitable.');
  const quality: ElevationQualityReport = { hasElevationData, missingElevationRatio: points.length ? (missing + outliers) / points.length : 1, outlierCount: outliers, source, warnings };
  const totalDistanceM = points.length ? dist[dist.length - 1] : 0;
  const wps = [...waypoints].filter((w) => Number.isFinite(w.distanceFromStartM) && w.distanceFromStartM >= 0).sort((a, b) => a.distanceFromStartM - b.distanceFromStartM);
  const cuts = [...new Set([0, ...wps.map((w) => Math.min(totalDistanceM, w.distanceFromStartM)), totalDistanceM])].sort((a, b) => a - b);
  const segments: SegmentPacingResult[] = [];
  let gain = 0, loss = 0, moveS = 0, stopS = 0;
  for (let s = 0; s < cuts.length - 1; s++) {
    const d0 = cuts[s], d1 = cuts[s + 1], segD = Math.max(0, d1 - d0);
    let sg = 0, sl = 0;
    for (let i = 1; i < dist.length; i++) { if (dist[i] <= d0 || dist[i - 1] >= d1) continue; const z0 = raw[i - 1], z1 = raw[i]; if (z0 == null || z1 == null) continue; const dz = z1 - z0; if (dz > 0) sg += dz; else sl += -dz; }
    const cat = classifyTerrain(segD > 0 ? ((sg - sl) / segD) * 100 : 0, p);
    const vap = cat === 'descent_rolling' ? Math.max(0.85, p.vapCoefficients[cat]) : Math.max(0.5, p.vapCoefficients[cat]);
    const effTech = cat === 'descent_technical' ? Math.max(0.5, p.technicalityFactor) * 1.15 : Math.sqrt(Math.max(0.5, p.technicalityFactor));
    const fat = p.fatigue.enabled ? Math.min(p.fatigue.maxFatigueMultiplier, 1 + (d0 / 1000) * p.fatigue.distanceFactorPerKm + (gain / 1000) * p.fatigue.elevationFactorPer1000mDPlus) : 1;
    const moveDur = (segD > 0 ? segD / Math.max(0.3, Math.max(0.5, p.baseFlatSpeedMps) / (vap * effTech)) : 0) * fat;
    const matches = wps.filter((w) => Math.abs(Math.min(totalDistanceM, w.distanceFromStartM) - d1) < 1e-3);
    const segStop = matches.reduce((a, w) => a + Math.max(0, w.stopDurationS || 0), 0);
    gain += sg; loss += sl; moveS += moveDur; stopS += segStop;
    const elapsed = moveS + stopS, eta = startTimeMs !== null ? startTimeMs + elapsed * 1000 : null, primary = matches[matches.length - 1];
    const margin = eta !== null && primary?.cutoffTimeMs != null ? (primary.cutoffTimeMs - eta) / 1000 : null;
    segments.push({ index: s, startDistanceM: d0, endDistanceM: d1, distanceM: segD, elevationGainM: sg, elevationLossM: sl, avgGradePct: segD > 0 ? ((sg - sl) / segD) * 100 : 0, terrainCategory: cat, vapFactor: vap, fatigueMultiplier: fat, movingDurationS: moveDur, stopDurationS: segStop, elapsedDurationS: elapsed, remainingDistanceM: Math.max(0, totalDistanceM - d1), etaMs: eta, cutoffMarginS: margin, cutoffRisk: riskOf(margin), waypointId: primary?.id });
  }
  return { totalDistanceM, totalElevationGainM: gain, totalElevationLossM: loss, totalMovingDurationS: moveS, totalStopDurationS: stopS, totalDurationS: moveS + stopS, segments, quality, assumptions: ['Estimation indicative.', 'Bonus descente plafonné.', 'Fatigue bornée.'] };
}
