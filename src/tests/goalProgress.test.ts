import { describe, it, expect } from 'vitest';
import { withProgress } from '../domain/goalProgress';
import type { ActivityRecord, GoalItem } from '../types/altyo';

const created = new Date(2026, 11, 10, 9).getTime(); // 10 décembre 2026
const goal = (o: Partial<GoalItem> = {}): GoalItem => ({ id: `goal_${created}`, userId: 'u', category: 'distance', sport: 'running', title: 'Cumul', targetValue: 50, currentValue: 0, unit: 'km', deadline: '2026-12-31', completed: false, ...o });
const act = (date: string, distanceKm: number, o: Partial<ActivityRecord> = {}) => ({ id: date, sport: 'running', date, distanceKm, elevationGainM: 300, durationSec: 5400, points: [], splits: [], ...o }) as unknown as ActivityRecord;

describe('avancement des objectifs', () => {
  it('importer des sorties de 2024 ne fait pas avancer un objectif de décembre 2026', () => {
    const [g] = withProgress([goal()], [act('2024-03-11', 42), act('2024-04-11', 42), act('2026-12-12T08:00:00Z', 10)]);
    expect(g).toMatchObject({ currentValue: 10, completed: false });
  });
  it('jour de création et jour d’échéance compris ; après l’échéance, plus rien', () => {
    expect(withProgress([goal()], [act('2026-12-09', 5), act('2026-12-10', 10), act('2026-12-31', 7), act('2027-01-01', 9)])[0].currentValue).toBe(17);
  });
  it('un objectif terminé redevient en cours si la sortie est corrigée', () => {
    expect(withProgress([goal({ completed: true, currentValue: 60 })], [act('2026-12-12', 12)])[0]).toMatchObject({ currentValue: 12, completed: false });
    expect(withProgress([goal()], [act('2026-12-12', 60)])[0].completed).toBe(true);
  });
  it('unités, autre sport, durée inconnue', () => {
    const a = [act('2026-12-12', 10), act('2026-12-13', 8, { sport: 'trail' }), act('2026-12-14', 9, { durationSec: 0 })];
    expect(withProgress([goal({ unit: 'm D+' })], a)[0].currentValue).toBe(600);
    expect(withProgress([goal({ unit: 'heures' })], a)[0].currentValue).toBe(1.5);
    expect(withProgress([goal({ unit: 'séances' })], a)[0].currentValue).toBe(2);
    expect(withProgress([goal({ category: 'volume' })], a)[0].currentValue).toBe(27); // volume : tous sports
  });
  it('une course ne s’additionne pas ; sans date de création, la valeur enregistrée reste', () => {
    expect(withProgress([goal({ category: 'competition', unit: 'km', currentValue: 0 })], [act('2026-12-12', 42)])[0].currentValue).toBe(0);
    expect(withProgress([goal({ id: 'demo_goal_2', currentValue: 3840 })], [act('2026-12-12', 42)])[0].currentValue).toBe(3840);
  });
});
