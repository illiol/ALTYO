// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GearAlerts, GearPanel, GearSelect } from '../components/GearPanel';
import type { GearItem } from '../lib/gear';
import type { ActivityRecord } from '../types/altyo';

const shoe = (o: Partial<GearItem> = {}): GearItem => ({ id: 'g1', kind: 'chaussures', name: 'Speedcross', sports: ['trail'], startKm: 0, startHours: 0, isDefault: true, since: '2026-01-01', ...o });
const act = (km: number): ActivityRecord => ({ id: 'a', sport: 'trail', date: '2026-03-01', distanceKm: km, durationSec: 3600, points: [], splits: [] } as unknown as ActivityRecord);
const noop = () => {};

describe('Panneaux matériel', () => {
  it('sans seuil : « aucune alerte », et le bandeau d’accueil reste vide', () => {
    expect(renderToStaticMarkup(<GearPanel gear={[shoe()]} activities={[act(900)]} onChange={noop} />)).toContain('Pas de seuil défini : aucune alerte');
    expect(renderToStaticMarkup(<GearAlerts gear={[shoe()]} activities={[act(900)]} />)).toBe('');
  });
  it('seuil atteint : alerte à l’accueil avec les chiffres', () => {
    const html = renderToStaticMarkup(<GearAlerts gear={[shoe({ limitKm: 800 })]} activities={[act(850)]} />);
    expect(html).toContain('seuil d’usure atteint');
    expect(html).toContain('106 %');
  });
  it('sélecteur : masqué sans matériel ; sinon « Automatique » indique le matériel par défaut', () => {
    expect(renderToStaticMarkup(<GearSelect activity={act(1)} gear={[]} onChange={noop} />)).toBe('');
    expect(renderToStaticMarkup(<GearSelect activity={act(1)} gear={[shoe()]} onChange={noop} />)).toContain('Automatique (Speedcross)');
  });
});
