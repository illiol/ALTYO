import { describe, it, expect } from 'vitest';
import {
  addFix,
  finishRecording,
  liveStats,
  pauseRecording,
  resumeRecording,
  signalState,
  startRecording,
  Fix
} from '../lib/gpsRecorder';
import { outingStats } from '../lib/outingStats';

const T0 = Date.UTC(2026, 11, 14, 8, 0, 0);
const fix = (i: number, extra: Partial<Fix> = {}): Fix => ({
  lat: 45 + i * 0.00003, // ~3,3 m par seconde
  lon: 6,
  alt: 1000 + i * 0.2 + (i % 2 ? 4 : -4), // montée de 0,2 m/s + bruit GPS ± 4 m
  accuracy: 8,
  time: T0 + i * 1000,
  ...extra
});

describe('Enregistrement GPS (lot 1.5)', () => {
  it('démarrer, pause, reprise, arrêter : distance, durées et D+ cohérents', () => {
    let d = startRecording('u1', 'trail', 'Sortie test', T0);
    for (let i = 0; i <= 600; i++) d = addFix(d, fix(i)); // 10 min
    d = pauseRecording(d, T0 + 600_000);
    for (let i = 601; i <= 900; i++) d = addFix(d, fix(i, { lat: 45.018 })); // ignorés pendant la pause
    d = resumeRecording(d, T0 + 900_000);
    for (let i = 901; i <= 1500; i++) d = addFix(d, fix(i - 300, { time: T0 + i * 1000 })); // reprise au même endroit
    const s = liveStats(d, T0 + 1_500_000);
    expect(s.points).toBe(1201);
    expect(s.elapsedSec).toBe(1500);
    expect(s.movingSec).toBe(1200);
    expect(s.distanceKm).toBeCloseTo(4, 0);

    const act = finishRecording(d);
    expect(act.source).toBe('gps');
    expect(act.sport).toBe('trail');
    expect(act.points).toHaveLength(1201);
    expect(act.durationSec).toBeGreaterThanOrEqual(1199); // la pause de 5 min n'est pas comptée
    expect(act.durationSec).toBeLessThanOrEqual(1201);
    expect(act.splits.reduce((t, x) => t + x.durationSec, 0)).toBeCloseTo(act.durationSec, -1);
    // 1200 s × 0,2 m/s = 240 m réels ; le bruit ± 4 m ne doit pas faire exploser le D+
    expect(act.elevationGainM).toBeGreaterThan(200);
    expect(act.elevationGainM).toBeLessThan(320);
  });

  it('ignore les fixes imprécis et ceux qui reviennent dans le temps', () => {
    let d = startRecording('u1', 'running', 'x', T0);
    d = addFix(d, fix(0));
    d = addFix(d, fix(1, { accuracy: 80 }));
    d = addFix(d, fix(0)); // même horodatage
    d = addFix(d, fix(2));
    expect(d.points).toHaveLength(2);
    expect(d.rejected).toBe(2);
  });

  it('perte de signal signalée après 30 s sans fix, levée au retour du signal ou en pause', () => {
    let d = startRecording('u1', 'running', 'x', T0);
    d = addFix(d, fix(0));
    expect(signalState(d, T0 + 20_000)).toBe('ok');
    expect(signalState(d, T0 + 31_000)).toBe('perdu');
    expect(signalState(pauseRecording(d, T0 + 31_000), T0 + 60_000)).toBe('ok');
    d = addFix(d, fix(45));
    expect(signalState(d, T0 + 50_000)).toBe('ok');
  });

  it('le brouillon survit à une sérialisation (sauvegarde toutes les 30 s)', () => {
    let d = startRecording('u1', 'running', 'x', T0);
    for (let i = 0; i < 50; i++) d = addFix(d, fix(i));
    const restored = JSON.parse(JSON.stringify(pauseRecording(d, T0 + 50_000)));
    const resumed = addFix(resumeRecording(restored, T0 + 120_000), fix(121));
    expect(resumed.points).toHaveLength(51);
  });

  it('déplacement pendant la pause (voiture, télécabine) : ni distance ni D+, et le temps reste celui de l’écran', () => {
    let d = startRecording('u1', 'trail', 'x', T0);
    for (let i = 0; i <= 600; i++) d = addFix(d, fix(i, { alt: 1000 }));
    d = resumeRecording(pauseRecording(d, T0 + 600_000), T0 + 2_400_000); // 30 min
    for (let i = 2401; i <= 3000; i++) d = addFix(d, fix(i, { lat: 45.2 + i * 0.00003, alt: 1800 })); // 20 km plus loin, 800 m plus haut
    const live = liveStats(d, T0 + 3_000_000), act = finishRecording(d), st = outingStats(act);
    expect(Math.abs(act.durationSec - live.movingSec)).toBeLessThanOrEqual(1);
    expect(act.distanceKm).toBeCloseTo(4, 0);
    expect(live.distanceKm).toBeCloseTo(act.distanceKm, 1);
    expect(act.elevationGainM).toBeLessThan(10);
    expect(st.fastestKmh!).toBeLessThan(15);
    expect(st.movingSec! + st.stoppedSec!).toBeCloseTo(act.durationSec, -1);
  });

  it('signal faible (35 m) pendant 10 min : trace approximative gardée et marquée, écran averti', () => {
    let d = startRecording('u1', 'trail', 'x', T0);
    for (let i = 1; i <= 600; i++) d = addFix(d, fix(i, { accuracy: 35 }));
    expect(signalState(d, T0 + 25_000 + 575_000)).toBe('faible');
    expect(d.points.length).toBeGreaterThan(30);
    expect(d.points.every((p) => p.acc === 35)).toBe(true);
    expect(finishRecording(d).distanceKm).toBeCloseTo(1.95, 0);
    d = addFix(d, fix(601));
    expect(signalState(d, T0 + 602_000)).toBe('ok');
    expect(d.points[d.points.length - 1].acc).toBeUndefined();
  });

  it('à l’arrêt avec un signal faible : aucun mètre inventé ; au-delà de 100 m d’erreur, rien n’est gardé', () => {
    let d = addFix(startRecording('u1', 'trail', 'x', T0), fix(0));
    for (let i = 1; i <= 600; i++) d = addFix(d, fix(0, { lat: 45 + (i % 2 ? 0.0003 : -0.0003), accuracy: 60, time: T0 + i * 1000 })); // ± 33 m
    expect(d.points).toHaveLength(1);
    for (let i = 601; i <= 700; i++) d = addFix(d, fix(i, { accuracy: 150 }));
    expect(d.points).toHaveLength(1);
    expect(signalState(d, T0 + 700_000)).toBe('faible');
  });

  it('refuse de créer une activité sans trace', () => {
    expect(() => finishRecording(startRecording('u1', 'running', 'x', T0))).toThrow();
  });
});
