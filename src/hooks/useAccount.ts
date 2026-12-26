import { useEffect, useRef, useState } from 'react';
import { buildDemoWorkspace } from '../data/demoAccount';
import { loadWorkspace, saveWorkspace } from '../data/storage';
import type { HomeVersion } from '../domain/homeSummary';
import { SESSION_USER_KEY, deleteLocalUserData, hasConsent, recordConsent } from '../lib/account';
import { deleteCloudAccount } from '../lib/cloudServices';
import type { CoachMemoryItem } from '../lib/coachMemory';
import type { Deleted } from '../lib/deleted';
import { errorText } from '../lib/errorText';
import type { GearItem } from '../lib/gear';
import type { GuideRoute } from '../lib/guide';
import { openLocalFor } from '../lib/localStore';
import type { PointOfInterest } from '../lib/mapLayers';
import { supabase } from '../lib/supabase';
import { canSyncCloud } from '../sync/cloudSync';
import type { ActivityRecord, AthleteProfile, CoachRecommendation, GoalItem, PlannedSession, TrainingProgram, WellnessEntry } from '../types/altyo';

export interface UserWorkspace {
  profile: AthleteProfile;
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  programs: TrainingProgram[];
  deleted?: Deleted[]; // suppressions, pour que la synchro ne ramène rien
  goals: GoalItem[];
  recommendations: CoachRecommendation[];
  wellness: WellnessEntry[];
  pois?: PointOfInterest[]; // points d'intérêt saisis sur la carte (locaux, inclus dans la sauvegarde JSON)
  coachMemory?: CoachMemoryItem[]; // mémoire du coach (locale, jamais synchronisée)
  gear?: GearItem[]; // matériel et usure (local, inclus dans la sauvegarde JSON)
  guides?: GuideRoute[]; // parcours de guidage importés (GPX), locaux, inclus dans la sauvegarde JSON
  homeVersion?: HomeVersion; // phrase d'accueil : 'neutre' (B) ou 'coach' (C), local, inclus dans la sauvegarde JSON
}

function createEmptyWorkspace(profile: AthleteProfile): UserWorkspace {
  return {
    profile,
    activities: [],
    sessions: [],
    programs: [],
    goals: [],
    recommendations: [],
    wellness: [] // aucun ressenti inventé : le journal reste vide jusqu'à la première saisie
  };
}

/**
 * Le compte ouvert et ses données : connexion, consentement, lecture et enregistrement sur le téléphone, suppression.
 * `onOpen` est appelé une fois les données lues ; `stopped()` devient vrai si un autre compte est ouvert entre-temps.
 */
export function useAccount({ goHome, onOpen }: { goHome: () => void; onOpen: (user: AthleteProfile, ws: UserWorkspace, stopped: () => boolean) => void }) {
  const [storedUser] = useState<AthleteProfile | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  // Compte réel sans consentement (nouveau compte, ou politique modifiée) : rien n'est chargé avant l'accord
  const needsConsent = (p: AthleteProfile | null) => !!p && !p.isDemo && !hasConsent(p.id);
  const [currentUser, setCurrentUser] = useState<AthleteProfile | null>(() => (needsConsent(storedUser) ? null : storedUser));
  const [pendingUser, setPendingUser] = useState<AthleteProfile | null>(() => (needsConsent(storedUser) ? storedUser : null));
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteStatus, setDeleteStatus] = useState('');
  const closeDelete = () => { setShowDeleteModal(false); setDeleteConfirm(''); setDeleteStatus(''); };

  const [workspace, setWorkspace] = useState<UserWorkspace | null>(null);
  const [loadFailed, setLoadFailed] = useState(false); // base du téléphone illisible : on n'ouvre pas un compte vide à la place
  const [saveFailed, setSaveFailed] = useState(false);
  // Toujours l'état à jour, pour ce qui répond plus tard (réseau, retour dans l'appli)
  const wsRef = useRef(workspace); wsRef.current = workspace;
  const opened = useRef(onOpen); opened.current = onOpen;

  // Load workspace when user changes + pull cloud if configured
  useEffect(() => {
    if (!currentUser) {
      setWorkspace(null);
      return;
    }
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentUser));
    openLocalFor(currentUser.id);
    setWorkspace(null); // évite d'écrire l'espace du compte précédent sous l'identifiant du nouveau
    setLoadFailed(false); setSaveFailed(false);
    let cancelled = false;

    (async () => {
    let initialWs: UserWorkspace;
    if (currentUser.isDemo) {
      const demo = buildDemoWorkspace();
      initialWs = {
        profile: demo.profile,
        activities: demo.activities,
        sessions: demo.sessions,
        programs: demo.programs,
        goals: demo.goals,
        recommendations: demo.recommendations,
        wellness: demo.wellness
      };
    } else {
      initialWs = (await loadWorkspace<UserWorkspace>(currentUser.id)) ?? createEmptyWorkspace(currentUser);
    }
    if (cancelled) return;

    setWorkspace(initialWs);
    opened.current(currentUser, initialWs, () => cancelled);
    })().catch((e) => { console.error('Données illisibles', e); if (!cancelled) setLoadFailed(true); });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // Persist workspace locally for real accounts
  useEffect(() => {
    if (!workspace || !currentUser || currentUser.isDemo) return;
    if (workspace.profile.id !== currentUser.id) return;
    saveWorkspace(currentUser.id, workspace).then((ok) => setSaveFailed(!ok));
  }, [workspace, currentUser]);

  const handleEnterDemo = () => {
    const demo = buildDemoWorkspace();
    setCurrentUser(demo.profile);
    goHome();
  };

  const handleAuthenticated = (profile: AthleteProfile) => {
    if (needsConsent(profile)) return setPendingUser(profile);
    setCurrentUser(profile);
    goHome();
  };

  const handleLogout = async () => {
    if (supabase && currentUser && !currentUser.isDemo) {
      await supabase.auth.signOut().catch(() => {});
    }
    localStorage.removeItem(SESSION_USER_KEY);
    setCurrentUser(null);
    setWorkspace(null);
  };

  const handleConsent = (accepted: boolean) => {
    if (!pendingUser) return;
    if (accepted) {
      recordConsent(pendingUser.id);
      setCurrentUser(pendingUser);
      goHome();
    } else {
      supabase?.auth.signOut().catch(() => {});
      localStorage.removeItem(SESSION_USER_KEY);
    }
    setPendingUser(null);
  };

  // Effacement du compte : serveur d'abord (si compte en ligne), puis téléphone ; en cas d'échec serveur, rien n'est effacé
  const handleDeleteAccount = async () => {
    if (!currentUser || currentUser.isDemo) return;
    setDeleteStatus('Suppression en cours…');
    try {
      if (canSyncCloud(currentUser)) await deleteCloudAccount();
    } catch (e: any) {
      setDeleteStatus(`Échec de la suppression sur le serveur : ${errorText(e).replace(/\.$/, '')}. Rien n’a été effacé.`);
      return;
    }
    await deleteLocalUserData(currentUser);
    await supabase?.auth.signOut().catch(() => {});
    setShowDeleteModal(false);
    setDeleteConfirm('');
    setDeleteStatus('');
    setCurrentUser(null);
    setWorkspace(null);
  };

  return {
    currentUser, pendingUser, workspace, setWorkspace, wsRef, loadFailed, saveFailed,
    showDeleteModal, setShowDeleteModal, deleteConfirm, setDeleteConfirm, deleteStatus, closeDelete,
    handleEnterDemo, handleAuthenticated, handleLogout, handleConsent, handleDeleteAccount
  };
}
