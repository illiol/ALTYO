import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { errorText } from '../lib/errorText';
import { functionErrorMessage } from '../lib/cloudServices';

describe('messages d’erreur en français', () => {
  it.each([
    [{ message: 'Invalid login credentials', code: 'invalid_credentials' }, /mot de passe incorrect/],
    [new TypeError('Failed to fetch'), /vérifie la connexion/],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, /vérifie la connexion/],
    [{ message: 'Email not confirmed' }, /lien reçu par e-mail/],
    [{ message: 'User already registered' }, /mode Connexion/],
    [{ message: 'Password should be at least 6 characters.' }, /trop faible/],
    [{ message: 'For security purposes, you can only request this after 30 seconds.' }, /attends quelques minutes/],
    [{ message: 'JWT expired' }, /reconnecte-toi/],
    [{ code: 'access_denied', message: 'The user denied the request' }, /^Connexion annulée/],
    [{ message: 'Edge Function returned a non-2xx status code' }, /serveur a répondu par une erreur/],
    [{ name: 'QuotaExceededError', message: 'The quota has been exceeded.' }, /appareil plein/]
  ])('%o', (e, want) => { expect(errorText(e)).toMatch(want); });
  it('un message d’ALTYO passe tel quel ; un texte inconnu garde son détail', () => {
    for (const m of ['Limite Strava atteinte, réessaie dans 15 minutes', 'Carte indisponible.', 'Import arrêté.', 'code manquant', 'Quota Gemini atteint : réessaie demain.']) expect(errorText(new Error(m))).toBe(m);
    expect(errorText(new Error('Weird thing happened'))).toBe('Erreur inattendue (détail technique : Weird thing happened). Réessaie.');
    expect(errorText(undefined)).toBe('Erreur inattendue. Réessaie.');
  });
  it('fonction serveur : la cause en français, avec le code', () => {
    expect(functionErrorMessage('strava-sync', 500, undefined, 'FunctionsHttpError', 'Edge Function returned a non-2xx status code')).toBe('Le serveur a répondu par une erreur (500). Réessaie dans quelques minutes.');
    expect(functionErrorMessage('strava-oauth', 400, 'Authorization Error', 'FunctionsHttpError', 'x')).toMatch(/^Erreur inattendue/);
  });
  it('tous les messages levés par ALTYO sont reconnus comme français', () => {
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name) ? [`${d}/${f.name}`] : []));
    const read = (dir: string, re: RegExp) => files(dir).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(re)].map((m) => m[2]));
    const thrown = [...read('src', /new Error\((['"`])((?:(?!\1).)+)\1/g), ...read('supabase/functions', /(?:new Error\(|\berror: )(['"`])((?:(?!\1).)+)\1/g)];
    const internal = /^(HTTP \$|STRAVA_TOKEN_EXPIRED|GARMIN_TOKEN_EXPIRED|method|forbidden|\$\{what\})/; // jamais affichés
    expect(thrown.length).toBeGreaterThan(40);
    expect(thrown.filter((m) => !internal.test(m) && errorText(m) !== m)).toEqual([]);
  });
});
