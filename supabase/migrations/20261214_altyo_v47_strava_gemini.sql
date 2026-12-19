-- ALTYO v4.7 : import Strava côté serveur
alter table public.wearable_connections add column if not exists last_sync_at timestamptz;

-- Les jetons Strava/montres ne sont lus et écrits que par les Edge Functions (clé service_role).
-- L'appli n'en a jamais besoin : on retire l'accès direct des utilisateurs.
drop policy if exists "Users manage own wearable_connections" on public.wearable_connections;
