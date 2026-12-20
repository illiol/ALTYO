import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);
/** Nom du serveur, pour l'écran Diagnostic (jamais la clé). */
export const supabaseHost = (() => { try { return supabaseUrl ? new URL(supabaseUrl).host : ''; } catch { return 'adresse invalide'; } })();

export const supabase = isCloudConfigured
  ? // PKCE : la connexion Google revient dans l'appli par un lien com.altyo.outdoor://…?code=
    createClient(supabaseUrl, supabaseAnonKey, { auth: { flowType: 'pkce', detectSessionInUrl: false } })
  : null;
