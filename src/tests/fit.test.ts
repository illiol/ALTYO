import { describe, it, expect } from 'vitest';
import { parseFitFile, mapFitSport } from '../lib/fitParser';
import { makeFit } from '../../tests-e2e/fixtures/make-fit.mjs';

const buf = (u8: Uint8Array) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;

describe('Import FIT (lot 1.2, décodeur MIT fit-file-parser)', () => {
  it('décode une sortie trail : points, FC, D+, heure de départ, sport', async () => {
    const act = await parseFitFile(buf(makeFit()), 'Matin.fit', 'u1', 'running');
    expect(act.source).toBe('fit');
    expect(act.title).toBe('Matin');
    expect(act.sport).toBe('trail');
    expect(act.points).toHaveLength(1200);
    expect(act.points[0].time).toBe('2026-12-02T08:00:00.000Z');
    expect(act.points[0].lat).toBeCloseTo(44.9, 5);
    expect(act.splits.length).toBeGreaterThanOrEqual(3);
    // Chiffres de la montre (message session) prioritaires sur le recalcul depuis la trace
    expect(act.durationSec).toBe(1200);
    expect(act.distanceKm).toBe(4.12);
    expect(act.elevationGainM).toBe(301);
    expect(act.elevationLossM).toBe(4);
    expect(act.avgHr).toBe(140);
    expect(act.maxHr).toBe(149);
    expect(act.calories).toBe(321);
    expect(act.trainingEffect).toBe(3.4);
    expect(act.avgSpeedKmh).toBe(12.4);
    expect(act.trainingLoad).toBe(Math.round(20 * 0.85 + 301 * 0.04));
  });

  it('refuse un fichier qui n’est pas un FIT ou qui est tronqué', async () => {
    await expect(parseFitFile(new TextEncoder().encode('<gpx/>').buffer as ArrayBuffer, 'x.fit', 'u1', 'running')).rejects.toThrow();
    const full = makeFit();
    await expect(parseFitFile(buf(full.slice(0, full.length - 100)), 'x.fit', 'u1', 'running')).rejects.toThrow();
  });

  it('correspondance des sports FIT', () => {
    expect(mapFitSport('cycling', 'mountain', 'running')).toBe('mtb');
    expect(mapFitSport('cycling', 'gravel_cycling', 'running')).toBe('gravel');
    expect(mapFitSport('cycling', 'road', 'running')).toBe('road_cycling');
    expect(mapFitSport('walking', undefined, 'running')).toBe('hiking');
    expect(mapFitSport('training', 'strength_training', 'running')).toBe('strength');
    expect(mapFitSport('rowing', undefined, 'trail')).toBe('trail');
  });
});
