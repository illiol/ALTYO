// @vitest-environment jsdom
// Lot 1.3 : 100 activités, Strava simulé avec une limite de requêtes par fenêtre de 15 min (60 ici pour forcer l'arrêt).
// Le serveur simulé reprend la logique de supabase/functions/strava-sync (curseur, pages de 30, 10 activités par appel).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processStravaBatch, StravaSummary } from '../../supabase/functions/_shared/strava';

const strava = { requests: 0, limit: 100, cursor: 0 };
const ALL: StravaSummary[] = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  name: `Sortie ${i + 1}`,
  start_date: new Date(Date.UTC(2026, 8, 1) + i * 86400000).toISOString(),
  sport_type: i % 7 === 6 ? 'Workout' : 'Run',
  start_latlng: i % 7 === 6 ? [] : [44, 6] // 1 sur 7 sans GPS (salle)
}));

async function stravaSyncFunction() {
  if (++strava.requests > strava.limit) return { error: { message: 'Limite Strava atteinte, réessayez dans 15 minutes' } };
  const list = ALL.filter((a) => Date.parse(a.start_date) > strava.cursor).slice(0, 30);
  const r = await processStravaBatch(
    list,
    async (id) => {
      if (++strava.requests > strava.limit) return { status: 429, json: async () => ({}) };
      const lat0 = 44 + id / 100;
      return { status: 200, json: async () => ({ latlng: { data: [[lat0, 6], [lat0 + 0.01, 6], [lat0 + 0.02, 6]] }, time: { data: [0, 300, 600] } }) };
    },
    10
  );
  if (r.lastProcessed) strava.cursor = Date.parse(r.lastProcessed);
  return { data: { ...r, more: r.processed < list.length || list.length === 30 } };
}

vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: { functions: { invoke: vi.fn(() => stravaSyncFunction()) } }
}));

const { fetchNewStravaActivities } = await import('../lib/cloudServices');
const { mergeActivities } = await import('../lib/dedup');

describe('Import Strava robuste (lot 1.3)', () => {
  beforeEach(() => Object.assign(strava, { requests: 0, cursor: 0, limit: 60 }));

  it('100 activités : arrêt sur la limite sans rien perdre, reprise au bon endroit, aucun doublon', async () => {
    const first = await fetchNewStravaActivities('u1');
    expect(first.stopped).toMatch(/Limite/);
    expect(first.activities.length).toBeGreaterThan(30);
    expect(first.activities.length).toBeLessThan(86);

    strava.requests = 0; // 15 minutes plus tard : nouvelle fenêtre
    const second = await fetchNewStravaActivities('u1');
    expect(second.stopped).toBeUndefined();

    const merged = mergeActivities(mergeActivities([], first.activities).activities, second.activities);
    const withGps = ALL.filter((a) => a.start_latlng?.length).length; // 86
    expect(merged.activities).toHaveLength(withGps);
    expect(merged.duplicates).toBe(0);
    expect(new Set(merged.activities.map((a) => a.title)).size).toBe(withGps);
  });

  it('erreur réseau en cours de route : les lots déjà reçus sont rendus', async () => {
    strava.limit = 12; // 1re page OK (1 liste + 10 flux), la 2e échoue dès l'appel de liste
    const r = await fetchNewStravaActivities('u1');
    expect(r.activities.length).toBeGreaterThan(0);
    expect(r.stopped).toBeTruthy();
  });
});
