import { describe, expect, it } from 'vitest';
import { mergeWorkspaces } from '../lib/mergeWorkspace';

const act = (id: string, startTime: string, distanceKm: number) =>
  ({ id, startTime, distanceKm, sport: 'running', points: [], hash: id }) as any;

describe('Passer un compte local en ligne', () => {
  it('ajoute ce qui manque, sans écraser ni dupliquer, et compte les ajouts', () => {
    const cloud = {
      profile: { id: 'cloud-1' },
      activities: [act('a1', '2026-12-01T08:00:00Z', 10)],
      sessions: [{ id: 's1' }],
      wellness: [{ date: '2026-12-19', fatigueScore: 2 }]
    };
    const local = {
      activities: [
        act('a1', '2026-12-01T08:00:00Z', 10), // même id
        act('x9', '2026-12-01T08:01:00Z', 10.2), // même sortie importée deux fois (autre id)
        act('a2', '2026-12-05T08:00:00Z', 12)
      ],
      sessions: [{ id: 's1' }, { id: 's2' }],
      wellness: [{ date: '2026-12-19', fatigueScore: 5 }, { date: '2026-12-18', fatigueScore: 3 }],
      gear: [{ id: 'g1' }]
    };
    const { merged, added } = mergeWorkspaces(cloud, local);
    expect(merged.profile).toBe(cloud.profile); // le profil en ligne n'est jamais remplacé
    expect(merged.activities.map((a: any) => a.id)).toEqual(['a1', 'a2']);
    expect(merged.sessions.map((s: any) => s.id)).toEqual(['s1', 's2']);
    expect(merged.wellness).toEqual([{ date: '2026-12-19', fatigueScore: 2 }, { date: '2026-12-18', fatigueScore: 3 }]); // l'en ligne l'emporte
    expect((merged as any).gear).toEqual([{ id: 'g1' }]);
    expect(added).toEqual({ activities: 1, sessions: 1, wellness: 1, gear: 1 });
  });

  it('rien à importer : espace inchangé, aucun ajout', () => {
    const cloud = { activities: [act('a1', '2026-12-01T08:00:00Z', 10)] };
    const { merged, added } = mergeWorkspaces(cloud, { activities: [act('a1', '2026-12-01T08:00:00Z', 10)] });
    expect(merged.activities).toBe(cloud.activities);
    expect(added).toEqual({});
  });
});
