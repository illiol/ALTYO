-- ALTYO v4.13 : séances Garmin reçues par le webhook (PUSH « activityDetails »), en attente de la synchro de l'appli
create table if not exists public.garmin_inbox (
  user_id uuid not null references auth.users(id) on delete cascade,
  summary_id text not null,
  start_date timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, summary_id)
);
-- Lue et écrite uniquement par les Edge Functions (clé service_role) : RLS active, aucune règle pour les utilisateurs
alter table public.garmin_inbox enable row level security;

-- Supabase n'accorde plus automatiquement les droits aux nouvelles tables : la clé service_role (Edge Functions) doit les recevoir explicitement
grant select, insert, update, delete on table public.garmin_inbox to service_role;
