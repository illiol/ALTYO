CREATE OR REPLACE FUNCTION public.altyo_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.race_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id uuid NULL,
  track_id uuid NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  distance_m double precision NOT NULL DEFAULT 0 CHECK (distance_m >= 0),
  elevation_gain_m double precision NOT NULL DEFAULT 0 CHECK (elevation_gain_m >= 0),
  elevation_loss_m double precision NOT NULL DEFAULT 0 CHECK (elevation_loss_m >= 0),
  elevation_source text NULL,
  target_duration_s integer NULL CHECK (target_duration_s IS NULL OR target_duration_s > 0),
  start_time_utc timestamptz NULL,
  pacing_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  local_updated_at timestamptz NOT NULL DEFAULT now(),
  sync_status text NOT NULL DEFAULT 'synced'
    CHECK (sync_status IN ('synced', 'pending_upsert', 'pending_delete', 'conflict')),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_race_plans_user_updated ON public.race_plans (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_race_plans_sync_status ON public.race_plans (user_id, sync_status) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_race_plans_user_track_active ON public.race_plans (user_id, track_id)
  WHERE deleted_at IS NULL AND track_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.race_waypoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  race_plan_id uuid NOT NULL REFERENCES public.race_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  waypoint_type text NOT NULL CHECK (waypoint_type IN ('aid_station', 'water', 'cutoff', 'hazard', 'summit')),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  distance_from_start_m double precision NOT NULL CHECK (distance_from_start_m >= 0),
  elevation_m double precision NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  short_name varchar(15) NULL,
  description text NULL,
  stop_duration_s integer NOT NULL DEFAULT 0 CHECK (stop_duration_s >= 0),
  eta_utc timestamptz NULL,
  cutoff_time_utc timestamptz NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  local_updated_at timestamptz NOT NULL DEFAULT now(),
  sync_status text NOT NULL DEFAULT 'synced'
    CHECK (sync_status IN ('synced', 'pending_upsert', 'pending_delete', 'conflict')),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_race_waypoints_plan_dist ON public.race_waypoints (race_plan_id, distance_from_start_m ASC, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_race_waypoints_user_sync ON public.race_waypoints (user_id, sync_status);

DROP TRIGGER IF EXISTS trg_race_plans_updated_at ON public.race_plans;
CREATE TRIGGER trg_race_plans_updated_at BEFORE UPDATE ON public.race_plans
  FOR EACH ROW EXECUTE FUNCTION public.altyo_set_updated_at();

DROP TRIGGER IF EXISTS trg_race_waypoints_updated_at ON public.race_waypoints;
CREATE TRIGGER trg_race_waypoints_updated_at BEFORE UPDATE ON public.race_waypoints
  FOR EACH ROW EXECUTE FUNCTION public.altyo_set_updated_at();

ALTER TABLE public.race_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_waypoints ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'race_plans' AND policyname = 'race_plans_owner_all') THEN
    CREATE POLICY race_plans_owner_all ON public.race_plans FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'race_waypoints' AND policyname = 'race_waypoints_owner_all') THEN
    CREATE POLICY race_waypoints_owner_all ON public.race_waypoints FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;