// @vitest-environment jsdom
// Ce qui part réellement vers le Coach Gemini : la mémoire active y figure, rien d'identifiant, pas la trace GPS.
import { describe, it, expect, vi } from 'vitest';

const sent = vi.hoisted(() => ({ name: '', body: null as any }));
vi.mock('../lib/supabase', () => ({
  isCloudConfigured: true,
  supabase: { functions: { invoke: async (name: string, opts: any) => { sent.name = name; sent.body = opts.body; return { data: { analysis: 'ok' }, error: null }; } } }
}));

const { explainProposalWithGemini } = await import('../lib/cloudServices');

describe('Explication Gemini d’une proposition d’adaptation', () => {
  it('envoie seulement le texte de la proposition (aucune action modifiable, aucun identifiant)', async () => {
    const rec: any = {
      id: 'r', userId: 'user-123', createdAt: '', style: 'analytique', summary: 's', status: 'pending',
      situation: 'Prochaine séance : Fractionné', rationale: 'HRV 40 ms (référence 60, -33 %)', consequences: 'de 60 à 42 min',
      proposedAction: { type: 'add_recovery', label: 'Transformer en récupération', targetSessionId: 's1' }
    };
    expect(await explainProposalWithGemini(rec)).toBe('ok');
    expect(sent.name).toBe('gemini-coach');
    expect(sent.body.proposal).toEqual({
      situation: 'Prochaine séance : Fractionné', label: 'Transformer en récupération',
      rationale: 'HRV 40 ms (référence 60, -33 %)', consequences: 'de 60 à 42 min'
    });
    const wire = JSON.stringify(sent.body);
    expect(wire).not.toContain('user-123');
    expect(wire).not.toContain('targetSessionId');
  });
});

describe('Erreurs des fonctions serveur en clair', () => {
  it('fonction non déployée, session expirée, réseau, message du serveur', async () => {
    const { functionErrorMessage } = await import('../lib/cloudServices');
    expect(functionErrorMessage('gemini-chat', 404, undefined, 'FunctionsHttpError', 'x')).toBe('Fonction serveur « gemini-chat » introuvable : elle n’est pas déployée (supabase functions deploy gemini-chat).');
    expect(functionErrorMessage('gemini-chat', 401, undefined, 'FunctionsHttpError', 'x')).toBe('Session expirée : reconnecte-toi.');
    expect(functionErrorMessage('gemini-chat', undefined, undefined, 'FunctionsFetchError', 'Failed to send')).toBe('Serveur injoignable : vérifie la connexion internet.');
    expect(functionErrorMessage('gemini-chat', 429, 'Quota Gemini atteint', 'FunctionsHttpError', 'x')).toBe('Quota Gemini atteint');
  });
});
