import { expect, it } from 'vitest';
import { doseOf, nextDose } from '../domain/strengthProgress';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseList } from '../components/ExerciseList';
import type { PlannedSession } from '../types/altyo';

const LINE = 'Squat bulgare : 3 x 8 par jambe';
const now = { id: 'n', date: '2026-12-29' } as PlannedSession;
const past = (reps: number, kg?: number, o: Partial<PlannedSession> = {}) => [{ id: 'p', date: '2026-12-22', sets: { 'squat-bulgare': { reps, kg } }, ...o } as PlannedSession];
const aim = (s: PlannedSession[], tired = false) => nextDose(LINE, now, s, tired)?.aim;

it('lit la dose', () => {
  expect(doseOf(LINE)).toEqual({ reps: 8, unit: 'rép.' });
  expect(doseOf('Gainage planche : 3 x 40 s')).toEqual({ reps: 40, unit: 's' });
  expect(doseOf('Auto-massage : 5 min')).toBeNull();
});
it('monte les répétitions, puis la charge', () => {
  expect(aim(past(8, 20))).toEqual({ reps: 9, kg: 20 });
  expect(aim(past(10, 20))).toEqual({ reps: 8, kg: 21 });
  expect(aim(past(10, 60))).toEqual({ reps: 8, kg: 63 });
  expect(aim(past(6, 20))).toEqual({ reps: 8, kg: 20 });
  expect(nextDose(LINE, now, past(12), false)!.why).toMatch(/plus dur/);
});
it('baisse après une douleur ou un échec, tient quand c’est dur ou que la forme est basse', () => {
  expect(aim(past(10, 20, { pain: true }))).toEqual({ reps: 8, kg: 16 });
  expect(aim(past(10, 20, { feedback: 'failed' }))).toEqual({ reps: 8, kg: 18 });
  expect(aim(past(9, 20, { feedback: 'hard' }))).toEqual({ reps: 9, kg: 20 });
  expect(aim(past(9, 20), true)).toEqual({ reps: 8, kg: 20 });
});
it('jamais noté, ou noté plus tard : rien', () => {
  expect(aim([])).toBeUndefined();
  expect(aim([{ ...past(8, 20)[0], date: '2027-01-02' }])).toBeUndefined();
});
it('à l’écran : l’objectif, la raison et la dernière fois, déjà remplis', () => {
  const html = renderToStaticMarkup(createElement(ExerciseList, { exercises: [LINE], session: now, log: { sessions: past(8, 20), tired: false, onLog: () => {} } }));
  expect(html).toMatch(/Vise 9 rép\. à 20 kg par série/); expect(html).toContain('La dernière fois'); expect(html).toMatch(/value="9"/);
});
