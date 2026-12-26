import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { fetchSettings, settingsOf, settingsPatch } from '../lib/accountSettings';
import { mergeActivities } from '../lib/dedup';
import { acceptRemote, dropDeleted } from '../lib/deleted';
import { canSyncCloud, flushPendingToCloud, pullWorkspaceFromCloud, queueMissing, syncProfileToCloud } from '../sync/cloudSync';
import { EXTRAS_KEYS, WORKSPACE_KEYS, extrasOf, extrasPending, syncExtras } from '../sync/extrasSync';
import { loadPending } from '../sync/pendingQueue';
import { flushProfile, isProfileDirty, markProfileDirty } from '../sync/profileQueue';
import { adoptActivity, adoptSession, changedElsewhere } from '../sync/versions';
import type { AthleteProfile } from '../types/altyo';
import type { UserWorkspace } from './useAccount';

interface Props {
  workspace: UserWorkspace | null;
  setWorkspace: Dispatch<SetStateAction<UserWorkspace | null>>;
  wsRef: MutableRefObject<UserWorkspace | null>;
  online: boolean;
}

/** Compte en ligne : lecture et fusion, file d'envoi, profil, objectifs et réglages. Un compte local ou la démo n'envoient rien. */
export function useCloudSync({ workspace, setWorkspace, wsRef, online }: Props) {
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced'>('local');
  const [restoring, setRestoring] = useState(false);
  // File d'attente de synchro : rejouée après chaque lecture réussie du compte. Lire d'abord évite d'écraser une modification plus récente faite sur un autre téléphone.
  const [cloudReads, setCloudReads] = useState(0);
  useEffect(() => {
    const ws = wsRef.current;
    if (cloudReads && ws) flushPendingToCloud(ws.profile, ws).catch(() => { /* reste dans la file */ });
  }, [cloudReads]);

  // Profil : chaque changement est gardé sur le téléphone, puis envoyé tout seul au compte en ligne (1,5 s après la dernière frappe)
  const profileEdits = useRef(0);
  const [profilePending, setProfilePending] = useState(false);
  const updateProfile = (patch: Partial<AthleteProfile>) => {
    if (!workspace) return;
    profileEdits.current++;
    if (canSyncCloud(workspace.profile)) markProfileDirty(workspace.profile.id);
    setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...patch } } : prev));
  };
  useEffect(() => {
    const profile = workspace?.profile;
    if (!profile || !canSyncCloud(profile)) return;
    setProfilePending(isProfileDirty(profile.id));
    if (!online || !isProfileDirty(profile.id)) return;
    const t = setTimeout(() => flushProfile(profile, syncProfileToCloud).then(() => setProfilePending(isProfileDirty(profile.id))), 1500);
    return () => clearTimeout(t);
  }, [workspace?.profile, online, cloudStatus]);

  // Objectifs, programmes, parcours, points, matériel, réglages : envoyés au compte en ligne 1,5 s après un changement, relus à l'ouverture
  const [extrasState, setExtrasState] = useState<'ok' | 'pending'>('pending');
  useEffect(() => {
    if (!workspace || !canSyncCloud(workspace.profile) || cloudStatus !== 'synced') return;
    const userId = workspace.profile.id, settings = settingsOf(workspace.profile), sent = extrasOf({ ...workspace, settings });
    if (extrasPending(userId, sent)) setExtrasState('pending');
    if (!online) return;
    const t = setTimeout(() => syncExtras(userId, sent).then((merged) => {
      setExtrasState('ok');
      // Modifié ici pendant l'envoi : on garde la version du téléphone, l'effet repart avec elle
      setWorkspace((prev) => {
        if (!prev || prev.profile.id !== userId || !WORKSPACE_KEYS.every((k) => (prev[k] ?? sent[k]) === sent[k]) || !EXTRAS_KEYS.some((k) => merged[k] !== sent[k])) return prev;
        const { settings: got, ...data } = merged;
        const profile = JSON.stringify(settingsOf(prev.profile)) === JSON.stringify(settings) ? { ...prev.profile, ...settingsPatch(got) } : prev.profile;
        return dropDeleted({ ...prev, ...(data as unknown as Partial<UserWorkspace>), profile }, prev.deleted);
      });
    }).catch((e) => { console.warn('Objectifs et parcours non envoyés', e); setExtrasState('pending'); }), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.profile, workspace?.goals, workspace?.programs, workspace?.guides, workspace?.pois, workspace?.gear, workspace?.deleted, online, cloudStatus]);

  /** Lit le compte en ligne et réunit : ce qui manque ici, et ce qui a été modifié ailleurs. `opened` : contenu du téléphone au début de la lecture. */
  const reading = useRef(0), lastRead = useRef(0);
  const readCloud = (user: AthleteProfile, opened: UserWorkspace, stopped: () => boolean) => {
    const turn = ++reading.current; // une lecture plus récente remplace celle en cours
    lastRead.current = Date.now();
    setCloudStatus('syncing');
    // Profil modifié ici et pas encore envoyé, ou modifié pendant la lecture : le téléphone fait foi
    const pendingAtStart = loadPending(user.id);
    const localProfileWins = isProfileDirty(user.id), edits = profileEdits.current;
    pullWorkspaceFromCloud(user, new Set(opened.activities.map((a) => a.hash)))
      .then((remote) => {
        if (stopped() || turn !== reading.current) return;
        if (remote) {
          queueMissing(user, opened, remote);
          const idByHash = new Map((wsRef.current ?? opened).activities.map((a) => [a.hash, a.id]));
          const newer = changedElsewhere(user.id, remote, (k) => idByHash.get(k) ?? k);
          setWorkspace((prev) => {
            if (!prev) return prev;
            const kept = acceptRemote(remote, pendingAtStart, prev.deleted, opened.deleted);
            const changed = new Map(remote.changed.filter((a) => newer.has(a.hash)).map((a) => [a.hash, a]));
            const mine = changed.size ? prev.activities.map((a) => (changed.has(a.hash) ? adoptActivity(a, changed.get(a.hash)!) : a)).sort((a, b) => b.date.localeCompare(a.date)) : prev.activities;
            const mergedActivities = mergeActivities(mine, kept.activities).activities;

            const there = new Map(kept.sessions.map((s) => [s.id, s])), here = new Set(prev.sessions.map((s) => s.id));
            const mergedSessions = [
              ...prev.sessions.map((s) => (newer.has(s.id) && there.has(s.id) ? adoptSession(s, there.get(s.id)!) : s)),
              ...kept.sessions.filter((s) => !here.has(s.id))
            ].sort((a, b) => a.date.localeCompare(b.date));

            return {
              ...prev,
              profile: localProfileWins || profileEdits.current !== edits ? prev.profile : { ...prev.profile, ...remote.profile },
              activities: mergedActivities,
              sessions: mergedSessions,
              deleted: prev.deleted && kept.deleted.length < prev.deleted.length ? kept.deleted : prev.deleted
            };
          });
          setCloudReads((n) => n + 1);
        }
        setCloudStatus('synced');
      })
      .catch(() => { if (turn === reading.current) setCloudStatus('local'); });
  };
  // Appli rouverte (Android la garde en mémoire, parfois des jours) ou réseau revenu : relire, sinon l'autre téléphone n'est jamais vu
  useEffect(() => {
    const again = () => {
      const ws = wsRef.current;
      if (ws && canSyncCloud(ws.profile) && navigator.onLine) readCloud(ws.profile, ws, () => wsRef.current?.profile.id !== ws.profile.id);
    };
    const shown = () => { if (document.visibilityState === 'visible' && Date.now() - lastRead.current > 60_000) again(); };
    window.addEventListener('online', again); document.addEventListener('visibilitychange', shown);
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', shown); };
  }, []);

  /** Compte ouvert sur ce téléphone : `initialWs` vient d'être lu. */
  const openCloud = (currentUser: AthleteProfile, initialWs: UserWorkspace, stopped: () => boolean) => {
    setRestoring(false);
    // Téléphone neuf ou appli réinstallée : les réglages du compte d'abord, sinon ALTYO reposerait ses questions
    if (canSyncCloud(currentUser) && !initialWs.profile.bodyAsked) {
      setRestoring(true);
      fetchSettings(currentUser.id).then((items) => {
        if (stopped()) return;
        setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...settingsPatch(items) } } : prev));
        setRestoring(false);
      });
    }

    if (canSyncCloud(currentUser)) {
      readCloud(currentUser, initialWs, stopped);
    } else {
      setCloudStatus('local');
    }
  };

  return { cloudStatus, setCloudStatus, restoring, profilePending, extrasState, updateProfile, openCloud };
}
