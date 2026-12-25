import { describe, expect, it } from 'vitest';
import type { ActivityRecord } from '../types/altyo';
import { buildActivityFromPoints } from '../lib/gpxParser';
import { fillAltitudeGaps, gainText, knownGain, knownLoss } from '../lib/elevation';
import { activitiesToCsv } from '../lib/exportFiles';
import { buildSessionFacts } from '../lib/sessionAnalysis';
import { liveTelemetry } from '../lib/altyoMapData';

const track = (eles: number[]) => eles.map((ele, i) => ({ lat: 44.5 + i * 0.001, lon: 6.5, ele, time: new Date(Date.UTC(2026, 11, 20, 8, i)).toISOString() }));
const act = (eles: number[]) => buildActivityFromPoints(track(eles), 'T', 'u', 'trail', 'gpx');
const manual = (gain: number, o: Partial<ActivityRecord> = {}): ActivityRecord => ({
  id: 'm', userId: 'u', title: 'Séance', sport: 'strength', date: '2026-12-20', durationSec: 2700, distanceKm: 0, elevationGainM: gain, elevationLossM: 0,
  maxEleM: 0, minEleM: 0, avgSpeedKmh: 0, trainingLoad: 38, source: 'manual', hash: 'manual_1', points: [], splits: [], ...o
});

describe('dénivelé inconnu : dit indisponible, jamais 0', () => {
  it('trace sans altitude, trace plate, trace normale', () => {
    expect([act([0, 0, 0]), act([230, 230, 230]), act([1000, 1050, 1020])].map((a) => [knownGain(a), knownLoss(a)])).toEqual([[null, null], [0, 0], [50, 30]]);
    expect(gainText(act([0, 0, 0]))).toBe('dénivelé indisponible');
    expect(knownGain({ ...act([0, 0, 0]), elevationGainM: 850 })).toBe(850); // D+ donné par la montre, sans altitude dans la trace
  });
  it('saisie à la main : D+ saisi ou rien ; le D− recopié par les anciennes versions est ignoré', () => {
    expect([knownGain(manual(0)), knownGain(manual(300)), knownLoss(manual(300)), knownLoss(manual(300, { elevationLossM: 300, source: 'demo' }))]).toEqual([null, 300, null, null]);
  });
  it('export CSV : cellules vides, pas d’heure inventée ; faits du coach : « dénivelé » manquant', () => {
    expect(activitiesToCsv([manual(0)], () => 'Renfo').split('\r\n')[1]).toBe('2026-12-20;;Renfo;Séance;45;0,00;;;;;;;38;manual');
    const f = buildSessionFacts(act([0, 0, 0]), [], []);
    expect([f.elevGainM, f.missing.includes('dénivelé')]).toEqual([undefined, true]);
  });
  it('trous d’altitude : pas de montée inventée, au départ ou en route', () => {
    expect(act([0, 1200, 1210, 0, 1220]).elevationGainM).toBe(20);
    expect(act([0, 1200, 1210, 0, 1220]).minEleM).toBe(1200);
    const sea = track([25, 0, 0, 12]);
    expect(fillAltitudeGaps(sea)).toEqual(sea); // bord de mer : 0 m est une vraie altitude
  });
  it('enregistrement en cours sans altitude : ni D+ ni vitesse ascensionnelle', () => {
    const d = { userId: 'u', sport: 'trail', title: 'T', status: 'recording', startedAt: Date.UTC(2026, 11, 20, 8), points: track([0, 0, 0, 0]), pausedMs: 0, rejected: 0 } as any;
    const t = liveTelemetry(d, Date.UTC(2026, 11, 20, 8, 4));
    expect([t.elevationGainM, t.vamMh]).toEqual([null, null]);
  });
});
