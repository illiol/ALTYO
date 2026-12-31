import { createClient } from '@supabase/supabase-js';
import { fetchWithin } from './fetchWithin';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// 30 s pour répondre, plus le temps d'envoyer un gros lot de traces à 10 Ko/s ; 5 min pour en recevoir un.
// Les fonctions serveur ont leur propre délai, posé à l'appel (cloudServices.ts).
export const patientFetch: typeof fetch = (input, init) =>
  String(input).includes('/functions/v1/') ? fetch(input, init) : fetchWithin(30_000 + (typeof init?.body === 'string' ? init.body.length / 10 : 0), input, init, fetch, 300_000);

export const supabase = isCloudConfigured
  ? // PKCE : la connexion Google revient dans l'appli par un lien com.altyo.outdoor://…?code=
    createClient(supabaseUrl, supabaseAnonKey, { auth: { flowType: 'pkce', detectSessionInUrl: false }, global: { fetch: patientFetch } })
  : null;
