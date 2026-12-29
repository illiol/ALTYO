import { markProfileDirty } from './profileQueue';
import { getLocal, setLocal } from '../lib/localStore';
import { errorText } from '../lib/errorText';
import { useSyncExternalStore } from 'react';
import { clearPending, loadPending, markPending, pendingCount, restorePending } from './pendingQueue';
import { noteVersions, readVersions, type RemoteVersions, type Versions } from './versions';
import { supabase, isCloudConfigured } from '../lib/supabase';
import {
  ActivityRecord,
  AthleteProfile,
  PlannedSession
} from '../types/altyo';

export interface CloudWorkspaceSnapshot extends RemoteVersions {
  profile?: Partial<AthleteProfile>;
  activities: ActivityRecord[];
  changed: ActivityRecord[]; // sorties que ce téléphone a, modifiées ailleurs : sans leur trace
  sessions: PlannedSession[];
  hashes: string[]; // empreintes de toutes les sorties en ligne ; `activities` ne contient que celles que ce téléphone n'avait pas
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// supabase-js ne lève pas d'exception : il renvoie { error }. Sans ce contrôle, les échecs passaient inaperçus.
function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} : ${res.error.message}`);
}

const BATCH = 10; // sorties par requête
/** Une sortie sans sa trace ni ses temps de passage. */
const LIGHT = 'id, user_id, title, sport, activity_date, duration_sec, distance_km, elevation_gain_m, elevation_loss_m, max_ele_m, min_ele_m, avg_speed_kmh, avg_hr, avg_power, training_load, source, track_hash, extra';
/** Dernier échec d'échange avec le compte en ligne, en clair ; vide si le dernier échange a réussi. Affiché dans Paramètres. */
let problem = '';
const listeners = new Set<() => void>();
const report = (p: string) => { problem = p; listeners.forEach((l) => l()); };
const fail = (e: unknown) => { console.warn(e); report(errorText(e)); };
/** Paramètres : ce qui attend encore d'être envoyé, et pourquoi. */
export function useCloudState(userId: string): { pending: number; problem: string } {
  const state = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => `${pendingCount(userId)}|${problem}`);
  return { pending: Number(state.split('|')[0]), problem: state.slice(state.indexOf('|') + 1) };
}
/** Colonnes entières de la base : une décimale ferait refuser tout le lot. */
const int = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.round(n));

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
      max_hr: int(profile.maxHr),
      resting_hr: int(profile.restingHr),
      vma_kmh: profile.vmaKmh ?? null,
      ftp_watts: int(profile.ftpWatts),
      coach_style: profile.coachStyle,
      physical_limitations: profile.physicalLimitations ?? null,
      equipment: profile.equipment ?? null,
      updated_at: new Date().toISOString()
    });
    check(res, 'Synchro profil');
    return true;
  } catch (e) {
    fail(e); // hors-ligne : le profil reste marqué à envoyer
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

const EXTRA_KEYS = ['maxHr', 'avgCadence', 'calories', 'trainingEffect', 'anaerobicTrainingEffect', 'avgPaceMinPerKm', 'startTime', 'dateGiven', 'skiPhases', 'gearId', 'watch'] as const;

/** Champs sans colonne dédiée, gardés dans la colonne jsonb `extra` (seulement ceux qui existent : rien n'est inventé). */
function activityExtra(a: ActivityRecord): Record<string, unknown> {
  return Object.fromEntries(EXTRA_KEYS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
}

/** Versions à écrire en ligne : l'heure de la modification, toujours après celle de la version d'où l'on part. */
function versionsFor(userId: string, items: { id: string; key: string }[]) {
  const { at } = loadPending(userId), known = readVersions(userId);
  const versions: Versions = Object.fromEntries(items.map(({ id, key }) => [key, Math.max(at[id] ?? Date.now(), (known[key] ?? 0) + 1)]));
  return { at, versions };
}

/** `obsoleteHashes` : doublons remplacés par une trace plus dense, supprimés seulement si l'envoi a réussi. `replay` : renvoi de la file, dates déjà posées. */
export async function pushActivitiesToCloud(
  profile: AthleteProfile,
  activities: ActivityRecord[],
  obsoleteHashes: string[] = [],
  replay = false
): Promise<void> {
  if (!canSyncCloud(profile) || !supabase || (activities.length === 0 && obsoleteHashes.length === 0)) return;
  // Marqués « à envoyer » avant l'envoi, retirés seulement s'il réussit (file rejouée au démarrage et au retour du réseau)
  if (!replay) markPending(profile.id, { activities: activities.map((a) => a.id), obsoleteHashes });
  clearPending(profile.id, { obsoleteHashes: activities.map((a) => a.hash) }); // supprimée puis réimportée : plus rien à supprimer
  try {
    // Par lots : tout l'historique en une requête (des dizaines de Mo) serait refusé ; un lot reçu n'est plus à renvoyer
    for (let i = 0; i < activities.length; i += BATCH) {
    const batch = activities.slice(i, i + BATCH), { at, versions } = versionsFor(profile.id, batch.map((a) => ({ id: a.id, key: a.hash })));
    // shortcut: deux sorties de même empreinte (même jour, mêmes bouts, même nombre de points) n'en font qu'une en ligne, comme l'exige la base ; à revoir si ça arrive
    const rows = [...new Map(batch.map((a) => [a.hash, a])).values()].map((a) => ({
      user_id: profile.id,
      title: a.title,
      sport: a.sport,
      activity_date: a.date,
      duration_sec: int(a.durationSec) ?? 0,
      distance_km: a.distanceKm,
      elevation_gain_m: int(a.elevationGainM),
      elevation_loss_m: int(a.elevationLossM),
      max_ele_m: int(a.maxEleM),
      min_ele_m: int(a.minEleM),
      avg_speed_kmh: a.avgSpeedKmh,
      avg_hr: int(a.avgHr),
      avg_power: int(a.avgPower),
      training_load: int(a.trainingLoad),
      source: a.source,
      track_hash: a.hash,
      points: a.points,
      splits: a.splits,
      extra: { ...activityExtra(a), updatedAt: versions[a.hash] }
    }));
    let res = await supabase.from('altyo_activities').upsert(rows, { onConflict: 'user_id,track_hash' });
    if (res.error && /extra/i.test(res.error.message)) {
      // Migration 20261218 pas encore exécutée : on envoie sans la colonne plutôt que de perdre toute la synchro
      res = await supabase.from('altyo_activities').upsert(rows.map(({ extra, ...r }) => r), { onConflict: 'user_id,track_hash' });
    }
    check(res, 'Synchro activités');
    noteVersions(profile.id, versions);
    clearPending(profile.id, { activities: batch.map((a) => a.id), at });
    report('');
    }
    const stale = obsoleteHashes.filter((h) => !activities.some((a) => a.hash === h));
    if (stale.length) {
      check(
        await supabase.from('altyo_activities').delete().eq('user_id', profile.id).in('track_hash', stale),
        'Suppression doublons'
      );
    }
    clearPending(profile.id, { obsoleteHashes });
    report('');
  } catch (e) {
    fail(e); // hors-ligne : les données restent en local et dans la file d'attente
  }
}

export async function pushSessionsToCloud(profile: AthleteProfile, sessions: PlannedSession[], replay = false): Promise<void> {
  if (!canSyncCloud(profile) || !supabase || sessions.length === 0) return;
  try {
    // Les séances créées avant la v4.7 (id « sess_… ») restent locales : la base exige un UUID
    const ids = sessions.filter((s) => UUID_RE.test(s.id)).map((s) => s.id);
    if (!replay) markPending(profile.id, { sessions: ids });
    const { at, versions } = versionsFor(profile.id, ids.map((id) => ({ id, key: id })));
    const rows = sessions.filter((s) => UUID_RE.test(s.id)).map((s) => ({
      id: s.id,
      user_id: profile.id,
      session_date: s.date,
      sport: s.sport,
      title: s.title,
      session_type: s.sessionType,
      phase: s.phase,
      target_duration_min: int(s.targetDurationMin),
      target_distance_km: s.targetDistanceKm ?? null,
      intensity_zone: s.intensityZone,
      target_load: int(s.targetLoad),
      status: s.status,
      extra: { description: s.description, exercises: s.exercises, startTime: s.startTime, programId: s.programId, completedActivityId: s.completedActivityId, replaced: s.replaced, sets: s.sets, updatedAt: versions[s.id] }
    }));
    let res = rows.length ? await supabase.from('altyo_sessions').upsert(rows) : { error: null };
    // Migration 20261225 pas encore exécutée : la séance part sans son détail plutôt que pas du tout
    if (res.error && /extra/i.test(res.error.message)) res = await supabase.from('altyo_sessions').upsert(rows.map(({ extra, ...r }) => r));
    check(res, 'Synchro séances');
    noteVersions(profile.id, versions);
    clearPending(profile.id, { sessions: ids, at });
    report('');
  } catch (e) {
    fail(e); // hors-ligne : les données restent en local et dans la file d'attente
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
  } catch (e) { fail(e); }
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
  if (acts.length || p.obsoleteHashes.length) await pushActivitiesToCloud(profile, acts, p.obsoleteHashes, true);
  if (sess.length) await pushSessionsToCloud(profile, sess, true);
  await deleteSessionsFromCloud(profile, p.deletedSessions);
  return pendingCount(profile.id);
}

/** Toutes les lignes d'une lecture, par pages : le serveur n'en rend que 1 000 à la fois. */
async function pages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await read(from, from + 999);
    check(res, what);
    out.push(...(res.data ?? []));
    if ((res.data ?? []).length < 1000) return out;
  }
}

/**
 * Compte en ligne → ce que ce téléphone n'a pas (`known` : empreintes de ses sorties). Relire toutes les traces à chaque ouverture
 * coûterait des dizaines de Mo de réseau. Une lecture refusée rend null : « rien en ligne » et « pas pu lire » ne se confondent pas.
 */
export async function pullWorkspaceFromCloud(profile: AthleteProfile, known: Set<string> = new Set()): Promise<CloudWorkspaceSnapshot | null> {
  if (!canSyncCloud(profile) || !supabase) return null;
  const db = supabase, seen = readVersions(profile.id), versions: Versions = {};
  // `updatedAt` range la version, il n'appartient ni à la sortie ni à la séance
  const extraOf = (row: any): Record<string, unknown> => { const { updatedAt, ...rest } = row.extra && typeof row.extra === 'object' ? row.extra : {}; return rest; };
  try {
    const profRes = await db.from('altyo_profiles').select('*').eq('id', profile.id).maybeSingle();
    check(profRes, 'Lecture du profil');
    const list = (cols: string) => pages<{ track_hash: string; at?: unknown }>((a, b) => db.from('altyo_activities').select(cols).eq('user_id', profile.id).order('track_hash').range(a, b) as any, 'Lecture des sorties');
    // Migration 20261218 pas encore exécutée : pas de dates, on lit les empreintes seules
    const rows = await list('track_hash, at:extra->updatedAt').catch((e) => { if (/extra/i.test(String(e?.message))) return list('track_hash'); throw e; });
    const hashes = rows.map((r) => r.track_hash);
    for (const r of rows) if (typeof r.at === 'number') versions[r.track_hash] = r.at;
    const missing = hashes.filter((h) => !known.has(h)), actRows: any[] = [];
    for (let i = 0; i < missing.length; i += BATCH) {
      const res = await db.from('altyo_activities').select('*').eq('user_id', profile.id).in('track_hash', missing.slice(i, i + BATCH));
      check(res, 'Lecture des sorties');
      actRows.push(...(res.data ?? []));
    }
    const newer = hashes.filter((h) => known.has(h) && versions[h] && versions[h] !== seen[h]), newerRows: any[] = [];
    for (let i = 0; i < newer.length; i += BATCH) {
      const res = await db.from('altyo_activities').select(LIGHT).eq('user_id', profile.id).in('track_hash', newer.slice(i, i + BATCH));
      check(res, 'Lecture des sorties modifiées');
      newerRows.push(...(res.data ?? []));
    }
    const sessRows = await pages<any>((a, b) => db.from('altyo_sessions').select('*').eq('user_id', profile.id).order('session_date', { ascending: true }).order('id').range(a, b), 'Lecture des séances');

    for (const r of sessRows) if (typeof r.extra?.updatedAt === 'number') versions[r.id] = r.extra.updatedAt;

    const toActivity = (row: any): ActivityRecord => ({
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
      ...extraOf(row)
    });

    const mappedSessions: PlannedSession[] = sessRows.map((row: any) => ({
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
      ...extraOf(row),
      description: row.extra?.description ?? row.title // sans la migration 20261225, la consigne n'est pas connue
    }));

    report('');
    const mappedProfile = profRes.data ? profileFromRow(profRes.data) : undefined;

    return {
      profile: mappedProfile,
      activities: actRows.map(toActivity),
      changed: newerRows.map(toActivity),
      sessions: mappedSessions,
      hashes,
      versions,
      known: seen
    };
  } catch (e) {
    fail(e);
    return null;
  }
}

const backfillKey = (userId: string) => `altyo.cloudBackfill.v1.${userId}`;
/**
 * Une seule fois par compte, après une première lecture réussie : ce que le serveur n'a pas est remis dans la file d'envoi. Avant le
 * 25/12/2026, le serveur refusait tout et les sorties plus anciennes que la file n'y seraient jamais revenues. Pas à chaque
 * ouverture : une sortie supprimée sur l'autre téléphone repartirait en ligne avant que la suppression n'arrive ici.
 */
export function queueMissing(profile: AthleteProfile, ws: { activities: ActivityRecord[]; sessions: PlannedSession[] }, remote: CloudWorkspaceSnapshot): void {
  if (getLocal(backfillKey(profile.id))) return;
  const hashes = new Set(remote.hashes), ids = new Set(remote.sessions.map((x) => x.id));
  markPending(profile.id, {
    activities: ws.activities.filter((a) => !hashes.has(a.hash)).map((a) => a.id),
    sessions: ws.sessions.filter((x) => UUID_RE.test(x.id) && !ids.has(x.id)).map((x) => x.id)
  });
  if (!remote.profile) markProfileDirty(profile.id);
  setLocal(backfillKey(profile.id), '1');
}
