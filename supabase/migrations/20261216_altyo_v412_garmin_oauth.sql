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

-- Supabase n'accorde plus automatiquement les droits aux nouvelles tables : la clé service_role (Edge Functions) doit les recevoir explicitement
grant select, insert, update, delete on table public.oauth_states to service_role;
