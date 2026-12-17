import { describe, it, expect } from 'vitest';
import { detectSkiPhases, mergeWithNext, phaseStats, setPhaseKind, skiTotals } from '../lib/skiTouring';
import { mapFitSport } from '../lib/fitParser';
import type { TrackPoint } from '../types/altyo';

// Sortie synthétique, 1 point toutes les 2 s : montée, transition, descente, longue pause, montée, pause finale
interface Leg { s: number; v: number; vz: number } // durée (s), vitesse horizontale (m/s), vitesse verticale (m/s)
const LEGS: Leg[] = [
  { s: 1800, v: 0.8, vz: 0.2 },  // montée : 25 %, 720 m/h
  { s: 240, v: 0, vz: 0 },       // arrêt de 4 min entre montée et descente → transition
  { s: 300, v: 6, vz: -2 },      // descente
  { s: 1500, v: 0, vz: 0 },      // arrêt de 25 min → pause
  { s: 900, v: 0.8, vz: 0.2 },   // montée
  { s: 120, v: 0, vz: 0 }        // arrêt final → pause
];

function track(legs = LEGS): TrackPoint[] {
  const pts: TrackPoint[] = [];
  let lat = 45, ele = 1500, t = Date.parse('2026-02-10T08:00:00Z');
  for (const g of legs) {
    for (let i = 0; i < g.s / 2; i++) {
      lat += (g.v * 2) / 111320;
      ele += g.vz * 2;
      t += 2000;
      pts.push({ lat, lon: 6, ele, time: new Date(t).toISOString() });
    }
  }
  return pts;
}

describe('Ski de randonnée : phases', () => {
  const points = track();
  const phases = detectSkiPhases(points)!;

  it('détecte montée, transition, descente, pause, montée, pause dans l’ordre', () => {
    expect(phases.map((p) => p.kind)).toEqual(['montee', 'transition', 'descente', 'pause', 'montee', 'pause']);
  });

  it('les phases couvrent toute la trace sans trou ni chevauchement', () => {
    expect(phases[0].startIdx).toBe(0);
    expect(phases[phases.length - 1].endIdx).toBe(points.length - 1);
    for (let i = 1; i < phases.length; i++) expect(phases[i].startIdx).toBe(phases[i - 1].endIdx + 1);
  });

  it('statistiques de la première montée : VAM ≈ 720 m/h, pente ≈ 25 %', () => {
    const st = phaseStats(points, phases)!;
    expect(st[0].vamMh!).toBeGreaterThan(640);
    expect(st[0].vamMh!).toBeLessThan(780);
    expect(st[0].avgSlopePct!).toBeGreaterThan(22);
    expect(st[0].avgSlopePct!).toBeLessThan(28);
    expect(st[0].maxSlopePct!).toBeGreaterThan(22);
    expect(st[2].maxSlopePct!).toBeLessThan(-25); // descente : pente négative la plus forte
    expect(st[1].vamMh).toBeNull(); // pas de VAM hors montée
    expect(st[1].avgSlopePct).toBeNull();
  });

  it('totaux : 2 montées, 1 transition, 1 descente, 2 pauses', () => {
    const t = skiTotals(phaseStats(points, phases)!);
    expect(t.byKind.montee.count).toBe(2);
    expect(t.byKind.transition.count).toBe(1);
    expect(t.byKind.descente.count).toBe(1);
    expect(t.byKind.pause.count).toBe(2);
    expect(t.ascentGainM).toBeGreaterThan(450); // 360 m + 180 m
    expect(t.vamMh!).toBeGreaterThan(640);
  });

  it('sans horodatage ou avec trop peu de points : rien n’est déduit (null)', () => {
    expect(detectSkiPhases(points.map(({ time, ...p }) => p))).toBeNull();
    expect(detectSkiPhases(points.slice(0, 10))).toBeNull();
  });
});

describe('Ski de randonnée : corrections manuelles', () => {
  const phases = detectSkiPhases(track())!;

  it('changer le type d’une phase la marque corrigée et fusionne avec les voisines de même type', () => {
    const next = setPhaseKind(phases, 3, 'transition'); // la longue pause devient une transition
    expect(next.map((p) => p.kind)).toEqual(['montee', 'transition', 'descente', 'transition', 'montee', 'pause']);
    expect(next[3].manual).toBe(true);
    expect(setPhaseKind(phases, 1, 'montee')[0].endIdx).toBe(phases[1].endIdx); // montée + transition devenue montée = une seule phase
  });

  it('fusionner avec la suivante garde le type de la première et les bornes extrêmes', () => {
    const next = mergeWithNext(phases, 0);
    expect(next).toHaveLength(phases.length - 1);
    expect(next[0]).toMatchObject({ kind: 'montee', startIdx: phases[0].startIdx, endIdx: phases[1].endIdx, manual: true });
    expect(mergeWithNext(phases, phases.length - 1)).toBe(phases); // dernière phase : rien à fusionner
  });
});

describe('Import FIT : ski de randonnée', () => {
  it('sport alpine_skiing / sous-sport backcountry → ski_touring ; le ski alpin de piste garde le sport par défaut', () => {
    expect(mapFitSport('alpine_skiing', 'backcountry', 'running')).toBe('ski_touring');
    expect(mapFitSport('alpine_skiing', undefined, 'running')).toBe('running');
  });
});
