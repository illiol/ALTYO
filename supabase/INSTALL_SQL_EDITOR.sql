-- ALTYO v4.8 — installation complète de la base, à coller en UNE fois dans Supabase → SQL Editor → Run
-- (regroupe les 4 fichiers de supabase/migrations, dans l'ordre ; peut être relancé sans risque)

-- ===== migrations/20261211_wearables_sync.sql =====
-- Migration v4.2 conservée pour compatibilité ascendante
create table if not exists public.altyo_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  distance_km numeric,
  elevation_gain_m integer,
  max_ele_m integer,
  gpx_data jsonb,
  created_at timestamptz default now()
);

alter table public.altyo_tracks enable row level security;

do $$ begin
  create policy "Users manage own tracks"
    on public.altyo_tracks
    for all
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
exception when duplicate_object then null;
end $$;

-- ===== migrations/20261212_altyo_v43_multisport.sql =====
-- Migration ALTYO v4.3 : Plateforme multi-utilisateurs de coaching multisport
create table if not exists public.altyo_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  primary_sport text default 'running',
  level text default 'intermediaire',
  weekly_hours_target numeric default 5,
  max_hr integer,
  resting_hr integer,
  vma_kmh numeric,
  ftp_watts integer,
  coach_style text default 'analytique',
  physical_limitations text,
  equipment text,
  updated_at timestamptz default now()
);

create table if not exists public.altyo_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  sport text not null,
  goal_date date not null,
  days_per_week integer not null,
  weekly_hours numeric not null,
  limitations text,
  equipment text,
  created_at timestamptz default now()
);

create table if not exists public.altyo_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid references public.altyo_programs(id) on delete set null,
  session_date date not null,
  sport text not null,
  title text not null,
  session_type text,
  phase text,
  target_duration_min integer,
  target_distance_km numeric,
  intensity_zone text,
  target_load integer,
  status text default 'planned',
  completed_activity_id uuid
);

create table if not exists public.altyo_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  sport text not null,
  activity_date date not null,
  duration_sec integer not null,
  distance_km numeric not null,
  elevation_gain_m integer default 0,
  elevation_loss_m integer default 0,
  max_ele_m integer,
  min_ele_m integer,
  avg_speed_kmh numeric,
  avg_hr integer,
  avg_power integer,
  training_load integer,
  source text not null,
  track_hash text not null,
  points jsonb,
  splits jsonb,
  created_at timestamptz default now(),
  unique (user_id, track_hash)
);

create table if not exists public.altyo_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  sport text not null,
  title text not null,
  target_value numeric not null,
  current_value numeric default 0,
  unit text not null,
  deadline date,
  completed boolean default false
);

create table if not exists public.altyo_wearable_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  access_token_encrypted text,
  refresh_token_encrypted text,
  expires_at timestamptz,
  last_sync_at timestamptz,
  status text default 'disconnected',
  unique (user_id, provider)
);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'altyo_profiles',
    'altyo_programs',
    'altyo_sessions',
    'altyo_activities',
    'altyo_goals',
    'altyo_wearable_connections'
  ] loop
    execute format('alter table public.%I enable row level security;', tbl);
    begin
      execute format(
        'create policy "Isolate %I by user" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id);',
        tbl,
        tbl
      );
    exception when undefined_column then
      -- altyo_profiles uses id = auth.uid()
      begin
        execute format(
          'create policy "Isolate %I by id" on public.%I for all using (auth.uid() = id) with check (auth.uid() = id);',
          tbl,
          tbl
        );
      exception when duplicate_object then null; -- script relancé
      end;
    when duplicate_object then null;
    end;
  end loop;
end $$;

-- ===== migrations/20261213_wearables_multi_provider.sql =====
-- Supabase Multi-Provider Wearables & Strava Schema
create table if not exists public.wearable_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_user_id text,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  scopes text[],
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider)
);

create table if not exists public.unified_activities (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_activity_id text not null,
  sport_type text not null,
  name text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  duration_seconds integer not null,
  moving_time_seconds integer,
  distance_meters double precision,
  elevation_gain_meters double precision,
  calories_kcal integer,
  avg_heart_rate_bpm double precision,
  max_heart_rate_bpm double precision,
  avg_power_watts double precision,
  avg_cadence double precision,
  avg_speed_mps double precision,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  unique(user_id, provider, provider_activity_id)
);

create table if not exists public.unified_daily_biometrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  date date not null,
  resting_heart_rate_bpm double precision,
  hrv_rmssd_ms double precision,
  sleep_duration_seconds integer,
  sleep_score integer,
  recovery_or_readiness_score integer,
  steps integer,
  spo2_percent double precision,
  stress_level double precision,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  unique(user_id, provider, date)
);

alter table public.wearable_connections enable row level security;
alter table public.unified_activities enable row level security;
alter table public.unified_daily_biometrics enable row level security;

drop policy if exists "Users manage own wearable_connections" on public.wearable_connections;
create policy "Users manage own wearable_connections" on public.wearable_connections
  for all using (auth.uid() = user_id);
drop policy if exists "Users view own unified_activities" on public.unified_activities;
create policy "Users view own unified_activities" on public.unified_activities
  for all using (auth.uid() = user_id);
drop policy if exists "Users view own unified_daily_biometrics" on public.unified_daily_biometrics;
create policy "Users view own unified_daily_biometrics" on public.unified_daily_biometrics
  for all using (auth.uid() = user_id);

-- ===== migrations/20261214_altyo_v47_strava_gemini.sql =====
-- ALTYO v4.7 : import Strava côté serveur
alter table public.wearable_connections add column if not exists last_sync_at timestamptz;

-- Les jetons Strava/montres ne sont lus et écrits que par les Edge Functions (clé service_role).
-- L'appli n'en a jamais besoin : on retire l'accès direct des utilisateurs.
drop policy if exists "Users manage own wearable_connections" on public.wearable_connections;

-- ===== migrations/20261215_altyo_v48_strava_inbox.sql =====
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

-- ===== migrations/20261216_altyo_v412_garmin_oauth.sql =====
-- ALTYO v4.12 : connexion Garmin (OAuth2 PKCE) — états de connexion à usage unique
create table if not exists public.oauth_states (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
-- Lue et écrite uniquement par l'Edge Function wearables-oauth (clé service_role) : RLS active, aucune règle pour les utilisateurs
alter table public.oauth_states enable row level security;

-- ===== migrations/20261217_altyo_v413_garmin_inbox.sql =====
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

-- ===== droits service_role des tables Garmin =====
-- Supabase n'accorde plus automatiquement les droits aux nouvelles tables : la clé service_role (Edge Functions) doit les recevoir explicitement
grant select, insert, update, delete on table public.oauth_states to service_role;
grant select, insert, update, delete on table public.garmin_inbox to service_role;

-- droits de la clé service_role (Edge Functions) sur toutes les tables du schéma public, présentes et futures
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

-- ===== migrations/20261218_altyo_v414_activity_extra.sql =====
alter table public.altyo_activities add column if not exists extra jsonb;

-- ===== migrations/20261225_altyo_v443_extras.sql =====
-- ALTYO v4.43 : ce que le compte en ligne ne gardait pas (objectifs, programmes, parcours, points marqués, matériel), un document
-- par compte, et le détail des séances prévues. Ni le journal bien-être ni la mémoire du coach : ils restent sur le téléphone.
-- Sans risque si rejoué.
create table if not exists public.altyo_extras (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null
);
alter table public.altyo_extras enable row level security;
do $$ begin
  create policy "Isolate altyo_extras by user" on public.altyo_extras for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; -- script relancé
end $$;
grant select, insert, update, delete on table public.altyo_extras to authenticated, service_role;

alter table public.altyo_sessions add column if not exists extra jsonb;

-- ===== migrations/20261226_altyo_v444_droits.sql =====
-- ALTYO v4.44 : droits des comptes connectés sur leurs propres lignes. Supabase ne les accorde plus tout seul aux nouvelles tables :
-- sans eux, aucune sortie, séance ni profil n'arrivait en ligne. Les règles « Isolate … » limitent toujours chacun à ses lignes.
-- Rien pour « anon » (appli sans connexion). Sans risque si rejoué ; ne modifie ni ne supprime aucune donnée.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.altyo_profiles, public.altyo_activities, public.altyo_sessions to authenticated;

-- migration 20261218, jamais passée sur le projet en ligne
alter table public.altyo_activities add column if not exists extra jsonb;

-- l'API relit les tables tout de suite
notify pgrst, 'reload schema';
