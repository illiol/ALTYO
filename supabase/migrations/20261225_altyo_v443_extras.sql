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
