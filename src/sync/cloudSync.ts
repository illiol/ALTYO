import { clearPending, loadPending, markPending, pendingCount, restorePending } from './pendingQueue';
import { supabase, isCloudConfigured } from '../lib/supabase';
import {
  ActivityRecord,
  AthleteProfile,
  GoalItem,
  PlannedSession,
  TrainingProgram
} from '../types/altyo';

export interface CloudWorkspaceSnapshot {
  profile?: Partial<AthleteProfile>;
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  programs: TrainingProgram[];
  goals: GoalItem[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// supabase-js ne lève pas d'exception : il renvoie { error }. Sans ce contrôle, les échecs passaient inaperçus.
function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} : ${res.error.message}`);
}

export function canSyncCloud(profile: AthleteProfile): boolean {
  return Boolean(isCloudConfigured && supabase && !profile.isDemo && !profile.id.startsWith('local_'));
}

/** true : le serveur a bien reçu le profil. */
export async function syncProfileToCloud(profile: AthleteProfile): Promise<boolean> {
  if (!canSyncCloud(profile) || !supabase) return false;
  try {
    const res = await supabase.from('altyo_profiles').upsert({
      id: profile.id,
      email: profile.email,
      full_name: profile.fullName,
      primary_sport: profile.primarySport,
      level: profile.level,
      weekly_hours_target: profile.weeklyHoursSet ? profile.weeklyHoursTarget : 0,
      max_hr: profile.maxHr ?? null,
      resting_hr: profile.restingHr ?? null,
      vma_kmh: profile.vmaKmh ?? null,
      ftp_watts: profile.ftpWatts ?? null,
      coach_style: profile.coachStyle,
      physical_limitations: profile.physicalLimitations ?? null,
      equipment: profile.equipment ?? null,
      updated_at: new Date().toISOString()
    });
    check(res, 'Synchro profil');
    return true;
  } catch (e) {
    console.warn(e); // hors-ligne : le profil reste marqué à envoyer
    return false;
  }
}

/** Ligne du serveur → profil : une colonne vide est ignorée, elle n'efface pas la valeur du téléphone. */
export function profileFromRow(row: Record<string, any>): Partial<AthleteProfile> {
  const hours = Number(row.weekly_hours_target);
  const all = {
    fullName: row.full_name, primarySport: row.primary_sport, level: row.level, coachStyle: row.coach_style,
    maxHr: row.max_hr, restingHr: row.resting_hr, vmaKmh: row.vma_kmh && Number(row.vma_kmh), ftpWatts: row.ftp_watts,
    // shortcut: 5 et 6 h sont les valeurs que le code écrivait d'office, donc ignorées ; à revoir quand le serveur saura si l'utilisateur a choisi
    ...(hours > 0 && hours !== 5 && hours !== 6 ? { weeklyHoursTarget: hours, weeklyHoursSet: true } : {})
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v != null && v !== ''));
}

const EXTRA_KEYS = ['maxHr', 'avgCadence', 'calories', 'trainingEffect', 'anaerobicTrainingEffect', 'avgPaceMinPerKm', 'startTime', 'dateGiven', 'skiPhases', 'gearId'] as const;

/** Champs sans colonne dédiée, gardés dans la colonne jsonb `extra` (seulement ceux qui existent : rien n'est inventé). */
function activityExtra(a: ActivityRecord): Record<string, unknown> {
  return Object.fromEntries(EXTRA_KEYS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
}

/** `obsoleteHashes` : doublons remplacés par une trace plus dense, supprimés seulement si l'envoi a réussi. */
export async function pushActivitiesToCloud(
  profile: AthleteProfile,
  activities: ActivityRecord[],
  obsoleteHashes: string[] = []
): Promise<void> {
  if (!canSyncCloud(profile) || !supabase || (activities.length === 0 && obsoleteHashes.length === 0)) return;
  // Marqués « à envoyer » avant l'envoi, retirés seulement s'il réussit (file rejouée au démarrage et au retour du réseau)
  markPending(profile.id, { activities: activities.map((a) => a.id), obsoleteHashes });
  clearPending(profile.id, { obsoleteHashes: activities.map((a) => a.hash) }); // supprimée puis réimportée : plus rien à supprimer
  try {
    const rows = activities.map((a) => ({
      user_id: profile.id,
      title: a.title,
      sport: a.sport,
      activity_date: a.date,
      duration_sec: a.durationSec,
      distance_km: a.distanceKm,
      elevation_gain_m: a.elevationGainM,
      elevation_loss_m: a.elevationLossM,
      max_ele_m: a.maxEleM,
      min_ele_m: a.minEleM,
      avg_speed_kmh: a.avgSpeedKmh,
      avg_hr: a.avgHr ?? null,
      avg_power: a.avgPower ?? null,
      training_load: a.trainingLoad,
      source: a.source,
      track_hash: a.hash,
      points: a.points,
      splits: a.splits,
      extra: activityExtra(a)
    }));
    let res = rows.length ? await supabase.from('altyo_activities').upsert(rows, { onConflict: 'user_id,track_hash' }) : { error: null };
    if (res.error && /extra/i.test(res.error.message)) {
      // Migration 20261218 pas encore exécutée : on envoie sans la colonne plutôt que de perdre toute la synchro
      res = await supabase.from('altyo_activities').upsert(rows.map(({ extra, ...r }) => r), { onConflict: 'user_id,track_hash' });
    }
    check(res, 'Synchro activités');
    const stale = obsoleteHashes.filter((h) => !activities.some((a) => a.hash === h));
    if (stale.length) {
      check(
        await supabase.from('altyo_activities').delete().eq('user_id', profile.id).in('track_hash', stale),
        'Suppression doublons'
      );
    }
    clearPending(profile.id, { activities: activities.map((a) => a.id), obsoleteHashes });
  } catch (e) {
    console.warn(e); // hors-ligne : les données restent en local et dans la file d'attente
  }
}

export async function pushSessionsToCloud(profile: AthleteProfile, sessions: PlannedSession[]): Promise<void> {
  if (!canSyncCloud(profile) || !supabase || sessions.length === 0) return;
  try {
    // Les séances créées avant la v4.7 (id « sess_… ») restent locales : la base exige un UUID
    const ids = sessions.filter((s) => UUID_RE.test(s.id)).map((s) => s.id);
    markPending(profile.id, { sessions: ids });
    const rows = sessions.filter((s) => UUID_RE.test(s.id)).map((s) => ({
      id: s.id,
      user_id: profile.id,
      session_date: s.date,
      sport: s.sport,
      title: s.title,
      session_type: s.sessionType,
      phase: s.phase,
      target_duration_min: s.targetDurationMin,
      target_distance_km: s.targetDistanceKm ?? null,
      intensity_zone: s.intensityZone,
      target_load: s.targetLoad,
      status: s.status,
      extra: { description: s.description, exercises: s.exercises, startTime: s.startTime, programId: s.programId, completedActivityId: s.completedActivityId }
    }));
    let res = rows.length ? await supabase.from('altyo_sessions').upsert(rows) : { error: null };
    // Migration 20261225 pas encore exécutée : la séance part sans son détail plutôt que pas du tout
    if (res.error && /extra/i.test(res.error.message)) res = await supabase.from('altyo_sessions').upsert(rows.map(({ extra, ...r }) => r));
    check(res, 'Synchro séances');
    clearPending(profile.id, { sessions: ids });
  } catch (e) {
    console.warn(e); // hors-ligne : les données restent en local et dans la file d'attente
  }
}

/** Supprime des séances du compte en ligne ; en cas d'échec, elles restent dans la file. */
export async function deleteSessionsFromCloud(profile: AthleteProfile, ids: string[]): Promise<void> {
  const uuids = ids.filter((id) => UUID_RE.test(id));
  if (!canSyncCloud(profile) || !supabase || !uuids.length) return;
  markPending(profile.id, { deletedSessions: uuids });
  clearPending(profile.id, { sessions: uuids });
  try {
    check(await supabase.from('altyo_sessions').delete().eq('user_id', profile.id).in('id', uuids), 'Suppression séances');
    clearPending(profile.id, { deletedSessions: uuids });
  } catch (e) { console.warn(e); }
}

/**
 * Rejoue la file d'attente : renvoie la version actuelle de chaque élément encore « à envoyer ». Un élément supprimé
 * entre-temps sort de la file. Renvoie le nombre d'éléments qui restent à envoyer (0 : tout est parti).
 */
export async function flushPendingToCloud(profile: AthleteProfile, ws: { activities: ActivityRecord[]; sessions: PlannedSession[] }): Promise<number> {
  if (!canSyncCloud(profile) || !supabase) return pendingCount(profile.id);
  await restorePending(profile.id);
  const p = loadPending(profile.id);
  const acts = ws.activities.filter((a) => p.activities.includes(a.id));
  const sess = ws.sessions.filter((s) => p.sessions.includes(s.id));
  clearPending(profile.id, { activities: p.activities.filter((id) => !acts.some((a) => a.id === id)), sessions: p.sessions.filter((id) => !sess.some((s) => s.id === id)) });
  if (acts.length || p.obsoleteHashes.length) await pushActivitiesToCloud(profile, acts, p.obsoleteHashes);
  if (sess.length) await pushSessionsToCloud(profile, sess);
  await deleteSessionsFromCloud(profile, p.deletedSessions);
  return pendingCount(profile.id);
}

export async function pullWorkspaceFromCloud(profile: AthleteProfile): Promise<CloudWorkspaceSnapshot | null> {
  if (!canSyncCloud(profile) || !supabase) return null;
  try {
    const [profRes, actRes, sessRes, goalRes] = await Promise.all([
      supabase.from('altyo_profiles').select('*').eq('id', profile.id).maybeSingle(),
      supabase.from('altyo_activities').select('*').eq('user_id', profile.id).order('activity_date', { ascending: false }),
      supabase.from('altyo_sessions').select('*').eq('user_id', profile.id).order('session_date', { ascending: true }),
      supabase.from('altyo_goals').select('*').eq('user_id', profile.id)
    ]);

    const mappedActivities: ActivityRecord[] = (actRes.data || []).map((row: any) => ({
      id: row.id,
      userId: row.user_id,
      title: row.title,
      sport: row.sport,
      date: row.activity_date,
      durationSec: Number(row.duration_sec || 0),
      distanceKm: Number(row.distance_km || 0),
      elevationGainM: Number(row.elevation_gain_m || 0),
      elevationLossM: Number(row.elevation_loss_m || 0),
      maxEleM: Number(row.max_ele_m || 0),
      minEleM: Number(row.min_ele_m || 0),
      avgSpeedKmh: Number(row.avg_speed_kmh || 0),
      avgHr: row.avg_hr ?? undefined,
      avgPower: row.avg_power ?? undefined,
      trainingLoad: Number(row.training_load || 0),
      source: row.source || 'gpx',
      hash: row.track_hash,
      points: Array.isArray(row.points) ? row.points : [],
      splits: Array.isArray(row.splits) ? row.splits : [],
      ...(row.extra && typeof row.extra === 'object' ? row.extra : {})
    }));

    const mappedSessions: PlannedSession[] = (sessRes.data || []).map((row: any) => ({
      id: row.id,
      userId: row.user_id,
      programId: row.program_id ?? undefined,
      date: row.session_date,
      sport: row.sport,
      title: row.title,
      sessionType: row.session_type || 'EF',
      phase: row.phase || 'developpement',
      targetDurationMin: Number(row.target_duration_min || 45),
      targetDistanceKm: row.target_distance_km ? Number(row.target_distance_km) : undefined,
      intensityZone: row.intensity_zone || 'Z2',
      targetLoad: Number(row.target_load || 40),
      status: row.status || 'planned',
      ...(row.extra && typeof row.extra === 'object' ? row.extra : {}),
      description: row.extra?.description ?? row.title // sans la migration 20261225, la consigne n'est pas connue
    }));

    const mappedGoals: GoalItem[] = (goalRes.data || []).map((row: any) => ({
      id: row.id,
      userId: row.user_id,
      category: row.category || 'volume',
      sport: row.sport,
      title: row.title,
      targetValue: Number(row.target_value || 0),
      currentValue: Number(row.current_value || 0),
      unit: row.unit || 'km',
      deadline: row.deadline || '',
      completed: Boolean(row.completed)
    }));

    const mappedProfile = profRes.data ? profileFromRow(profRes.data) : undefined;

    return {
      profile: mappedProfile,
      activities: mappedActivities,
      sessions: mappedSessions,
      programs: [],
      goals: mappedGoals
    };
  } catch {
    return null;
  }
}
