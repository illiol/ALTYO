-- Retire 8 tables que ni l'appli ni les fonctions serveur n'utilisent (audit, S7).
-- À lancer seulement si tu es d'accord : une suppression ne s'annule pas. Tout ou rien : si une seule table contient une ligne, rien n'est
-- supprimé et le message dit laquelle. Aucune sortie, séance, profil ni réglage n'est touché.
begin;
do $$
declare
  t text;
  n bigint;
  unused constant text[] := array['race_waypoints', 'race_plans', 'altyo_goals', 'altyo_programs', 'altyo_tracks', 'altyo_wearable_connections', 'unified_activities', 'unified_daily_biometrics'];
begin
  foreach t in array unused loop
    if to_regclass('public.' || t) is not null then
      execute format('lock table public.%I in access exclusive mode', t); -- rien ne peut s'y ajouter entre le comptage et la suppression
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'Rien n''a été supprimé : la table % contient % ligne(s).', t, n; end if;
    end if;
  end loop;
  -- Seul lien vers ces tables : le programme d'une séance. La colonne reste, l'appli range le programme ailleurs.
  alter table public.altyo_sessions drop constraint if exists altyo_sessions_program_id_fkey;
  foreach t in array unused loop
    execute format('drop table if exists public.%I', t); -- sans « cascade » : si autre chose en dépend, la base refuse et rien ne change
  end loop;
end $$;
commit;
notify pgrst, 'reload schema';
