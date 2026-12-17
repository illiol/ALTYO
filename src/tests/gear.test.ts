import { describe, it, expect } from 'vitest';
import { gearOfActivity, gearUsage, validateGear, wearAlerts, type GearItem } from '../lib/gear';
import type { ActivityRecord, SportId } from '../types/altyo';

const act = (id: string, sport: SportId, date: string, km: number, hours: number, gearId?: string): ActivityRecord =>
  ({ id, sport, date, distanceKm: km, durationSec: hours * 3600, gearId, points: [], splits: [] } as unknown as ActivityRecord);
const shoe = (o: Partial<GearItem> = {}): GearItem => ({
  id: 'g1', kind: 'chaussures', name: 'Speedcross', sports: ['trail', 'running'], startKm: 0, startHours: 0, isDefault: true, since: '2026-01-01', ...o
});

describe('Rattachement des séances au matériel', () => {
  it('choix explicite prioritaire, même hors sport ou date', () => {
    const g = [shoe(), shoe({ id: 'g2', name: 'Autres', isDefault: false })];
    expect(gearOfActivity(act('a', 'trail', '2026-03-01', 10, 1, 'g2'), g)?.id).toBe('g2');
  });
  it('sinon le matériel par défaut du sport à la date ; rien si aucun ne correspond', () => {
    const g = [shoe()];
    expect(gearOfActivity(act('a', 'trail', '2026-03-01', 10, 1), g)?.id).toBe('g1');
    expect(gearOfActivity(act('b', 'road_cycling', '2026-03-01', 10, 1), g)).toBeUndefined(); // autre sport
    expect(gearOfActivity(act('c', 'trail', '2025-12-31', 10, 1), g)).toBeUndefined();        // avant « since »
  });
  it('matériel rebuté : plus rattaché après sa date ; le plus récent l’emporte', () => {
    const g = [shoe({ retiredAt: '2026-02-01' }), shoe({ id: 'g2', name: 'Neuves', since: '2026-02-02' })];
    expect(gearOfActivity(act('a', 'trail', '2026-01-15', 5, 1), g)?.id).toBe('g1');
    expect(gearOfActivity(act('b', 'trail', '2026-02-10', 5, 1), g)?.id).toBe('g2');
  });
  it('identifiant explicite inconnu (matériel supprimé) : séance non rattachée, sans erreur', () => {
    expect(gearOfActivity(act('a', 'trail', '2026-03-01', 10, 1, 'fantome'), [shoe()])).toBeUndefined();
  });
});

describe('Usure et alertes', () => {
  const acts = [act('a', 'trail', '2026-03-01', 300, 30), act('b', 'running', '2026-03-05', 300, 30), act('c', 'road_cycling', '2026-03-06', 999, 40)];

  it('cumul = départ + séances rattachées (le vélo n’est pas compté pour des chaussures)', () => {
    const [u] = gearUsage([shoe({ startKm: 50, limitKm: 800 })], acts);
    expect(u).toMatchObject({ km: 650, hours: 60, sessions: 2 });
    expect(u.ratio).toBeCloseTo(650 / 800, 5);
    expect(u.status).toBe('bientot'); // 81 %
  });
  it('100 % ou plus : à remplacer ; seuil d’heures pris en compte, le plus avancé l’emporte', () => {
    expect(gearUsage([shoe({ limitKm: 600 })], acts)[0].status).toBe('remplacer');
    const u = gearUsage([shoe({ limitKm: 5000, limitHours: 60 })], acts)[0];
    expect(u.ratio).toBe(1);
    expect(u.status).toBe('remplacer');
  });
  it('sans seuil : aucune alerte, quel que soit le cumul', () => {
    const u = gearUsage([shoe()], acts);
    expect(u[0]).toMatchObject({ ratio: null, status: 'sans-seuil' });
    expect(wearAlerts(u)).toEqual([]);
  });
  it('alertes : seulement le matériel en service', () => {
    const u = gearUsage([shoe({ limitKm: 600 }), shoe({ id: 'g2', limitKm: 100, retiredAt: '2026-04-01', isDefault: false })], acts);
    expect(wearAlerts(u).map((x) => x.gear.id)).toEqual(['g1']);
  });
});

describe('Validation d’une fiche', () => {
  it('refuse nom vide, nombres négatifs, seuil nul, date invalide', () => {
    expect(validateGear(shoe())).toBeUndefined();
    expect(validateGear(shoe({ name: ' ' }))).toMatch(/nom/);
    expect(validateGear(shoe({ startKm: -1 }))).toMatch(/positifs/);
    expect(validateGear(shoe({ limitKm: 0 }))).toMatch(/seuil/);
    expect(validateGear(shoe({ since: '01/01/2026' }))).toMatch(/Date/);
  });
});
