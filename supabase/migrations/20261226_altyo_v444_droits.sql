-- ALTYO v4.44 : droits des comptes connectés sur leurs propres lignes. Supabase ne les accorde plus tout seul aux nouvelles tables :
-- sans eux, aucune sortie, séance ni profil n'arrivait en ligne. Les règles « Isolate … » limitent toujours chacun à ses lignes.
-- Rien pour « anon » (appli sans connexion). Sans risque si rejoué ; ne modifie ni ne supprime aucune donnée.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.altyo_profiles, public.altyo_activities, public.altyo_sessions to authenticated;

-- migration 20261218, jamais passée sur le projet en ligne
alter table public.altyo_activities add column if not exists extra jsonb;

-- l'API relit les tables tout de suite
notify pgrst, 'reload schema';
