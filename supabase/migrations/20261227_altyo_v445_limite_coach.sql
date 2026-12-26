-- ALTYO v4.45 : nombre de demandes au coach IA par compte et par jour (audit, S3).
-- Seules les fonctions serveur y touchent : ni l'appli ni un compte connecté ne peuvent lire ou remettre à zéro le compteur.
-- Sans risque si rejoué ; ne modifie ni ne supprime aucune donnée existante.
create table if not exists public.altyo_coach_calls (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  calls integer not null,
  primary key (user_id, day)
);
alter table public.altyo_coach_calls enable row level security; -- aucune règle : personne n'y accède par l'API
revoke all on table public.altyo_coach_calls from public, anon, authenticated;
grant select, insert, update, delete on table public.altyo_coach_calls to service_role;

-- Compte une demande et répond vrai, ou répond faux si le maximum du jour est atteint. Une seule instruction : pas de course entre deux demandes.
create or replace function public.altyo_coach_call(p_user uuid, p_max integer) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  delete from public.altyo_coach_calls where user_id = p_user and day < today;
  insert into public.altyo_coach_calls as c (user_id, day, calls) values (p_user, today, 1)
    on conflict (user_id, day) do update set calls = c.calls + 1 where c.calls < p_max;
  return found;
end $$;
revoke all on function public.altyo_coach_call(uuid, integer) from public, anon, authenticated;
grant execute on function public.altyo_coach_call(uuid, integer) to service_role;

notify pgrst, 'reload schema';
