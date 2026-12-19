// @vitest-environment jsdom
// Ce qui part réellement vers le Coach Gemini : la mémoire active y figure, rien d'identifiant, pas la trace GPS.
import { describe, it, expect, vi } from 'vitest';

const sent = vi.hoisted(() => ({ name: '', body: null as any }));
vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: { functions: { invoke: async (name: string, opts: any) => { sent.name = name; sent.body = opts.body; return { data: { analysis: 'ok' }, error: null }; } } }
}));

const { askGeminiCoach } = await import('../lib/cloudServices');

describe('Appel au Coach Gemini', () => {
  it('joint la mémoire fournie et ne contient pas la trace GPS ni de nom', async () => {
    const activity: any = { id: 'a', title: 'Sortie', sport: 'trail', distanceKm: 10, durationSec: 3600, elevationGainM: 100, elevationLossM: 100, minEleM: 1, maxEleM: 2, trainingLoad: 50, points: [{ lat: 45.123, lon: 6.456, ele: 1 }] };
    const r = await askGeminiCoach({
      activity, upcomingSessions: [], coachStyle: 'direct', memory: [{ kind: 'Blessure / douleur', text: 'mollet gauche' }]
    });
    expect(r).toBe('ok');
    expect(sent.name).toBe('gemini-coach');
    expect(sent.body.memory).toEqual([{ kind: 'Blessure / douleur', text: 'mollet gauche' }]);
    const wire = JSON.stringify(sent.body);
    expect(wire).not.toContain('45.123'); // pas de coordonnées
    expect(sent.body.activity.points).toBeUndefined();
  });

  it('sans mémoire : le champ est simplement absent (ancienne forme de l’appel)', async () => {
    await askGeminiCoach({ upcomingSessions: [], coachStyle: 'direct' });
    expect(sent.body.memory).toBeUndefined();
  });
});
