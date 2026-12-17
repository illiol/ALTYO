// Garmin Connect Developer Program : OAuth 2.0 PKCE (spécification « OAuth2.0 PKCE Specification » de Garmin).
// Fonctions pures, testées par garmin.test.mjs ; l'appel réseau est dans wearables-oauth et garminToken.
export const GARMIN_AUTHORIZE_URL = 'https://connect.garmin.com/oauth2Confirm';
export const GARMIN_TOKEN_URL = 'https://connectapi.garmin.com/di-oauth2-service/oauth/token';
export const GARMIN_API = 'https://apis.garmin.com/wellness-api/rest';
/** Retour dans l'appli (même schéma que Strava/Google) ; « garmin=… » sert à les distinguer. */
export const APP_REDIRECT = 'com.altyo.outdoor://oauth-callback';

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Chaîne aléatoire sûre : A-Z a-z 0-9 - _ (conforme au code_verifier de 43 à 128 caractères). */
export function randomToken(byteLength = 64): string {
  return b64url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

/** code_challenge = base64url(sha256(code_verifier)) */
export async function codeChallenge(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export function buildAuthorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: p.clientId,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    redirect_uri: p.redirectUri,
    state: p.state
  });
  return `${GARMIN_AUTHORIZE_URL}?${q}`;
}

export function appRedirect(result: 'connected' | 'denied' | 'expired' | 'failed'): string {
  return `${APP_REDIRECT}?garmin=${result}`;
}

/** Jeton d'accès valable 24 h (86 400 s) : on retire 600 s de marge, comme Garmin le recommande. */
export const garminExpiry = (expiresInSec: number, now = Date.now()) =>
  new Date(now + Math.max(0, expiresInSec - 600) * 1000).toISOString();
