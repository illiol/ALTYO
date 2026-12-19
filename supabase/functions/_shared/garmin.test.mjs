// node --experimental-strip-types --no-warnings supabase/functions/_shared/garmin.test.mjs
import assert from 'node:assert/strict';
import { appRedirect, buildAuthorizeUrl, codeChallenge, garminExpiry, randomToken } from './garmin.ts';

// Vecteur de test de la RFC 7636 (annexe B) : le code_challenge doit être exactement celui-ci
assert.equal(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');

// code_verifier : 43 à 128 caractères parmi A-Z a-z 0-9 - _ ; deux tirages différents
const v = randomToken(64);
assert.match(v, /^[A-Za-z0-9\-_]{43,128}$/);
assert.notEqual(v, randomToken(64));
assert.match(randomToken(32), /^[A-Za-z0-9\-_]{43}$/); // état de 43 caractères

// Adresse d'autorisation : tous les paramètres obligatoires de la spec Garmin, redirect_uri intacte
const redirectUri = 'https://exemple.supabase.co/functions/v1/wearables-oauth?provider=garmin';
const u = new URL(buildAuthorizeUrl({ clientId: 'cid', redirectUri, state: 'st', challenge: 'ch' }));
assert.equal(u.origin + u.pathname, 'https://connect.garmin.com/oauth2Confirm');
assert.equal(u.searchParams.get('response_type'), 'code');
assert.equal(u.searchParams.get('client_id'), 'cid');
assert.equal(u.searchParams.get('code_challenge'), 'ch');
assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
assert.equal(u.searchParams.get('redirect_uri'), redirectUri);
assert.equal(u.searchParams.get('state'), 'st');

// Retour dans l'appli et expiration (86 400 s moins 600 s de marge)
assert.equal(appRedirect('connected'), 'com.altyo.outdoor://oauth-callback?garmin=connected');
assert.equal(garminExpiry(86400, 0), new Date(85800 * 1000).toISOString());
assert.equal(garminExpiry(100, 0), new Date(0).toISOString());

console.log('garmin.test OK');
