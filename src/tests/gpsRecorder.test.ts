import { describe, it, expect } from 'vitest';
import {
  addFix,
  finishRecording,
  isSignalLost,
  liveStats,
  pauseRecording,
  resumeRecording,
  startRecording,
  Fix
} from '../lib/gpsRecorder';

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
    for (let i = 901; i <= 1500; i++) d = addFix(d, fix(i - 300)); // reprise au même endroit
    const s = liveStats(d, T0 + 1_500_000);
    expect(s.points).toBe(1201);
    expect(s.elapsedSec).toBe(1500);
    expect(s.movingSec).toBe(1200);
    expect(s.distanceKm).toBeCloseTo(4, 0);

    const act = finishRecording(d);
    expect(act.source).toBe('gps');
    expect(act.sport).toBe('trail');
    expect(act.points).toHaveLength(1201);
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
    expect(isSignalLost(d, T0 + 20_000)).toBe(false);
    expect(isSignalLost(d, T0 + 31_000)).toBe(true);
    expect(isSignalLost(pauseRecording(d, T0 + 31_000), T0 + 60_000)).toBe(false);
    d = addFix(d, fix(45));
    expect(isSignalLost(d, T0 + 50_000)).toBe(false);
  });

  it('le brouillon survit à une sérialisation (sauvegarde toutes les 30 s)', () => {
    let d = startRecording('u1', 'running', 'x', T0);
    for (let i = 0; i < 50; i++) d = addFix(d, fix(i));
    const restored = JSON.parse(JSON.stringify(pauseRecording(d, T0 + 50_000)));
    const resumed = addFix(resumeRecording(restored, T0 + 120_000), fix(121));
    expect(resumed.points).toHaveLength(51);
  });

  it('refuse de créer une activité sans trace', () => {
    expect(() => finishRecording(startRecording('u1', 'running', 'x', T0))).toThrow();
  });
});
