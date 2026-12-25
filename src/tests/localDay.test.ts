import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildActivityFromPoints } from '../lib/gpxParser';
import { addMemory } from '../lib/coachMemory';
import { computeLoad } from '../domain/loadEngine';
import { hcSessionToActivity } from '../lib/healthConnect';

// 0 h 30 le 25 à Paris, soit 23 h 30 le 24 en temps universel : tout doit être daté du 25
const NOW = new Date('2026-12-24T23:30:00Z');
const tz = process.env.TZ;
beforeEach(() => { process.env.TZ = 'Europe/Paris'; vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); process.env.TZ = tz; });

const pts = (start: string) => [0, 1, 2].map((i) => ({ lat: 45 + i * 0.01, lon: 6, ele: 1000, time: new Date(Date.parse(start) + i * 600000).toISOString() }));

it('sortie partie à 0 h 15 : datée du jour, empreinte inchangée pour ne pas créer de doublon en ligne', () => {
  const a = buildActivityFromPoints(pts('2026-12-24T23:15:00Z'), 'Départ de nuit', 'u', 'trail', 'gpx');
  expect(a.date).toBe('2026-12-25');
  expect(a.hash.startsWith('2026-12-24_')).toBe(true);
});
it('Santé Connect : même règle', () => {
  expect(hcSessionToActivity({ id: '1', start: '2026-12-24T23:15:00Z', end: '2026-12-24T23:45:00Z', exerciseType: 56, origin: 'x', routeStatus: 'none' }, 'u', 'trail').date).toBe('2026-12-25');
});
it('mémoire du coach et charge du jour', () => {
  expect(addMemory([], 'autre' as never, 'test').items[0].createdAt).toBe('2026-12-25');
  const a = { ...buildActivityFromPoints(pts('2026-12-24T23:15:00Z'), 'x', 'u', 'trail', 'gpx'), trainingLoad: 50 };
  expect(computeLoad([a], undefined).weekLoad).toBe(50); // avant : la sortie du jour était « dans le futur », donc ignorée
});
