// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { analysisState, factsHash, runAnalysis } from '../lib/analysisStore';
import type { SessionAnalysis, SessionFacts } from '../lib/sessionAnalysis';

const facts = { title: 'Sortie', sport: 'running', date: '2026-12-15', distanceKm: 18, durationMin: 100, elevGainM: 200, load: 120, missing: [] } as SessionFacts;
const ok: SessionAnalysis = { resume: 'Sortie régulière.', pointsForts: ['Allure stable.'], axes: [], recommandations: ['Garder ce rythme.'], comparaison: null };

describe('analysisStore', () => {
  beforeEach(() => localStorage.clear());
  it('met en cache une analyse réussie et la signale périmée si les faits changent', async () => {
    const h = factsHash(facts);
    expect(analysisState('a1', h).status).toBe('idle');
    await runAnalysis('a1', facts, 'analytique', async () => ok);
    expect(analysisState('a1', h)).toMatchObject({ status: 'ready', analysis: ok });
    expect(analysisState('a1', factsHash({ ...facts, distanceKm: 19 })).status).toBe('stale');
  });
  it('une erreur est conservée sans rien écrire en cache, puis on peut réessayer', async () => {
    const h = factsHash(facts);
    await runAnalysis('a2', facts, 'x', async () => { throw new Error('Quota atteint'); });
    expect(analysisState('a2', h)).toEqual({ status: 'error', error: 'Quota atteint' });
    expect(localStorage.getItem('altyo.analyses.v1')).toBeNull();
    await runAnalysis('a2', facts, 'x', async () => ok);
    expect(analysisState('a2', h).status).toBe('ready');
  });
  it('refuse une réponse mal formée', async () => {
    await runAnalysis('a3', facts, 'x', async () => ({ resume: '' }) as any);
    expect(analysisState('a3', factsHash(facts)).status).toBe('error');
  });
});
