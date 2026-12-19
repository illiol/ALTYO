-- ALTYO v4.8 : traces Strava récupérées en arrière-plan par le webhook, en attente de la synchro de l'appli
create table if not exists public.strava_inbox (
  user_id uuid not null references auth.users(id) on delete cascade,
  strava_id bigint not null,
  start_date timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, strava_id)
);
-- Lue et écrite uniquement par les Edge Functions (clé service_role) : RLS active, aucune règle pour les utilisateurs
alter table public.strava_inbox enable row level security;
