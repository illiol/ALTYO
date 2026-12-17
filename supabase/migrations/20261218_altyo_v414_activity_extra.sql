-- ALTYO v4.14 : champs d'activité que la table ne conservait pas (FC max, calories, effet d'entraînement, cadence, heure de départ,
-- phases de ski de randonnée corrigées). Avant : ils étaient perdus au rechargement depuis le cloud. Sans risque si rejoué.
alter table public.altyo_activities add column if not exists extra jsonb;
