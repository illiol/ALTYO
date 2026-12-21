// Rendu des nouveaux panneaux (V4.14) : aucune exception, et les données absentes s'affichent « — » / « Indisponible ».
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoadDetails, ReadinessCard, fmtMetric } from '../components/ReadinessCard';
import { SkiPhasesPanel } from '../components/SkiPhasesPanel';
import { MultisportPanel } from '../components/MultisportPanel';
import { computeLoad, readinessOf } from '../domain/loadEngine';
import type { ActivityRecord } from '../types/altyo';

const pts = (n: number, timed: boolean) =>
  Array.from({ length: n }, (_, i) => ({
    lat: 45 + i * 1e-5, lon: 6, ele: 1500 + i * 0.4, hr: 140,
    time: timed ? new Date(Date.parse('2026-02-10T08:00:00Z') + i * 2000).toISOString() : undefined
  }));
const ski = (timed: boolean): ActivityRecord => ({
  id: 's', userId: 'u', title: 'Ski', sport: 'ski_touring', date: '2026-02-10', durationSec: 3600, distanceKm: 3, elevationGainM: 700,
  elevationLossM: 0, maxEleM: 2000, minEleM: 1500, avgSpeedKmh: 3, trainingLoad: 50, source: 'fit', hash: 'h', points: pts(900, timed), splits: []
} as ActivityRecord);

describe('Panneaux V4.14', () => {
  it('fmtMetric : null → « — », jamais 0', () => {
    expect(fmtMetric(null)).toBe('—');
    expect(fmtMetric(5, true)).toBe('+5');
    expect(fmtMetric(0)).toBe('0');
  });

  it('carte de récupération sans données : « Indisponible » et liste de ce qui manque', () => {
    const html = renderToStaticMarkup(<ReadinessCard readiness={readinessOf({ acwr: null, monotony: null }, undefined)} />);
    expect(html).toContain('Indisponible');
    expect(html).toContain('Données manquantes (4)');
  });

  it('détail de charge sans aucune séance : indisponible, pas de zéro inventé', () => {
    const html = renderToStaticMarkup(<LoadDetails metrics={computeLoad([], 190)} />);
    expect(html).toContain('Indisponible');
    expect(html).not.toContain('>0<');
  });

  it('phases de ski : tableau avec la détection automatique', () => {
    const html = renderToStaticMarkup(<SkiPhasesPanel activity={ski(true)} onChange={() => {}} />);
    expect(html).toContain('Phases de la sortie');
    expect(html).toContain('Montée');
  });

  it('phases de ski sans horodatage : message « Indisponibles », pas de tableau', () => {
    const html = renderToStaticMarkup(<SkiPhasesPanel activity={ski(false)} onChange={() => {}} />);
    expect(html).toContain('Indisponibles');
    expect(html).not.toContain('<table');
  });

  it('panneau multisport masqué sans données multisport', () => {
    expect(renderToStaticMarkup(<MultisportPanel activities={[ski(true)]} maxHr={190} />)).toBe('');
  });
});
