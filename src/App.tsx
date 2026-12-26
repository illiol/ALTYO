import { localOwner, openLocalFor } from './lib/localStore';
import { pluriel } from './lib/pluriel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Plus,
  Upload,
  Search,
  User,
  X,
  Flag,
  Mountain
} from 'lucide-react';
import {
  ActivityRecord,
  AthleteProfile,
  CoachRecommendation,
  GoalItem,
  NavTab,
  PlannedSession,
  SessionFeedback,
  SportId,
  TrainingProgram,
  WellnessEntry
} from './types/altyo';
import { getSportById } from './data/sportsCatalog';
import { buildDemoWorkspace } from './data/demoAccount';
import { parseActivityUpload } from './lib/fitParser';
import {
  applyProposalToSession,
  computeTrainingMetrics,
  generateAdaptiveRecommendation,
  generateSessionLibrary
} from './domain/coachingEngine';
import { formHistory, hrMax, hrRefOf, mergeReadings, readinessOf, type PhysioReading } from './domain/loadEngine';
import { ReadinessCard } from './components/ReadinessCard';
import { FormeEnClair } from './components/FormeEnClair';
import { WeekStrip } from './components/WeekStrip';
import { SegmentedTabs } from './components/SegmentedTabs';
import { SettingsPanel } from './components/SettingsPanel';
import { analysisState, factsHash } from './lib/analysisStore';
import { buildSessionFacts } from './lib/sessionAnalysis';
import { AutoAnalysis, type AnalysisContext } from './components/SessionAnalysisPanel';
import pictogramme from './assets/brand/pictogramme.png';
import motAltyo from './assets/brand/mot-altyo.png';
import { GearAlerts } from './components/GearPanel';
import { addGuide, buildGuide, guideFromActivity, type GuideRoute } from './lib/guide';
import { importedPoisText, isRouteOnlyGpx, mergePois, poisFromGpx } from './lib/poiImport';
import { homePhrase, sessionAdvice, type HomeVersion } from './domain/homeSummary';
import { needsRef } from './lib/performance';
import { ActivityList } from './components/ActivityJournal';
import { PlanPreview } from './components/PlanPreview';
import { QuickWellness } from './components/QuickWellness';
import { ConditionsCard } from './components/ConditionsCard';
import { GlobalSearch } from './components/GlobalSearch';
import { lastPosition } from './lib/lastPosition';
import { haptic } from './lib/haptic';
import { SessionDetail } from './components/SessionDetail';
import { type SessionFelt } from './components/ValidateSession';
import { adviceFacts, dailyAdvice } from './domain/coachAdvice';
import { feedbackProposal } from './domain/feedbackAdjust';
import { activitiesToCsv, planToIcs } from './lib/exportFiles';
import { downloadBlob } from './lib/exportMedia';
import { BodyProfileScreen } from './components/BodyProfileScreen';
import { splitAgenda } from './lib/agenda';
import { ReminderPanel } from './components/ReminderPanel';
import { backupText, backupStatus, markBackup, readBackupState, type BackupState } from './lib/backupReminder';
import { readReminder, saveReminder, syncReminders, type ReminderSettings, type ReminderStatus } from './lib/dailyReminder';
import { Capacitor } from '@capacitor/core';
import type { GearItem } from './lib/gear';
import { memoryForAi, type CoachMemoryItem } from './lib/coachMemory';
import type { ChatInputs } from './lib/coachChat';
import { poiTypeFromText, type PointOfInterest } from './lib/mapLayers';
import {
  canSyncCloud,
  deleteSessionsFromCloud,
  pullWorkspaceFromCloud,
  flushPendingToCloud,
  queueMissing,
  pushActivitiesToCloud,
  pushSessionsToCloud,
  syncProfileToCloud
} from './sync/cloudSync';
import { EXTRAS_KEYS, WORKSPACE_KEYS, extrasOf, extrasPending, syncExtras } from './sync/extrasSync';
import { mergeActivities, MergeResult } from './lib/dedup';
import { loadWorkspace, saveWorkspace } from './data/storage';
import { mergeWorkspaces } from './lib/mergeWorkspace';
import { LocalAccountImport } from './components/LocalAccountImport';
import { AthletePanel } from './features/moi/AthletePanel';
import { CoachPanel } from './features/coach/CoachPanel';
import { isRace, withProgress, withRace } from './domain/goalProgress';
import { goBack, useBack, useModal } from './lib/backStack';
import { InventedDurations } from './features/journal/InventedDurations';
import { UndatedImport, UndatedOutings } from './features/journal/Undated';
import { hasNoDate, sameUndatedTrack } from './lib/gpxParser';
import { ActivitySheet } from './features/journal/ActivitySheet';
import { StatsPanel } from './features/journal/StatsPanel';
import { WeekCard } from './features/aujourdhui/WeekCard';
import { NextSessionCard } from './features/aujourdhui/NextSessionCard';
import { Fold } from './features/aujourdhui/Fold';
import { MissedCard } from './features/aujourdhui/MissedCard';
import { WelcomeCard } from './features/aujourdhui/WelcomeCard';
import { otherVersion } from './domain/dayChoice';
import { sessionSteps } from './domain/sessionSteps';
import { daysUntil } from './components/ObjectiveCard';
import { gainText, knownGain } from './lib/elevation';
import { PendingAdvice } from './features/aujourdhui/PendingAdvice';
import { LastActivityCard } from './features/aujourdhui/LastActivityCard';
import { ActiveGoalsCard } from './features/aujourdhui/ActiveGoalsCard';
import { AgendaPanel } from './features/plan/AgendaPanel';
import { MapScreen, type CartesMode } from './features/carte/MapScreen';
import { ProgramForm, prepareRace, useProgramForm, startProgram } from './features/plan/ProgramForm';
import { ProgramList } from './features/plan/ProgramList';
import { RaceList } from './features/plan/RaceList';
import { loadPending } from './sync/pendingQueue';
import { acceptRemote, deletedOuting, dropDeleted, sessionsToCome, wasDeleted, withoutPrograms, type Deleted } from './lib/deleted';
import { forgetAnalysis } from './lib/analysisStore';
import { fmtDateFr } from './lib/agenda';
import { SessionLibrary } from './features/plan/SessionLibrary';
import { WellnessForm, useWellnessForm } from './features/coach/WellnessForm';
import { GoalsPanel, useGoalForm } from './features/moi/GoalsPanel';
import { DeleteAccountDialog, PrivacyDialog } from './features/moi/AccountDialogs';
import { ManualActivityDialog, useManualForm } from './features/journal/ManualActivityDialog';
import { AuthGate } from './components/AuthGate';
import { ConsentScreen } from './components/ConsentScreen';
import { SESSION_USER_KEY, hasConsent, recordConsent, deleteLocalUserData } from './lib/account';
import { BottomNav } from './components/BottomNav';
import { TemplateHero } from './components/TemplateHero';
import { currentTemplate } from './lib/theme';
import { weekHours } from './domain/weekRidge';
import { toIso, weekStart } from './domain/planCalendar';
import { buildWeeklySummary, weeksSoFar } from './domain/weeklySummary';
import { flushProfile, isProfileDirty, markProfileDirty } from './sync/profileQueue';
import { WearableConnectionsPanel } from './components/WearableConnectionsPanel';
import { ProgressPanel } from './components/ProgressPanel';
import { getSecret } from './sync/secureStore';
import { expiryWarning, garminPersonalExpStore, garminPersonalKeyStore, garminPersonalLastStore, garminSinceDay, knownStarts, syncGarminPersonal } from './sync/garminPersonal';
import { GpsRecorderPanel } from './components/GpsRecorderPanel';
import { isCloudConfigured, supabase } from './lib/supabase';
import {
  deleteCloudAccount,
  disconnectGarmin,
  exchangeStravaCode,
  fetchNewStravaActivities,
  garminConnectedKey,
  garminEnabled,
  listenGarminCallback,
  listenStravaCallback,
  openGarminAuthorization,
  openStravaAuthorization,
  syncGarminInbox,
  unreadableText,
  stravaClientId,
  stravaConnectedKey,
  explainProposalWithGemini,
  rephraseDailyWithGemini
} from './lib/cloudServices';
import { App as CapApp } from '@capacitor/app';
import {
  connectHealthConnect,
  fetchHealthConnectActivities,
  fetchHealthConnectBiometrics,
  fetchHealthConnectRoute,
  hcEnabledKey,
  isHealthConnectPlatform
} from './lib/healthConnect';
import { formatDuration, formatNumber } from './lib/format';
import { kmText, activityTitle, fullDate } from './lib/journal';
import { errorText } from './lib/errorText';
import { linkOutings } from './domain/planMatch';
import { fetchSettings, profileFromBackup, settingsOf, settingsPatch } from './lib/accountSettings';
import { getTheme, setTheme } from './lib/theme';
import { planWarnings } from './domain/planShape';
import { adoptActivity, adoptSession, changedElsewhere } from './sync/versions';
interface UserWorkspace {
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

const AUTO_SYNC_EVERY_MS = 5 * 60_000;
/** Squelette pendant le chargement du module carte (chargé à la demande) */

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

const COACH_DAY_KEY = 'altyo.coachDay.v1';
interface CoachDay { date: string; rule: string; text?: string; error?: string; loading?: boolean }
const readCoachDay = (): CoachDay | null => { try { return JSON.parse(localStorage.getItem(COACH_DAY_KEY) || 'null'); } catch { return null; } };

export function App() {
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
  const [backupState, setBackupState] = useState<BackupState>(readBackupState);
  const [reminder, setReminder] = useState<ReminderSettings>(readReminder);
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('accueil');
  // Changer d'onglet ramène en haut de page (sinon l'écran s'ouvre au milieu, là où on défilait avant)
  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);

  // Sub-views inside the 5 ergonomic tabs
  const [planSubView, setPlanSubView] = useState<'calendrier' | 'generateur' | 'bibliotheque'>('calendrier');
  const [welcomeLater, setWelcomeLater] = useState(''); // compte qui a choisi « Plus tard » sur l'accueil d'un compte neuf
  const [draftPlan, setDraftPlan] = useState<{ program: TrainingProgram; sessions: PlannedSession[]; race?: GoalItem } | null>(null); // aperçu avant enregistrement
  const [activitesSubView, setActivitesSubView] = useState<'historique' | 'progression' | 'statistiques' | 'gps'>('historique');
  const [cartesMode, setCartesMode] = useState<CartesMode>('navigation'); // la Carte s'ouvre sur Parcours (Guider)
  const [ficheOpen, setFicheOpen] = useState(false); // fiche détaillée de la sortie choisie (sinon : liste)
  const [formeSubView, setFormeSubView] = useState<'coach' | 'bienetre'>('coach');
  const [profilSubView, setProfilSubView] = useState<'athlete' | 'montres' | 'objectifs' | 'reglages'>('athlete');
  const [showSearch, setShowSearch] = useState(false);
  const [navGuideId, setNavGuideId] = useState<string | undefined>(undefined);
  // Réseau : badge « Hors ligne » visible tant que le téléphone n'a pas de connexion
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  // Interactive states
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
  const [replayActivityId, setReplayActivityId] = useState<string>('');
  const [importBanner, setImportBanner] = useState<string>('');
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced'>('local');
  // File d'attente de synchro : rejouée après chaque lecture réussie du compte. Lire d'abord évite d'écraser une modification plus récente faite sur un autre téléphone.
  const wsRef = useRef(workspace); wsRef.current = workspace;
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

  // Le thème suit le compte ; « Plein soleil », réglé sur le terrain, n'est pas remplacé
  const theme = workspace?.profile.theme;
  useEffect(() => { if (theme && getTheme() !== theme && getTheme() !== 'soleil') setTheme(theme); }, [theme]);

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

  // Manual Activity Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  // Formulaires (src/features) : chacun garde son état ici pour survivre au changement d'onglet
  const programForm = useProgramForm();
  const goalForm = useGoalForm();
  const wellnessForm = useWellnessForm();
  const manualForm = useManualForm();

  // Library filter
  const [libSportFilter, setLibSportFilter] = useState<SportId | 'all' | null>(null); // null : ton sport principal

  // Privacy modal
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Strava (OAuth + import serveur) et Coach Gemini
  const [stravaStatus, setStravaStatus] = useState('');
  const [garminStatus, setGarminStatus] = useState('');
  const [garminConnected, setGarminConnected] = useState(false);
  const [hcStatus, setHcStatus] = useState('');
  const [hcReadings, setHcReadings] = useState<PhysioReading[]>([]); // FC de repos / HRV lues dans Health Connect (relues à chaque synchro, non stockées)
  const [coachFocusId, setCoachFocusId] = useState<string | null>(null); // sortie dont on parle au coach (depuis son rapport)

  // Bouton Retour d'Android : ferme ce qui est ouvert, sinon revient à Aujourd'hui, sinon réduit l'appli (un enregistrement continue)
  useBack(activeTab === 'activites' && activitesSubView === 'historique' && ficheOpen, () => setFicheOpen(false));
  const quickAddBox = useModal(showQuickAdd);
  useBack(showQuickAdd, () => setShowQuickAdd(false));
  useBack(showManualModal, () => setShowManualModal(false));
  useBack(showDeleteModal, closeDelete);
  useBack(showPrivacyModal, () => setShowPrivacyModal(false));
  const tabRef = useRef(activeTab); tabRef.current = activeTab;
  useEffect(() => {
    const handle = CapApp.addListener('backButton', () => {
      if (goBack()) return;
      if (tabRef.current !== 'accueil') setActiveTab('accueil'); else CapApp.minimizeApp();
    });
    return () => { handle.then((h) => h.remove()); };
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [undated, setUndated] = useState<ActivityRecord[]>([]); // fichiers sans date : ajoutés une fois le jour donné
  const backupInputRef = useRef<HTMLInputElement | null>(null);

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

  // Load workspace when user changes + pull cloud if configured
  useEffect(() => {
    if (!currentUser) {
      setWorkspace(null);
      return;
    }
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentUser));
    openLocalFor(currentUser.id);
    setCoachDay(readCoachDay());
    setWorkspace(null); // évite d'écrire l'espace du compte précédent sous l'identifiant du nouveau
    setLoadFailed(false); setSaveFailed(false); setRestoring(false);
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
    if (initialWs.activities[0]) {
      setSelectedActivityId(initialWs.activities[0].id);
      setReplayActivityId(initialWs.activities[0].id);
    }

    // Téléphone neuf ou appli réinstallée : les réglages du compte d'abord, sinon ALTYO reposerait ses questions
    if (canSyncCloud(currentUser) && !initialWs.profile.bodyAsked) {
      setRestoring(true);
      fetchSettings(currentUser.id).then((items) => {
        if (cancelled) return;
        setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...settingsPatch(items) } } : prev));
        setRestoring(false);
      });
    }

    if (canSyncCloud(currentUser)) {
      readCloud(currentUser, initialWs, () => cancelled);
    } else {
      setCloudStatus('local');
    }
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
    setActiveTab('accueil');
  };

  const handleAuthenticated = (profile: AthleteProfile) => {
    if (needsConsent(profile)) return setPendingUser(profile);
    setCurrentUser(profile);
    setActiveTab('accueil');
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
      setActiveTab('accueil');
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

  const goals = useMemo(() => withProgress(workspace?.goals ?? [], workspace?.activities ?? []), [workspace?.goals, workspace?.activities]);
  const metrics = useMemo(() => {
    if (!workspace) return null;
    return computeTrainingMetrics(workspace.activities, hrRefOf(workspace.profile, workspace.activities));
  }, [workspace]);

  const history = useMemo(
    () => (workspace ? formHistory(workspace.activities, hrRefOf(workspace.profile, workspace.activities)) : null),
    [workspace]
  );

  // Récupération : seulement les signaux réellement disponibles (aucune valeur par défaut inventée)
  // Points clés des GPX de courses cibles, affichés sur la carte avec leur source ; type « autre » s'il n'est pas reconnu
  const racePois = useMemo<PointOfInterest[]>(
    () =>
      (workspace?.goals ?? []).flatMap((g) =>
        (g.race?.keyPoints ?? []).map((k, i) => ({
          id: `race_${g.id}_${i}`, name: k.name, type: poiTypeFromText(k.type ?? k.name) ?? 'autre', lat: k.lat, lon: k.lon,
          source: `GPX course : ${g.race!.name}`, date: null
        }))
      ),
    [workspace?.goals]
  );
  // État de forme recalculé avec la ou les nouvelles activités (ACWR à jour), transmis à la proposition du coach
  const readinessWith = (acts: ActivityRecord[]) => {
    if (!workspace) return undefined;
    const m = computeTrainingMetrics(acts, hrRefOf(workspace.profile, acts));
    return readinessOf(m, workspace.wellness[0], Date.now(), mergeReadings(workspace.wellness, hcReadings));
  };
  const readiness = useMemo(
    () => (workspace && metrics ? readinessOf(metrics, workspace.wellness[0], Date.now(), mergeReadings(workspace.wellness, hcReadings)) : null),
    [workspace, metrics, hcReadings]
  );

  // Gemini explique une proposition à la demande (bouton) : la politique de confidentialité promet aucun envoi sans action de l'utilisateur
  const [explain, setExplain] = useState<{ id: string; error?: string } | null>(null);
  const handleExplainRec = async (rec: CoachRecommendation) => {
    if (!workspace) return;
    setExplain({ id: rec.id });
    try {
      const text = (await explainProposalWithGemini(rec, memoryForAi(workspace.coachMemory))).trim();
      setWorkspace((prev) => prev && { ...prev, recommendations: prev.recommendations.map((r) => (r.id === rec.id ? { ...r, aiExplanation: text } : r)) });
      setExplain(null);
    } catch (e: any) {
      setExplain({ id: rec.id, error: `Explication indisponible : ${errorText(e)}` });
    }
  };

  // Mot du coach Gemini : demandé par le sportif (jamais automatique), gardé pour la journée tant que le conseil des règles ne change pas
  // Conseil du jour « Pas aujourd'hui » : masqué jusqu'au lendemain (date + type de conseil)
  const [coachDay, setCoachDay] = useState<CoachDay | null>(readCoachDay);
  const handleCoachDay = async (rule: string) => {
    if (!workspace) return;
    const date = toIso(), owner = localOwner();
    setCoachDay({ date, rule, loading: true });
    try {
      const text = (await rephraseDailyWithGemini(rule, workspace.profile.coachStyle, memoryForAi(workspace.coachMemory))).trim();
      if (localOwner() !== owner) return; // compte changé entre-temps
      const v = { date, rule, text };
      setCoachDay(v);
      try { localStorage.setItem(COACH_DAY_KEY, JSON.stringify(v)); } catch { /* stockage indisponible : vaut pour cette ouverture */ }
    } catch (e: any) {
      setCoachDay({ date, rule, error: `Coach Gemini indisponible : ${errorText(e)}` });
    }
  };

  // Rappels « séance du jour » : reprogrammés à l'ouverture et à chaque changement du plan ou du réglage
  useEffect(() => {
    if (!workspace) return;
    syncReminders(workspace.sessions, reminder).then(setReminderStatus);
  }, [workspace?.sessions, reminder]);

  // Fusion anti-doublons (lot 1.1) + envoi cloud des nouvelles activités et des traces remplacées par une plus dense
  const applyMerge = (incoming: ActivityRecord[], merge: MergeResult) => {
    if (!workspace) return;
    setWorkspace((prev) => (prev ? { ...prev, activities: mergeActivities(prev.activities, incoming).activities } : prev));
    const toPush = [...merge.added, ...merge.replaced.map((r) => r.by)];
    if (toPush.length && canSyncCloud(workspace.profile)) {
      setCloudStatus('syncing');
      pushActivitiesToCloud(workspace.profile, toPush, merge.replaced.map((r) => r.old.hash)).finally(() =>
        setCloudStatus('synced')
      );
    }
  };

  /** Valide les séances prévues que ces sorties réalisent. Renvoie le plan à jour et la phrase à afficher (vide s'il n'y a rien). */
  const linkToPlan = (added: ActivityRecord[]): { sessions: PlannedSession[]; note: string } => {
    if (!workspace) return { sessions: [], note: '' };
    const { sessions, linked } = linkOutings(workspace.sessions, added);
    if (!linked.length) return { sessions, note: '' };
    setWorkspace((prev) => (prev ? { ...prev, sessions: linkOutings(prev.sessions, added).sessions } : prev));
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, linked);
    return { sessions, note: linked.length > 1 ? ` ${linked.length} séances du plan validées.` : ` Séance du plan validée : «\u00a0${linked[0].title}\u00a0».` };
  };

  /** Ce qu'un GPX contient en plus d'une sortie : points marqués (wpt) et itinéraire à suivre (rtept). Renvoie le bilan, vide s'il n'y a rien. */
  const importGpxExtras = async (file: File): Promise<string> => {
    if (!workspace || /\.fit$/i.test(file.name)) return '';
    const text = await file.text(), out: string[] = [];
    try {
      const found = poisFromGpx(text, file.name);
      if (found.length) {
        setWorkspace((prev) => (prev ? { ...prev, pois: mergePois(prev.pois ?? [], found).list } : prev));
        out.push(importedPoisText(mergePois(workspace.pois ?? [], found)));
      }
      if (isRouteOnlyGpx(text)) {
        const g = buildGuide(text), r = addGuide(workspace.guides ?? [], g);
        if (!r.error) setWorkspace((prev) => (prev ? { ...prev, guides: addGuide(prev.guides ?? [], g).list } : prev));
        out.push(r.error ?? `« ${g.name} » ajouté aux parcours à suivre (Carte › Parcours).`);
      }
    } catch { /* illisible : signalé par l'import de la sortie */ }
    return out.join(' ');
  };

  const handleGpxFilesUpload = async (files: FileList | null) => {
    if (!files || !workspace) return;
    const parsedFiles: ActivityRecord[] = [];
    const extras: string[] = [];
    const toDate: ActivityRecord[] = [];
    const failed: string[] = [];
    for (const file of Array.from(files)) {
      const parsed = await parseActivityUpload(file, workspace.profile.id, workspace.profile.primarySport);
      const extra = await importGpxExtras(file);
      if (extra) extras.push(extra);
      if (parsed && hasNoDate(parsed)) toDate.push(parsed);
      else if (parsed) parsedFiles.push(parsed);
      else if (!extra) failed.push(file.name);
    }
    if (toDate.length) setUndated((prev) => [...prev, ...toDate]);
    if (toDate.length && !parsedFiles.length && !failed.length && !extras.length) return; // la question suffit
    forgetDeleted(parsedFiles);
    const merge = mergeActivities(workspace.activities, parsedFiles);
    const { added } = merge;
    const skipped = merge.duplicates;
    applyMerge(parsedFiles, merge);
    const plan = linkToPlan(added);

    if (added.length > 0) {
      const latestRec = generateAdaptiveRecommendation(
        workspace.profile.id,
        workspace.profile.coachStyle,
        added[0],
        [...added, ...workspace.activities],
        plan.sessions,
        hrRefOf(workspace.profile, [...added, ...workspace.activities]),
        readinessWith([...added, ...workspace.activities])
      );
      setWorkspace((prev) =>
        prev ? { ...prev, recommendations: [latestRec, ...prev.recommendations] } : prev
      );
      setSelectedActivityId(added[0].id);
      setReplayActivityId(added[0].id);
    }

    const nothingElse = extras.length > 0 && !parsedFiles.length && !failed.length; // que des points ou un itinéraire : pas de « 0 activité »
    setImportBanner(nothingElse ? extras.join(' ') : pluriel(
      `${added.length} activité(s) importée(s)${skipped > 0 ? ` • ${skipped} doublon(s) détecté(s)${merge.replaced.length ? `, dont ${merge.replaced.length} remplacé(s) par une trace plus précise` : ''}` : ''}${failed.length ? ` • ${failed.length} illisible(s) ou sans GPS` : ''}`
    ) + (failed.length ? ` : ${failed.join(', ')}.` : '.') + plan.note + (extras.length ? ` ${extras.join(' ')}` : ''));
    setTimeout(() => setImportBanner(''), extras.length ? 9000 : 5000);
  };

  /** Réimportée à la main : la sortie n'est plus « supprimée ». */
  const forgetDeleted = (acts: ActivityRecord[]) =>
    setWorkspace((prev) => (prev?.deleted?.some((d) => acts.some((a) => wasDeleted(a, [d]))) ? { ...prev, deleted: prev.deleted.filter((d) => !acts.some((a) => wasDeleted(a, [d]))) } : prev));

  const handleWearableActivitiesImported = (
    incoming: ActivityRecord[],
    opts?: { history?: boolean; auto?: boolean }
  ): { imported: number; duplicates: number; undated: number; note: string } => {
    if (!workspace) return { imported: 0, duplicates: 0, undated: 0, note: '' };
    // Synchro ou historique complet : une sortie supprimée ne revient pas. Un fichier choisi à la main, si.
    if (opts?.auto || opts?.history) incoming = incoming.filter((a) => !wasDeleted(a, workspace.deleted));
    const newActs = incoming.filter((a) => !hasNoDate(a));
    if (!opts?.auto && !opts?.history) forgetDeleted(newActs);
    // Historique : des centaines de questions n'auraient pas de sens, l'écran dit combien de fichiers manquent
    if (!opts?.history && newActs.length < incoming.length) setUndated((prev) => [...prev, ...incoming.filter(hasNoDate)]);
    const merge = mergeActivities(workspace.activities, newActs);
    const unique = merge.added;
    const duplicates = merge.duplicates;
    applyMerge(newActs, merge);
    const plan = linkToPlan(unique);
    if (plan.note) banner(`${opts?.auto ? 'Sorties synchronisées.' : 'Sortie ajoutée.'}${plan.note}`);

    // Historique (export complet) : ni conseil sur une séance ancienne, ni progression des objectifs en cours
    if (unique.length > 0 && !opts?.history) {
      const rec = generateAdaptiveRecommendation(
        workspace.profile.id,
        workspace.profile.coachStyle,
        unique[0],
        [...unique, ...workspace.activities],
        plan.sessions,
        hrRefOf(workspace.profile, [...unique, ...workspace.activities]),
        readinessWith([...unique, ...workspace.activities])
      );
      setWorkspace((prev) =>
        prev ? { ...prev, recommendations: [rec, ...prev.recommendations] } : prev
      );
      setSelectedActivityId(unique[0].id);
      setReplayActivityId(unique[0].id);
    }
    return { imported: unique.length, duplicates, undated: incoming.length - newActs.length, note: plan.note };
  };

  const saveDated = (dated: ActivityRecord) => {
    const { imported, note } = handleWearableActivitiesImported([dated]);
    setUndated((prev) => prev.slice(1));
    setImportBanner(imported ? `« ${activityTitle(dated)} » ajoutée au ${fullDate(dated.date)}.${note}` : `« ${activityTitle(dated)} » est déjà dans ton journal à cette date.`);
    setTimeout(() => setImportBanner(''), 5000);
  };
  const undatedToRoute = (a: ActivityRecord): string | undefined => {
    const g = guideFromActivity(a), r = addGuide(workspace?.guides ?? [], g);
    if (r.error) return r.error;
    setWorkspace((prev) => (prev ? { ...prev, guides: addGuide(prev.guides ?? [], g).list } : prev));
    setUndated((prev) => prev.slice(1));
    setImportBanner(`« ${g.name} » ajouté aux parcours à suivre (Carte › Parcours).`);
    setTimeout(() => setImportBanner(''), 5000);
  };

  // L'écouteur Strava est installé une seule fois : il passe par ces refs pour voir l'état à jour
  const importActivitiesRef = useRef(handleWearableActivitiesImported);
  importActivitiesRef.current = handleWearableActivitiesImported;
  const profileRef = useRef(workspace?.profile);
  profileRef.current = workspace?.profile;

  const syncStrava = async () => {
    const profile = profileRef.current;
    if (!profile) return;
    try {
      setStravaStatus('Import des activités Strava…');
      const { activities: acts, stopped, unreadable } = await fetchNewStravaActivities(profile.id, (n) =>
        setStravaStatus(pluriel(`Import Strava : ${n} activité(s)…`))
      );
      // Un seul import groupé : les objectifs et recommandations sont calculés une fois sur l'ensemble
      const { imported, duplicates } = acts.length ? importActivitiesRef.current(acts, { auto: true }) : { imported: 0, duplicates: 0 };
      const summary = pluriel(`${imported} nouvelle(s) activité(s)` + (duplicates ? `, ${duplicates} déjà présente(s)` : ''));
      if (stopped && /non connecté/i.test(stopped)) localStorage.removeItem(stravaConnectedKey(profile.id));
      setStravaStatus((stopped ? `Import Strava interrompu après ${summary}. ${stopped}` : `Strava synchronisé : ${summary}.`) + unreadableText(unreadable));
      if (unreadable) setImportBanner(`Strava :${unreadableText(unreadable)}`);
    } catch (e: any) {
      setStravaStatus(`Échec import Strava : ${errorText(e)}`);
    }
  };

  const syncGarmin = async () => {
    const profile = profileRef.current;
    if (!profile) return;
    try {
      setGarminStatus('Réception des séances Garmin…');
      const { imported, duplicates, stopped, unreadable } = await syncGarminInbox(profile.id, (acts) => importActivitiesRef.current(acts, { auto: true }));
      const summary = pluriel(`${imported} nouvelle(s) séance(s)` + (duplicates ? `, ${duplicates} déjà présente(s)` : ''));
      if (stopped && /non connecté/i.test(stopped)) {
        localStorage.removeItem(garminConnectedKey(profile.id));
        setGarminConnected(false);
      }
      setGarminStatus((stopped ? `Réception Garmin interrompue après ${summary}. ${stopped}` : `Garmin synchronisé : ${summary}.`) + unreadableText(unreadable));
      if (unreadable) setImportBanner(`Garmin :${unreadableText(unreadable)}`);
    } catch (e: any) {
      setGarminStatus(`Échec de la réception Garmin : ${errorText(e)}`);
    }
  };

  const syncHealthConnect = async () => {
    const profile = profileRef.current;
    if (!profile) return;
    try {
      setHcStatus('Lecture de Health Connect…');
      const acts = await fetchHealthConnectActivities(profile.id, profile.primarySport);
      // Facultatif : un refus ou un échec n'affecte pas les séances ; le nombre de jours lus permet de vérifier sur le téléphone
      fetchHealthConnectBiometrics()
        .then((r) => { setHcReadings(r); if (r.length) setHcStatus((st) => `${st} · FC de repos / HRV : ${pluriel(`${r.length} jour(s) lu(s)`)}`); })
        .catch(() => {});
      const { imported, duplicates } = acts.length ? importActivitiesRef.current(acts, { auto: true }) : { imported: 0, duplicates: 0 };
      const pending = acts.filter((a) => a.hcRoutePending).length;
      setHcStatus(pluriel(
        `Health Connect synchronisé : ${imported} nouvelle(s) séance(s)` +
          (duplicates ? `, ${duplicates} déjà présente(s)` : '') +
          (pending ? `. ${pending} trace(s) GPS à autoriser : ouvre l’activité dans le Journal.` : '')
      ));
    } catch (e: any) {
      setHcStatus(`Échec Health Connect : ${errorText(e)}`);
    }
  };

  const handleConnectHealthConnect = async () => {
    const profile = profileRef.current;
    if (!profile) return;
    try {
      const problem = await connectHealthConnect(profile.id);
      if (problem) return setHcStatus(problem);
      await syncHealthConnect();
    } catch (e: any) {
      setHcStatus(`Échec Health Connect : ${errorText(e)}`);
    }
  };

  // Modification d'une séance (sport, phases de ski corrigées) : état local puis cloud (même clé track_hash : mise à jour)
  const handleActivitiesUpdate = (updated: ActivityRecord[]) => {
    const byId = new Map(updated.map((a) => [a.id, a]));
    setWorkspace((prev) => (prev ? { ...prev, activities: prev.activities.map((a) => byId.get(a.id) ?? a).sort((a, b) => b.date.localeCompare(a.date)) } : prev));
    const profile = profileRef.current;
    if (profile && canSyncCloud(profile)) pushActivitiesToCloud(profile, updated);
  };
  const handleActivityUpdate = (updated: ActivityRecord) => handleActivitiesUpdate([updated]);

  const banner = (text: string) => { setImportBanner(text); setTimeout(() => setImportBanner(''), 4000); };
  const handleDeleteActivity = (a: ActivityRecord) => {
    if (!window.confirm(`Supprimer « ${activityTitle(a)} » du ${fullDate(a.date)} ? Sa trace et son analyse seront effacées, et elle ne comptera plus dans tes statistiques ni tes défis.`)) return;
    setFicheOpen(false);
    setSelectedActivityId((id) => (id === a.id ? '' : id));
    setReplayActivityId((id) => (id === a.id ? '' : id));
    setCoachFocusId((id) => (id === a.id ? null : id));
    // La séance validée par cette sortie redevient prévue, sauf si un ressenti a été donné
    const unlink = (s: PlannedSession): PlannedSession => (s.completedActivityId !== a.id ? s : { ...s, completedActivityId: undefined, status: s.feedback || s.rpe ? s.status : 'planned' });
    setWorkspace((prev) => (prev ? {
      ...prev,
      activities: prev.activities.filter((x) => x.id !== a.id),
      sessions: prev.sessions.map(unlink),
      deleted: [...(prev.deleted ?? []), deletedOuting(a)]
    } : prev));
    forgetAnalysis(a.id);
    if (workspace && canSyncCloud(workspace.profile)) {
      pushActivitiesToCloud(workspace.profile, [], [a.hash]);
      const back = workspace.sessions.filter((s) => s.completedActivityId === a.id).map(unlink);
      if (back.length) pushSessionsToCloud(workspace.profile, back);
    }
    banner('Sortie supprimée.');
  };

  /** Retire des séances partout : agenda, propositions du coach qui les visent, compte en ligne. */
  const removeSessions = (gone: PlannedSession[], patch: Partial<UserWorkspace> = {}) => {
    const ids = new Set(gone.map((s) => s.id));
    setWorkspace((prev) => (prev ? {
      ...prev,
      sessions: prev.sessions.filter((s) => !ids.has(s.id)),
      recommendations: prev.recommendations.filter((r) => r.status !== 'pending' || !r.proposedAction.targetSessionId || !ids.has(r.proposedAction.targetSessionId)),
      ...patch,
      deleted: [...(prev.deleted ?? []), ...gone.map((s) => ({ id: s.id }))]
    } : prev));
    if (workspace) deleteSessionsFromCloud(workspace.profile, [...ids]);
  };
  const handleDeleteSession = (s: PlannedSession) => {
    if (!window.confirm(`Supprimer la séance « ${s.title} » du ${fmtDateFr(s.date)} ?`)) return;
    removeSessions([s]);
    banner('Séance supprimée.');
  };
  const handleDeleteProgram = (p: TrainingProgram) => {
    if (!workspace) return;
    const { programs, sessions, gone, missed } = withoutPrograms(workspace, [p.id], todayStr);
    if (!window.confirm(pluriel(`Supprimer le programme « ${p.title} »${gone.length ? ` et ses ${gone.length} séance(s) à venir` : ''} ? Les séances passées et tes sorties restent.`))) return;
    removeSessions(gone, { programs, sessions });
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, missed);
    banner('Programme supprimé.');
  };

  const handleFetchHcRoute = async (act: ActivityRecord) => {
    try {
      const full = await fetchHealthConnectRoute(act);
      if (!full) return setImportBanner('Trace GPS non autorisée ou indisponible dans Health Connect.');
      // Remplacement explicite : la distance du résumé peut différer de plus de 5 % de celle de la trace
      setWorkspace((prev) => (prev ? { ...prev, activities: prev.activities.map((a) => (a.id === act.id ? full : a)) } : prev));
      const profile = profileRef.current;
      if (profile && canSyncCloud(profile)) pushActivitiesToCloud(profile, [full], [act.hash]);
      setImportBanner(`Trace GPS récupérée : ${formatNumber(full.distanceKm)} km.`);
    } catch (e: any) {
      setImportBanner(`Échec de la récupération de la trace : ${errorText(e)}`);
    }
    setTimeout(() => setImportBanner(''), 5000);
  };

  // Clé personnelle Garmin : seulement les nouvelles séances (après un premier import complet), en silence sauf nouveauté ou clé refusée
  const activitiesRef = useRef(workspace?.activities ?? []);
  activitiesRef.current = workspace?.activities ?? [];
  const expiryShown = useRef(false); // rappel d'expiration : une fois par ouverture de l'appli
  const syncGarminPersonalAuto = async () => {
    const p = profileRef.current;
    if (!p) return;
    const key = await getSecret(garminPersonalKeyStore(p.id)); // coffre-fort du téléphone (lot 5)
    const last = localStorage.getItem(garminPersonalLastStore(p.id));
    if (!key) return;
    const warn = expiryWarning(localStorage.getItem(garminPersonalExpStore(p.id)));
    if (warn && !expiryShown.current) { expiryShown.current = true; setImportBanner(warn); setTimeout(() => setImportBanner(''), 8000); }
    if (!last) return;
    try {
      const r = await syncGarminPersonal({ key, userId: p.id, fallbackSport: p.primarySport, sinceDay: garminSinceDay(last), isKnown: knownStarts(activitiesRef.current) });
      const res = r.activities.length ? importActivitiesRef.current(r.activities, { auto: true }) : { imported: 0 };
      if (!r.stopped) localStorage.setItem(garminPersonalLastStore(p.id), new Date().toISOString());
      if (res.imported) { setImportBanner(pluriel(`Garmin : ${res.imported} nouvelle(s) séance(s).`)); setTimeout(() => setImportBanner(''), 5000); }
    } catch (e: any) {
      if (/refusé/.test(e?.message ?? '')) { setImportBanner(e.message); setTimeout(() => setImportBanner(''), 8000); }
    }
  };

  // Synchro automatique (Strava si connecté, Health Connect si autorisé) : à l'ouverture et au retour dans l'appli
  const lastAutoSync = useRef(0);
  const autoSyncRef = useRef<() => void>(() => undefined);
  autoSyncRef.current = () => {
    const p = profileRef.current;
    if (!p || p.isDemo || Date.now() - lastAutoSync.current < AUTO_SYNC_EVERY_MS) return;
    lastAutoSync.current = Date.now();
    if (stravaClientId && canSyncCloud(p) && localStorage.getItem(stravaConnectedKey(p.id))) syncStrava();
    if (garminEnabled && canSyncCloud(p) && localStorage.getItem(garminConnectedKey(p.id))) syncGarmin();
    if (isHealthConnectPlatform() && localStorage.getItem(hcEnabledKey(p.id))) syncHealthConnect();
    syncGarminPersonalAuto();
  };
  useEffect(() => {
    if (workspace?.profile.id) autoSyncRef.current();
  }, [workspace?.profile.id]);
  useEffect(() => {
    const handle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) autoSyncRef.current();
    });
    return () => {
      handle.then((h) => h.remove());
    };
  }, []);

  useEffect(
    () =>
      listenStravaCallback(async (code, error) => {
        if (!code) return setStravaStatus(error && error !== 'access_denied' ? errorText(error) : 'Connexion Strava annulée.');
        try {
          setStravaStatus('Connexion à Strava…');
          await exchangeStravaCode(code);
          if (profileRef.current) localStorage.setItem(stravaConnectedKey(profileRef.current.id), '1');
          await syncStrava();
        } catch (e: any) {
          setStravaStatus(`Échec connexion Strava : ${errorText(e)}`);
        }
      }),
    []
  );

  useEffect(
    () =>
      listenGarminCallback((result) => {
        const id = profileRef.current?.id;
        if (result === 'connected') {
          if (id) localStorage.setItem(garminConnectedKey(id), '1');
          setGarminConnected(true);
          // Pas d'historique en niveau Starter : seules les séances terminées après la connexion arrivent
          setGarminStatus('Garmin connecté. Tes prochaines séances (avec GPS) arriveront ici après leur synchronisation dans Garmin Connect. L’historique s’importe par fichier (.zip d’export, .fit, GPX/TCX).');
        } else {
          setGarminStatus(
            result === 'denied' ? 'Connexion Garmin refusée.' :
            result === 'expired' ? 'Connexion Garmin expirée (10 min) : recommence.' :
            'Échec de la connexion Garmin : recommence, ou vérifie la configuration (fiche de mise en service).'
          );
        }
      }),
    []
  );
  useEffect(() => {
    setGarminConnected(Boolean(workspace?.profile.id && localStorage.getItem(garminConnectedKey(workspace.profile.id))));
  }, [workspace?.profile.id]);

  const handleConnectGarmin = async () => {
    if (!workspace || !canSyncCloud(workspace.profile)) {
      setGarminStatus('La connexion Garmin demande un compte en ligne (pas le mode Démo ni un compte local).');
      return;
    }
    try {
      await openGarminAuthorization();
    } catch (e: any) {
      setGarminStatus(`Garmin indisponible : ${errorText(e)}`);
    }
  };

  const handleDisconnectGarmin = async () => {
    try {
      await disconnectGarmin();
      if (profileRef.current) localStorage.removeItem(garminConnectedKey(profileRef.current.id));
      setGarminConnected(false);
      setGarminStatus('Garmin déconnecté.');
    } catch (e: any) {
      setGarminStatus(`Échec de la déconnexion Garmin : ${errorText(e)}`);
    }
  };

  const handleConnectStrava = async () => {
    if (!workspace || !canSyncCloud(workspace.profile)) {
      setStravaStatus('La connexion Strava demande un compte en ligne (pas le mode Démo ni un compte local).');
      return;
    }
    try {
      await openStravaAuthorization();
    } catch (e: any) {
      setStravaStatus(errorText(e));
    }
  };

  const handleAddManualActivity = (newAct: ActivityRecord) => {
    if (!workspace) return;
    const plan = linkToPlan([newAct]);
    const rec = generateAdaptiveRecommendation(
      workspace.profile.id,
      workspace.profile.coachStyle,
      newAct,
      [newAct, ...workspace.activities],
      plan.sessions,
      hrRefOf(workspace.profile, [newAct, ...workspace.activities]),
      readinessWith([newAct, ...workspace.activities])
    );
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            activities: [newAct, ...prev.activities].sort((a, b) => b.date.localeCompare(a.date)),
            recommendations: [rec, ...prev.recommendations]
          }
        : prev
    );
    if (canSyncCloud(workspace.profile)) {
      pushActivitiesToCloud(workspace.profile, [newAct]);
    }
    setShowManualModal(false);
    setImportBanner(`Séance ajoutée au journal.${plan.note}`);
    setTimeout(() => setImportBanner(''), 4000);
  };

  const handleAddAdvised = (session: PlannedSession) => {
    if (!workspace) return;
    haptic();
    setWorkspace((prev) => (prev ? { ...prev, sessions: [...prev.sessions, session].sort((a, b) => a.date.localeCompare(b.date)) } : prev));
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, [session]);
  };

  const saveRace = (race: GoalItem) => setWorkspace((prev) => (prev ? { ...prev, goals: withRace(prev.goals, race) } : prev));
  const handleDeleteRace = (g: GoalItem) => {
    if (!window.confirm(`Supprimer la course « ${g.title} » ? Les programmes et les séances déjà prévus restent.`)) return;
    setWorkspace((prev) => (prev ? { ...prev, goals: prev.goals.filter((x) => x.id !== g.id) } : prev));
    if (programForm.progRace?.id === g.id) programForm.setProgRace(null);
    banner('Course supprimée.');
  };

  const handleConfirmDraft = (replace: boolean) => {
    if (!workspace || !draftPlan) return;
    const { program, sessions, race } = draftPlan;
    if (replace) {
      const old = withoutPrograms(workspace, currentPlanIds, todayStr);
      removeSessions(old.gone, { programs: old.programs, sessions: old.sessions });
      if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, old.missed);
    }
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            programs: [program, ...prev.programs],
            goals: race ? withRace(prev.goals, race) : prev.goals,
            sessions: [...prev.sessions, ...sessions].sort((a, b) => a.date.localeCompare(b.date))
          }
        : prev
    );

    if (canSyncCloud(workspace.profile)) {
      pushSessionsToCloud(workspace.profile, sessions);
    }
    setDraftPlan(null);
    programForm.setProgRace(null); // le programme suivant ne doit pas modifier cette course
    setPlanSubView('calendrier');
    setImportBanner(`Programme "${program.title}" enregistré (${sessions.length} séances planifiées).`);
    setTimeout(() => setImportBanner(''), 4500);
  };

  const handleRecalibrate = (next: PlannedSession[], message = 'Plan recalé.') => {
    if (!workspace) return;
    setWorkspace((prev) => (prev ? { ...prev, sessions: next } : prev));
    // Les séances changées seulement : renvoyer tout le plan écraserait ce que l'autre téléphone a modifié
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, next.filter((s) => !workspace.sessions.includes(s)));
    setImportBanner(message);
    setTimeout(() => setImportBanner(''), 3500);
  };

  /** Séance du jour : version facile, autre sport, ou retour à celle qui était prévue. */
  const handleSwapSession = (changed: PlannedSession) => {
    if (!workspace) return;
    haptic();
    setWorkspace((prev) => (prev ? { ...prev, sessions: prev.sessions.map((x) => (x.id === changed.id ? changed : x)) } : prev));
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, [changed]);
  };

  const handleExportIcs = () => {
    if (!workspace) return;
    downloadBlob(new Blob([planToIcs(workspace.sessions, todayStr, (sp) => getSportById(sp).label)], { type: 'text/calendar;charset=utf-8' }), `altyo-plan-${todayStr}.ics`);
  };
  const handleExportCsv = () => {
    if (!workspace) return;
    downloadBlob(new Blob([activitiesToCsv(workspace.activities, (sp) => getSportById(sp).label)], { type: 'text/csv;charset=utf-8' }), `altyo-sorties-${todayStr}.csv`);
  };

  const handleApplyRecommendation = (rec: CoachRecommendation, accept: boolean) => {
    if (!workspace) return;
    setWorkspace((prev) => {
      if (!prev) return prev;
      let updatedSessions = [...prev.sessions];
      if (accept && rec.proposedAction.targetSessionId) {
        updatedSessions = updatedSessions.map((s) => (s.id === rec.proposedAction.targetSessionId ? applyProposalToSession(s, rec.proposedAction) : s));
      }
      return {
        ...prev,
        sessions: updatedSessions,
        recommendations: prev.recommendations.map((r) =>
          r.id === rec.id ? { ...r, status: accept ? 'accepted' : 'rejected' } : r
        )
      };
    });
    const target = accept ? workspace.sessions.find((s) => s.id === rec.proposedAction.targetSessionId) : undefined;
    if (target && canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, [applyProposalToSession(target, rec.proposedAction)]);
  };

  // Valider une séance (avec l'avis éventuel) ou annuler ; un avis « trop dure / pas pu finir / trop facile »
  // ajoute une proposition d'ajustement de la prochaine séance du même genre, à accepter ou refuser
  const handleToggleSessionStatus = (sessionId: string, feedback?: SessionFeedback, felt?: SessionFelt) => {
    if (!workspace) return;
    haptic();
    const updated = workspace.sessions.map((s) =>
      s.id !== sessionId ? s : s.status === 'completed' && !feedback && !felt ? { ...s, status: 'planned' as const, completedActivityId: undefined, feedback: undefined, rpe: undefined, pain: undefined } : { ...s, status: 'completed' as const, feedback, rpe: felt?.rpe, pain: felt?.pain }
    );
    const done = updated.find((s) => s.id === sessionId);
    // Le ressenti va aussi sur la sortie de la séance (liée, sinon même jour et même sport) : charge de secours quand la FC manque
    const linked = done && (workspace.activities.find((x) => x.id === done.completedActivityId)
      ?? workspace.activities.find((x) => x.date.slice(0, 10) === done.date && x.sport === done.sport));
    const rpe = done?.status === 'completed' ? done.rpe : undefined;
    const rec = done?.status === 'completed' ? feedbackProposal(done, updated, { userId: workspace.profile.id, style: workspace.profile.coachStyle, readiness: readiness ?? undefined }) : null;
    setWorkspace((prev) => (prev ? { ...prev, sessions: updated, activities: linked ? prev.activities.map((x) => (x.id === linked.id ? { ...x, rpe } : x)) : prev.activities, recommendations: rec ? [rec, ...prev.recommendations] : prev.recommendations } : prev));
    if (done && canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, [done]);
    if (feedback && feedback !== 'ok') {
      setImportBanner(
        rec ? `Proposition du coach : ${rec.proposedAction.label}. À accepter ou refuser dans le Coach.`
        : feedback === 'easy' ? 'Noté. Si la prochaine séance du même genre te paraît aussi facile, ALTYO proposera de l’allonger.'
        : 'Noté. Aucune séance du même genre n’est prévue : rien à ajuster pour l’instant.'
      );
      setTimeout(() => setImportBanner(''), 5000);
    }
  };

  const handleAddLibrarySessionToTomorrow = (tpl: PlannedSession) => {
    if (!workspace) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const cloned: PlannedSession = {
      ...tpl,
      id: crypto.randomUUID(),
      userId: workspace.profile.id,
      date: toIso(tomorrow),
      status: 'planned'
    };
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            sessions: [...prev.sessions, cloned].sort((a, b) => a.date.localeCompare(b.date))
          }
        : prev
    );
    if (canSyncCloud(workspace.profile)) {
      pushSessionsToCloud(workspace.profile, [cloned]);
    }
    setPlanSubView('calendrier');
    setImportBanner(`Séance "${tpl.title}" ajoutée au planning de demain.`);
    setTimeout(() => setImportBanner(''), 3500);
  };

  // Un seul enregistrement pour le journal complet (Coach › Bien-être) et la saisie rapide de l'accueil
  const saveWellnessEntry = (entry: WellnessEntry) => {
    haptic();
    setWorkspace((prev) => (prev ? { ...prev, wellness: [entry, ...prev.wellness.filter((w) => w.date !== entry.date)] } : prev));
    setImportBanner('C’est noté. Le conseil du jour en tient compte.');
    setTimeout(() => setImportBanner(''), 3500);
  };

  const handleExportBackupJson = () => {
    if (!workspace) return;
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // Nom ASCII : Chromium/WebView rejette les noms avec accents ou parenthèses (fichier nommé « download »).
    const slug = workspace.profile.fullName.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.download = `altyo-backup-${slug}-${toIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Révocation différée : révoquée immédiatement, le nom de fichier était perdu (« download »).
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupState(markBackup());
  };

  const handleImportBackupJson = async (files: FileList | null) => {
    if (!files || !files[0] || !workspace) return;
    try {
      const text = await files[0].text();
      const parsed = JSON.parse(text) as Partial<UserWorkspace>;
      if (!Array.isArray(parsed.activities) || !Array.isArray(parsed.sessions)) {
        setImportBanner('Fichier de sauvegarde ALTYO invalide.');
        return;
      }
      const now = workspace.activities.length;
      if (now && !window.confirm(pluriel(`Remplacer tes données actuelles (${now} sortie(s)) par cette sauvegarde (${parsed.activities.length} sortie(s)) ? Ce qui n’est pas dans la sauvegarde sera perdu.`))) return;
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              activities: parsed.activities || prev.activities,
              sessions: parsed.sessions || prev.sessions,
              programs: parsed.programs || prev.programs,
              deleted: parsed.deleted, // la sauvegarde fait foi : ce qu'elle contient n'est pas supprimé
              goals: parsed.goals || prev.goals,
              wellness: parsed.wellness || prev.wellness,
              pois: parsed.pois || prev.pois,
              coachMemory: parsed.coachMemory || prev.coachMemory,
              gear: parsed.gear || prev.gear,
              guides: parsed.guides || prev.guides,
              homeVersion: parsed.homeVersion || prev.homeVersion
            }
          : prev
      );
      updateProfile({ ...profileFromBackup(parsed.profile), bodyAsked: true }); // année de naissance, repères, thème… : la restauration les oubliait
      setImportBanner('Sauvegarde restaurée : sorties, plan et réglages.');
      setTimeout(() => setImportBanner(''), 4000);
    } catch {
      setImportBanner('Impossible de lire le fichier JSON.');
    }
  };

  // Compte en ligne : reprend les données d'un compte local de ce téléphone (rien d'écrasé, doublons ignorés)
  const handleImportLocalAccount = async (localId: string): Promise<string> => {
    const local = await loadWorkspace<Partial<UserWorkspace>>(localId);
    if (!local || !workspace) return 'Aucune donnée trouvée pour ce compte local.';
    const { merged, added } = mergeWorkspaces(workspace, local);
    setWorkspace(merged);
    // Les ajouts sont en fin de liste : on n'envoie au serveur que ceux-là
    if (added.activities) await pushActivitiesToCloud(workspace.profile, merged.activities.slice(workspace.activities.length));
    if (added.sessions) await pushSessionsToCloud(workspace.profile, merged.sessions.slice(workspace.sessions.length));
    const n = (k: keyof typeof added) => added[k] ?? 0;
    return Object.keys(added).length
      ? pluriel(`Importé : ${n('activities')} sortie(s), ${n('sessions')} séance(s), ${n('wellness')} jour(s) de journal, ${n('goals')} course(s) et défi(s). Le compte local reste intact sur ce téléphone.`)
      : 'Tout était déjà dans ce compte : rien à importer.';
  };

  const sessionLibrary = useMemo(() => {
    if (!workspace) return [];
    const all = generateSessionLibrary(workspace.profile.id);
    const sport = libSportFilter ?? workspace.profile.primarySport;
    return sport === 'all' ? all : all.filter((s) => s.sport === sport);
  }, [workspace, libSportFilter]);

  if (currentUser && !workspace && loadFailed) {
    return (
      <div role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 bg-slate-950 text-slate-200 text-sm text-center">
        <p className="text-base font-semibold text-slate-100">Tes données n’ont pas pu être lues sur ce téléphone.</p>
        <p className="max-w-sm">Rien n’a été effacé. Réessaie ; si le message revient, libère un peu d’espace, redémarre le téléphone et ne désinstalle pas ALTYO.</p>
        <button type="button" onClick={() => window.location.reload()} className="min-h-[48px] px-5 rounded-xl bg-sky-500 text-slate-950 font-semibold">Réessayer</button>
      </div>
    );
  }
  if (currentUser && !workspace) {
    return (
      <div role="status" className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Chargement de tes données…
      </div>
    );
  }

  if (pendingUser) {
    return <ConsentScreen fullName={pendingUser.fullName} onAccept={() => handleConsent(true)} onRefuse={() => handleConsent(false)} />;
  }

  // Déjà connecté, données en cours de lecture : squelette au lieu d'un éclair de l'écran de connexion
  if (currentUser && (!workspace || !metrics)) {
    return (
      <div role="status" aria-label="Chargement de tes données" className="min-h-screen bg-slate-950 p-4 space-y-4 max-w-5xl mx-auto">
        <div className="h-12 w-40 rounded-xl bg-slate-800/60 animate-pulse" />
        <div className="h-48 rounded-3xl bg-slate-800/60 animate-pulse" />
        <div className="h-14 rounded-2xl bg-slate-800/60 animate-pulse" />
        <div className="h-32 rounded-3xl bg-slate-800/60 animate-pulse" />
      </div>
    );
  }
  if (!currentUser || !workspace || !metrics) {
    return <AuthGate onAuthenticated={handleAuthenticated} onEnterDemo={handleEnterDemo} />;
  }

  // Première connexion : quatre questions facultatives, une seule fois (jamais en démo)
  if (!workspace.profile.isDemo && !workspace.profile.bodyAsked) {
    if (restoring) return <div role="status" className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-4 text-sm">Récupération de tes réglages…</div>;
    return (
      <BodyProfileScreen
        firstName={workspace.profile.fullName.split(' ')[0]}
        notice={importBanner}
        onRestore={handleImportBackupJson}
        onDone={(fields) => updateProfile({ ...fields, bodyAsked: true })}
      />
    );
  }

  // Raccourcis partagés par les écrans
  const openCoach = () => { setActiveTab('forme'); setFormeSubView('coach'); };
  const openWellness = () => { setActiveTab('forme'); setFormeSubView('bienetre'); };
  const openPlan = (view: typeof planSubView) => { setActiveTab('plan'); setPlanSubView(view); };
  const openActivity = (id: string) => { setSelectedActivityId(id); setFicheOpen(true); setActiveTab('activites'); setActivitesSubView('historique'); };
  const openReplay = (id: string) => { setReplayActivityId(id); setCartesMode('replay'); setActiveTab('carte'); };

  const pendingRecs = workspace.recommendations.filter((r) => r.status === 'pending');
  const startRecording = () => { haptic(); setActiveTab('activites'); setFicheOpen(false); setActivitesSubView('gps'); };
  const todayStr = toIso(); // date locale : en UTC, la journée changeait à 1 h du matin en hiver
  const currentPlanIds = [...new Set(workspace.sessions.filter((s) => s.status === 'planned' && s.date >= todayStr).flatMap((s) => s.programId ?? []))]; // programmes encore en cours
  const selectedActivity =
    workspace.activities.find((a) => a.id === selectedActivityId) || workspace.activities[0] || null;

  const todayWellness = workspace.wellness.find((w) => w.date === todayStr);
  const { due: backupDue, daysSince: backupDays } = backupStatus(backupState, workspace.activities.length > 0);
  const refs = { vmaKmh: workspace.profile.vmaKmh, ftpWatts: workspace.profile.ftpWatts, thresholdPaceSecKm: workspace.profile.thresholdPaceSecKm };
  const refPill = (what: 'VMA' | 'FTP') => (
    <button type="button" onClick={() => { setActiveTab('plan'); setPlanSubView('bibliotheque'); }} className="min-h-[44px] px-4 rounded-full border border-slate-600 text-sm font-semibold text-slate-200 hover:bg-slate-800">
      Calculer ma {what} →
    </button>
  );
  // Déroulé précis de la séance (blocs, durées, cibles) ; repère manquant : un lien qui ouvre directement le calcul
  const sessionDetail = (s: PlannedSession): React.ReactNode => {
    const ref = needsRef(s.sport);
    const missing = ref === 'vma' ? !refs.vmaKmh && !refs.thresholdPaceSecKm : ref === 'ftp' ? !refs.ftpWatts : false;
    const refLink = missing ? refPill(ref === 'vma' ? 'VMA' : 'FTP') : null;
    const outing = s.completedActivityId ? workspace.activities.find((a) => a.id === s.completedActivityId) : undefined;
    return (
      <>
        {outing && <button type="button" onClick={() => openActivity(outing.id)} className="min-h-[44px] text-left text-sm text-emerald-300 underline underline-offset-2 nom">Faite avec « {activityTitle(outing)} »{outing.distanceKm ? `, ${kmText(outing.distanceKm)}` : ''}</button>}
        <SessionDetail session={s} refs={{ ...refs, maxHr: workspace.profile.maxHr }} refLink={refLink} />
      </>
    );
  };

  const dayAdvice = dailyAdvice(adviceFacts({ today: todayStr, activities: workspace.activities, sessions: workspace.sessions, load: metrics, readiness }), todayStr);
  const weekWord = (() => {
    const target = workspace.profile.weeklyHoursSet ? workspace.profile.weeklyHoursTarget : 0;
    const version = workspace.homeVersion ?? 'neutre';
    const done = Math.round(buildWeeklySummary(workspace.activities, weekStart(todayStr)).hours * 60) / 60; // à la minute : 3 × 2 h font bien 6 h
    const phrase = homePhrase(
      { historyDays: metrics.historyDays, acwr: metrics.acwr, tsb: metrics.tsb, readiness: readiness ? readiness.state : 'indisponible', weekHours: done, recentHours: metrics.weeklyHours, targetHours: target, advice: dayAdvice.kind },
      version, workspace.profile.coachStyle
    );
    const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0;
    const advice = sessionAdvice(phrase.situation, workspace.sessions.find((x) => x.date === todayStr && x.status !== 'completed'));
    const rule = advice ? `${phrase.text} ${advice}` : phrase.text;
    return { target, version, phrase, pct, advice, rule, fromGemini: coachDay && coachDay.date === todayStr && coachDay.rule === rule ? coachDay : null };
  })();

  // Accueil : la séance du jour et les chiffres clés des lignes repliées
  const firstName = workspace.profile.fullName.split(' ')[0];
  const todaySession = workspace.sessions.find((x) => x.date === todayStr && x.status === 'planned');
  const nextRace = goals.filter((g) => isRace(g) && g.deadline >= todayStr).sort((x, y) => x.deadline.localeCompare(y.deadline))[0];
  const challenges = goals.filter((g) => !isRace(g)).length;
  const countdown = (date: string) => (date === todayStr ? 'jour J' : `J-${daysUntil(date, todayStr)}`);
  const weekDone = weeksSoFar(workspace.activities, todayStr).cur.hours;
  const weekText = `${formatDuration(weekDone * 3600)}${weekWord.target > 0 ? ` sur ${formatDuration(weekWord.target * 3600)}` : ''}`;
  const tracked = workspace.activities.find((a) => a.points.length > 0);
  const firstTrackPoint = tracked ? { lat: tracked.points[0].lat, lon: tracked.points[0].lon } : null; // sinon, départ de la dernière sortie avec trace

  const analysisCtx: AnalysisContext = {
    activities: workspace.activities,
    sessions: workspace.sessions,
    maxHr: hrRefOf(workspace.profile, workspace.activities),
    coachStyle: workspace.profile.coachStyle,
    canAI: canSyncCloud(workspace.profile)
  };
  const coachFocus = coachFocusId ? workspace.activities.find((x) => x.id === coachFocusId) : undefined;
  const chatInputs: ChatInputs = {
    activities: workspace.activities,
    sessions: workspace.sessions,
    maxHr: hrMax(analysisCtx.maxHr), // vers Gemini : la FC max seule, jamais la FC de repos
    week: metrics,
    memory: memoryForAi(workspace.coachMemory),
    today: todayStr,
    focus: coachFocus
      ? { activity: coachFocus, analysis: (() => { const st = analysisState(coachFocus.id, factsHash(buildSessionFacts(coachFocus, workspace.activities, workspace.sessions, analysisCtx.maxHr))); return st.status === 'ready' || st.status === 'stale' ? st.analysis : null; })() }
      : null
  };

  return (
    <div className="min-h-screen text-slate-100 pb-24">
      <AutoAnalysis ctx={analysisCtx} />
      {/* Header épuré & tactile */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 py-3 safe-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img src={pictogramme} alt="" aria-hidden="true" className="h-10 w-auto" />
            <div>
              <div className="flex items-center gap-2">
                <img src={motAltyo} alt="ALTYO" className="h-4 w-auto" />
                {workspace.profile.isDemo && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium">
                    Mode Démo
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!online && (
              <span role="status" className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300">
                <CloudOff className="w-3.5 h-3.5" aria-hidden="true" /> Hors ligne
              </span>
            )}
            <span
              title={
                cloudStatus === 'synced'
                  ? 'Compte en ligne'
                  : cloudStatus === 'syncing'
                  ? 'Synchronisation en cours...'
                  : 'Stockage local hors-ligne'
              }
              className="hidden sm:inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-slate-400"
            >
              {cloudStatus === 'local' ? (
                <><CloudOff className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" /> Compte local</>
              ) : (
                <><Cloud className="w-3.5 h-3.5 text-emerald-400" /> Cloud</>
              )}
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept=".gpx,.tcx,.fit"
              multiple
              className="hidden"
              onChange={(e) => { void handleGpxFilesUpload(e.target.files); e.target.value = ''; /* le même fichier peut être rechoisi */ }}
            />
            {/* Recherche globale : sommets, itinéraires, sorties */}
            <button
              type="button"
              onClick={() => setShowSearch(true)}
              aria-label="Rechercher un sommet, un itinéraire ou une sortie"
              className="w-12 h-12 rounded-full border bg-slate-900 border-slate-800 text-slate-300 hover:text-white flex items-center justify-center"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Moi (profil) : en haut à droite ; le coach est dans Aujourd'hui */}
            <button
              type="button"
              onClick={() => setActiveTab('profil')}
              aria-label={backupDue ? 'Moi (profil), une sauvegarde est à faire' : 'Moi (profil)'}
              aria-current={activeTab === 'profil' ? 'page' : undefined}
              className={`relative w-12 h-12 rounded-full border flex items-center justify-center transition ${
                activeTab === 'profil' ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <User className="w-5 h-5" aria-hidden="true" />
              {backupDue && <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-slate-950" />}
            </button>
          </div>
        </div>
      </header>

      {saveFailed && (
        <div className="max-w-5xl mx-auto px-4 pt-3">
          <div role="alert" className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-sm text-amber-300 space-y-2">
            <p>Tes dernières données n’ont pas pu être enregistrées sur ce téléphone (stockage plein ?). Exporte une sauvegarde avant de fermer ALTYO, puis libère de l’espace.</p>
            <button type="button" onClick={handleExportBackupJson} className="min-h-[44px] px-4 rounded-xl border border-amber-500/50 font-semibold">Exporter ma sauvegarde</button>
          </div>
        </div>
      )}

      {importBanner && (
        <div className="max-w-5xl mx-auto px-4 pt-3">
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between gap-2">
            <span>{importBanner}</span>
            <button type="button" onClick={() => setImportBanner('')} className="text-emerald-200 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 py-5 space-y-5">
        {/* ==================== 1. ACCUEIL (COCKPIT DU JOUR) ==================== */}
        {activeTab === 'accueil' && (
          <div className="space-y-3">
            {welcomeLater !== workspace.profile.id && !workspace.profile.isDemo && !workspace.activities.length && !workspace.sessions.length && !workspace.programs.length ? (
              <WelcomeCard firstName={firstName} onImport={() => fileInputRef.current?.click()} onLater={() => { setWelcomeLater(workspace.profile.id); window.scrollTo(0, 0); }}
                onAim={(aim) => { startProgram(programForm, aim, workspace.profile.primarySport); openPlan('generateur'); window.scrollTo(0, 0); }} />
            ) : (
            <>
            {/* Salutation, ou grande image de tête dans un thème à image */}
            {currentTemplate() ? (
              <TemplateHero template={currentTemplate()!} date={new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                firstName={firstName} session={todaySession}
                weeks={weekHours(workspace.activities, workspace.sessions, todayStr)} onStart={startRecording}
                caution={['douleur', 'surcharge', 'reprise', 'denivele', 'prudence'].includes(weekWord.phrase.situation)} />
            ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-slate-400 first-letter:capitalize">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                <h1 className="text-2xl font-bold leading-tight nom">Bonjour {firstName}</h1>
              </div>
              {nextRace && <button type="button" onClick={() => openPlan('generateur')} aria-label={`${nextRace.title}, ${nextRace.deadline === todayStr ? 'aujourd’hui' : pluriel(`dans ${daysUntil(nextRace.deadline, todayStr)} jour(s)`)}`}
                className="shrink-0 min-h-[44px] px-3 rounded-full border border-slate-700 text-sm text-slate-200 inline-flex items-center gap-1.5 tabular-nums"><Flag className="w-3.5 h-3.5" aria-hidden="true" /> Course {countdown(nextRace.deadline)}</button>}
            </div>
            )}

            <MissedCard sessions={workspace.sessions} today={todayStr} onApply={handleRecalibrate} />

            <NextSessionCard
              today={todaySession}
              other={todaySession ? otherVersion(todaySession, workspace.activities, todayStr) : null}
              done={workspace.sessions.some((x) => x.date === todayStr && x.status === 'completed')}
              next={workspace.sessions.filter((x) => x.status === 'planned' && x.date > todayStr).sort((x, y) => x.date.localeCompare(y.date))[0]}
              hasProgram={currentPlanIds.length > 0}
              hero={!!currentTemplate()}
              advice={dayAdvice}
              steps={(x) => sessionSteps(x, { ...refs, maxHr: workspace.profile.maxHr })}
              detail={sessionDetail}
              missingRef={needsRef(workspace.profile.primarySport) === 'vma' && !refs.vmaKmh && !refs.thresholdPaceSecKm && refPill('VMA')}
              onStart={startRecording}
              onSwap={handleSwapSession}
              onAdd={(x, conseil) => handleAddAdvised({
                id: crypto.randomUUID(), userId: workspace.profile.id, date: todayStr, sport: workspace.profile.primarySport, title: x.title, sessionType: x.sessionType,
                phase: x.zone === 'Z1' ? 'recuperation' : 'developpement', targetDurationMin: x.durationMin, intensityZone: x.zone,
                targetLoad: Math.round(x.durationMin * (x.zone === 'Z1' ? 0.6 : 0.85)), description: `Proposée par le conseil du jour : ${conseil}`, status: 'planned'
              })}
              onValidate={handleToggleSessionStatus}
              onAgenda={() => openPlan('calendrier')}
              onCreate={() => openPlan('generateur')}
            />

            {/* Ressenti en une touche : disparaît dès qu'il est noté */}
            {todayWellness?.fatigueScore == null && (
              <QuickWellness onSave={(q) => saveWellnessEntry({ ...todayWellness, date: todayStr, ...q })} onMore={openWellness} />
            )}

            {dayAdvice.conditions && (
              <button type="button" onClick={() => { const d = document.getElementById('conditions') as HTMLDetailsElement | null; if (d) { d.open = true; d.scrollIntoView(); } }}
                className="w-full min-h-[52px] rounded-xl border border-amber-500/40 px-3 py-2.5 flex items-center gap-2.5 text-left text-sm text-amber-300">
                <Mountain className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="flex-1">En montagne, consulte la météo et le bulletin avalanche du jour. Dans le doute, renonce.</span>
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            )}

            {pendingRecs[0] && <PendingAdvice rec={pendingRecs[0]} coachStyle={workspace.profile.coachStyle} onOpen={openCoach} onDecide={handleApplyRecommendation} />}

            {/* Le reste, replié : un titre et son chiffre clé */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4 divide-y divide-slate-800">
              <Fold title="Ta semaine" value={weekText}>
                <WeekStrip sessions={workspace.sessions} activities={workspace.activities} onOpen={() => openPlan('calendrier')} />
                <WeekCard word={weekWord} activities={workspace.activities} today={todayStr} />
              </Fold>
              <Fold title="Ta forme" value={{ normal: 'Normale', prudence: 'Prudence', recuperation: 'Récupération conseillée', indisponible: 'Pas assez de données' }[readiness?.state ?? 'indisponible']}>
                {readiness && <ReadinessCard readiness={readiness} />}
                <FormeEnClair metrics={metrics} />
                <button type="button" onClick={openWellness} className="min-h-[48px] px-4 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">Sommeil, courbatures, FC de repos</button>
              </Fold>
              <Fold id="conditions" title="Conditions du jour" value="Météo et avalanches">
                <ConditionsCard position={lastPosition() ?? firstTrackPoint} />
              </Fold>
              <Fold title="Dernière sortie" value={workspace.activities[0] ? [kmText(workspace.activities[0].distanceKm), knownGain(workspace.activities[0]) !== null && gainText(workspace.activities[0])].filter(Boolean).join(' · ') : 'Aucune'}>
                <LastActivityCard
                  activity={workspace.activities[0]}
                  hrRef={hrRefOf(workspace.profile, workspace.activities)}
                  ctx={analysisCtx}
                  onHistory={() => { setActiveTab('activites'); setFicheOpen(false); setActivitesSubView('historique'); }}
                  onOpen={openActivity}
                  onReplay={openReplay}
                  onImport={() => fileInputRef.current?.click()}
                />
              </Fold>
              <Fold title="Course et défis" value={[nextRace && `Course ${countdown(nextRace.deadline)}`, challenges && pluriel(`${challenges} défi(s)`)].filter(Boolean).join(' · ') || 'Aucun'}>
                <ActiveGoalsCard goals={goals} today={todayStr} onRaces={() => openPlan('generateur')} onManage={() => { setActiveTab('profil'); setProfilSubView('objectifs'); }} />
              </Fold>
              <button type="button" onClick={openCoach} className="w-full min-h-[52px] flex items-center gap-2 text-left text-sm">
                <span className="font-semibold">Demander au coach</span>
                <span className="ml-auto text-amber-300">{pendingRecs.length > 0 && `${pendingRecs.length} à valider`}</span>
                <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </div>
            </>
            )}

            <GearAlerts gear={workspace.gear ?? []} activities={workspace.activities} />

          </div>
        )}

        {/* ==================== 2. PLAN (CALENDRIER / GÉNÉRATEUR / BIBLIOTHÈQUE) ==================== */}
        {activeTab === 'plan' && (
          <div className="space-y-4">
            <SegmentedTabs label="Plan" value={planSubView} onChange={setPlanSubView} tabs={[{ id: 'calendrier', label: 'Agenda' }, { id: 'generateur', label: 'Programme' }, { id: 'bibliotheque', label: 'Séances types' }] as const} />

            {planSubView === 'calendrier' && (
              <AgendaPanel
                program={workspace.programs[0]}
                sessions={workspace.sessions}
                activities={workspace.activities}
                fresh={readiness?.state === 'normal'}
                today={todayStr}
                history={history}
                detail={sessionDetail}
                onExport={handleExportIcs}
                onCreate={() => setPlanSubView('generateur')}
                onRecalibrate={handleRecalibrate}
                onToggle={handleToggleSessionStatus}
                onDelete={handleDeleteSession}
              />
            )}

            {planSubView === 'generateur' && draftPlan && (
              <PlanPreview
                title={draftPlan.program.title}
                sessions={draftPlan.sessions}
                warnings={planWarnings(draftPlan.program, draftPlan.sessions, todayStr)}
                current={sessionsToCome(workspace.sessions, todayStr, currentPlanIds).length}
                sportLabel={(sp) => getSportById(sp).label}
                onChange={(s) => setDraftPlan((d) => (d ? { ...d, sessions: s } : d))}
                onConfirm={handleConfirmDraft}
                onCancel={() => setDraftPlan(null)}
              />
            )}

            {planSubView === 'generateur' && !draftPlan && (
              <>
                <RaceList goals={goals} programs={workspace.programs} today={todayStr} onPrepare={(g) => { prepareRace(programForm, g, todayStr); document.getElementById('programme')?.scrollIntoView(); }} onUpdate={saveRace} onDelete={handleDeleteRace} onAddSession={handleAddAdvised} />
                <ProgramForm form={programForm} userId={workspace.profile.id} activities={workspace.activities} savedRaces={goals} onKeepRace={(g) => { saveRace(g); banner(`Course « ${g.title} » gardée dans « Mes courses ».`); }} onDraft={setDraftPlan} />
                <ProgramList programs={workspace.programs} sessions={workspace.sessions} today={todayStr} onDelete={handleDeleteProgram} />
              </>
            )}

            {planSubView === 'bibliotheque' && (
              <SessionLibrary
                profile={workspace.profile}
                sessions={sessionLibrary}
                sport={libSportFilter ?? workspace.profile.primarySport}
                onSport={setLibSportFilter}
                onProfile={updateProfile}
                onPlan={handleAddLibrarySessionToTomorrow}
                detail={sessionDetail}
              />
            )}
          </div>
        )}

        {/* ==================== 3. ACTIVITÉS (HISTORIQUE & CARTE 2D/3D) ==================== */}
        {activeTab === 'activites' && (
          <div className="space-y-4">
            <SegmentedTabs label="Journal" value={activitesSubView} onChange={(id) => { if (id === 'historique') setFicheOpen(false); setActivitesSubView(id); }}
              tabs={[{ id: 'historique', label: 'Historique' }, { id: 'progression', label: 'Progrès' }, { id: 'statistiques', label: 'Statistiques' }] as const} />

            {activitesSubView === 'historique' && (
              <div className="space-y-4">
                {workspace.activities.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
                    <p className="text-sm text-slate-400">
                      Aucune activité enregistrée. Importe ta première sortie (fichier GPX, TCX ou FIT de ta montre ou de Strava) ou enregistre-la avec le bouton rouge « Enregistrer ».
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" /> Importer un fichier GPX / TCX / FIT
                    </button>
                  </div>
                ) : !ficheOpen || !selectedActivity ? (
                  <>
                    <UndatedOutings activities={workspace.activities} onFix={handleActivitiesUpdate} />
                    <InventedDurations activities={workspace.activities} onFix={handleActivitiesUpdate} />
                    <ActivityList
                      activities={workspace.activities}
                      onOpen={(id) => { setSelectedActivityId(id); setFicheOpen(true); }}
                      onReplay={openReplay}
                    />
                    <button type="button" onClick={handleExportCsv} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5" /> Exporter mes sorties (.csv)
                    </button>
                  </>
                ) : (
                  <ActivitySheet
                    activity={selectedActivity}
                    hrRef={hrRefOf(workspace.profile, workspace.activities)}
                    gear={workspace.gear ?? []}
                    ctx={analysisCtx}
                    onBack={() => setFicheOpen(false)}
                    onReplay={() => openReplay(selectedActivity.id)}
                    onAsk={() => { setCoachFocusId(selectedActivity.id); openCoach(); }}
                    onFetchRoute={() => handleFetchHcRoute(selectedActivity)}
                    onChange={handleActivityUpdate}
                    onDelete={() => handleDeleteActivity(selectedActivity)}
                  />
                )}
              </div>
            )}

            {activitesSubView === 'progression' && (
              <ProgressPanel
                activities={workspace.activities}
                sessions={workspace.sessions}
                readiness={readiness ? readiness.state : 'indisponible'}
                onOpenActivity={(id) => {
                  setSelectedActivityId(id);
                  setFicheOpen(true);
                  setActivitesSubView('historique');
                }}
              />
            )}

            {activitesSubView === 'statistiques' && (
              <StatsPanel activities={workspace.activities} metrics={metrics} history={history} hrRef={hrRefOf(workspace.profile, workspace.activities)} />
            )}

          </div>
        )}

        {/* ==================== CARTE (onglet dédié) : Préparer (guider, maquette 3D), Relire (bilan, replay 3D), Historique (chaleur, temps) ==================== */}
        {activeTab === 'carte' && (
          <MapScreen
            mode={cartesMode}
            onMode={setCartesMode}
            workspace={workspace}
            onChange={(patch) => setWorkspace((prev) => (prev ? { ...prev, ...patch(prev) } : prev))}
            racePois={racePois}
            guideId={navGuideId}
            replayId={replayActivityId}
            onOpenActivity={openActivity}
            onAdd={() => setShowQuickAdd(true)}
            onImport={() => fileInputRef.current?.click()}
          />
        )}

        {/* ==================== 4. FORME & COACH (COACH IA / CHARGE / BIEN-ÊTRE) ==================== */}
        {activeTab === 'forme' && (
          <div className="space-y-4">
            <SegmentedTabs label="Coach" value={formeSubView} onChange={setFormeSubView} tabs={[{ id: 'coach', label: 'Coach IA' }, { id: 'bienetre', label: 'Bien-être' }] as const} />

            {formeSubView === 'coach' && (
              <CoachPanel
                online={canSyncCloud(workspace.profile)}
                word={weekWord}
                onRephrase={() => handleCoachDay(weekWord.rule)}
                chatInputs={chatInputs}
                canAI={analysisCtx.canAI}
                focusTitle={coachFocus?.title}
                onClearFocus={() => setCoachFocusId(null)}
                memory={workspace.coachMemory ?? []}
                onMemory={(coachMemory) => setWorkspace((prev) => (prev ? { ...prev, coachMemory } : prev))}
                coachStyle={workspace.profile.coachStyle}
                onCoachStyle={(coachStyle) => updateProfile({ coachStyle })}
                recommendations={workspace.recommendations}
                explain={explain}
                onExplain={handleExplainRec}
                onDecide={handleApplyRecommendation}
              />
            )}
            {formeSubView === 'bienetre' && <WellnessForm form={wellnessForm} saved={todayWellness} onSave={saveWellnessEntry} />}
          </div>
        )}

        {/* ==================== 5. PROFIL (ATHLÈTE / MONTRES / DÉFIS & SAUVEGARDE) ==================== */}
        {activeTab === 'profil' && (
          <div className="space-y-4">
            <SegmentedTabs label="Moi" value={profilSubView} onChange={setProfilSubView} tabs={[
              { id: 'athlete', label: 'Profil' },
              { id: 'montres', label: 'Montres' },
              { id: 'objectifs', label: 'Défis' },
              { id: 'reglages', label: <>Paramètres{backupDue && <span aria-hidden="true" className="ml-1 w-2 h-2 rounded-full bg-amber-400" />}</> }
            ] as const} />

            {profilSubView === 'athlete' && (
              <AthletePanel
                profile={workspace.profile}
                homeVersion={workspace.homeVersion ?? 'neutre'}
                gear={workspace.gear ?? []}
                activities={workspace.activities}
                onProfile={updateProfile}
                onHomeVersion={(homeVersion) => setWorkspace((prev) => (prev ? { ...prev, homeVersion } : prev))}
                onGear={(gear) => setWorkspace((prev) => (prev ? { ...prev, gear } : prev))}
                synced={canSyncCloud(workspace.profile) ? !profilePending : null}
              />
            )}

            {profilSubView === 'reglages' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
                  <h3 className="text-sm font-semibold">Sauvegarde</h3>
                  <p className="text-slate-400">
                    Un fichier avec toutes tes séances, tes plans, tes courses et tes défis, à restaurer ici ou sur un autre téléphone.
                  </p>
                  <p className={backupDue ? 'text-amber-300' : 'text-slate-400'}>{backupText(backupDays)}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportBackupJson}
                      className="px-4 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Exporter ma sauvegarde
                    </button>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={async (e) => { const input = e.target; await handleImportBackupJson(input.files); input.value = ''; /* même fichier rechoisi après un refus */ }}
                    />
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 font-medium flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" /> Restaurer une sauvegarde
                    </button>
                  </div>
                </div>
                {canSyncCloud(workspace.profile) && <LocalAccountImport onImport={handleImportLocalAccount} />}
              <SettingsPanel
                profile={workspace.profile}
                extrasSaved={extrasState === 'ok'}
                onTheme={(theme) => updateProfile({ theme })}
                  onPrivacy={() => setShowPrivacyModal(true)}
                onLogout={handleLogout}
                onDelete={() => setShowDeleteModal(true)}
                reminder={
                  <ReminderPanel
                    settings={reminder}
                    status={reminderStatus}
                    native={Capacitor.isNativePlatform()}
                    onChange={(s) => { saveReminder(s); setReminder(s); }}
                  />
                }
              />
              </div>
            )}
            {profilSubView === 'montres' && (
              <WearableConnectionsPanel
                userId={workspace.profile.id}
                primarySport={workspace.profile.primarySport}
                activities={workspace.activities}
                onActivitiesImported={handleWearableActivitiesImported}
                onGpxExtras={importGpxExtras}
                strava={{
                  connected: !!localStorage.getItem(stravaConnectedKey(workspace.profile.id)),
                  status: stravaStatus,
                  onConnect: stravaClientId && isCloudConfigured ? handleConnectStrava : undefined,
                  onSync: stravaClientId && canSyncCloud(workspace.profile) ? syncStrava : undefined
                }}
                garmin={{
                  connected: garminConnected,
                  status: garminStatus,
                  onToggle: garminEnabled ? (garminConnected ? handleDisconnectGarmin : handleConnectGarmin) : undefined,
                  onSync: garminEnabled && garminConnected && canSyncCloud(workspace.profile) ? syncGarmin : undefined
                }}
                healthConnect={{
                  connected: !!localStorage.getItem(hcEnabledKey(workspace.profile.id)),
                  status: hcStatus,
                  onConnect: isHealthConnectPlatform() ? handleConnectHealthConnect : undefined
                }}
                isDemo={workspace.profile.isDemo}
              />
            )}

            {profilSubView === 'objectifs' && (
              <div className="space-y-4">
                <GoalsPanel
                  form={goalForm}
                  goals={goals}
                  userId={workspace.profile.id}
                  onGoals={(change) => setWorkspace((prev) => (prev ? { ...prev, goals: change(prev.goals) } : prev))}
                  onRaces={() => { setActiveTab('plan'); setPlanSubView('generateur'); }}
                />
              </div>
            )}
          </div>
        )}

        <GpsRecorderPanel
          userId={workspace.profile.id}
          defaultSport={workspace.profile.primarySport}
          maxHr={hrRefOf(workspace.profile, workspace.activities)}
          visible={activeTab === 'activites' && activitesSubView === 'gps'}
          onOpen={() => {
            setActiveTab('activites');
            setActivitesSubView('gps');
          }}
          onFinish={(activity) => {
            const { imported, note } = handleWearableActivitiesImported([activity]);
            setImportBanner(imported ? `Sortie enregistrée : ${formatNumber(activity.distanceKm)} km.${note}` : 'Sortie déjà présente (doublon).');
            setTimeout(() => setImportBanner(''), 5000);
            setActivitesSubView('historique');
          }}
        />
      </main>

      {/* Barre de navigation basse ergonomique (extraite dans BottomNav) */}
      {showSearch && (
        <GlobalSearch
          activities={workspace.activities}
          guides={workspace.guides ?? []}
          position={(() => { const last = lastPosition(); const t = workspace.activities.find((a) => a.points.length > 0); return last ?? (t ? { lat: t.points[0].lat, lon: t.points[0].lon } : null); })()}
          onOpenActivity={(id) => { setShowSearch(false); openActivity(id); }}
          onOpenGuide={(id) => { setShowSearch(false); setNavGuideId(id); setCartesMode('navigation'); setActiveTab('carte'); }}
          onSummitGoal={(peak, gainM) => {
            setShowSearch(false);
            programForm.setProgRace(null);
            programForm.setProgTitle(`Objectif sommet : ${peak.name}`);
            programForm.setProgGoalKm('');
            programForm.setProgGoalDp(gainM ? String(gainM) : '');
            programForm.setProgGpxMsg(gainM ? `Dénivelé repris de tes sorties vers ${peak.name} (médiane depuis ton départ le plus fréquent) : ${formatNumber(gainM, 0)} m. À corriger si ton itinéraire diffère.` : `Aucune de tes sorties ne mène à ${peak.name} : indique le dénivelé de l’itinéraire prévu.`);
            setActiveTab('plan'); setPlanSubView('generateur');
          }}
          onClose={() => setShowSearch(false)}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onStartRecording={startRecording}
      />

      {/* Feuille « + » : actions rapides */}
      {showQuickAdd && (
        <div ref={quickAddBox} className="fixed inset-0 z-50 bg-black/70 flex items-end" onClick={() => setShowQuickAdd(false)}>
          <div role="dialog" aria-modal="true" aria-label="Ajouter" onClick={(e) => e.stopPropagation()} className="w-full max-w-md mx-auto rounded-t-3xl bg-slate-900 border-t border-slate-700 p-5 space-y-2 safe-bottom">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-base font-bold">Ajouter</h3>
              <button type="button" aria-label="Fermer" onClick={() => setShowQuickAdd(false)} className="w-11 h-11 flex items-center justify-center"><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {[
              { label: 'Importer un fichier GPX, TCX ou FIT', icon: <Upload className="w-5 h-5" />, run: () => fileInputRef.current?.click() },
              { label: 'Ajouter une séance manuelle', icon: <Plus className="w-5 h-5" />, run: () => setShowManualModal(true) }
            ].map((a) => (
              <button key={a.label} type="button" onClick={() => { setShowQuickAdd(false); a.run(); }} className="w-full min-h-[52px] px-4 rounded-2xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-sm font-medium flex items-center gap-3 text-left">
                <span className="text-emerald-400">{a.icon}</span>{a.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {undated[0] && (
        <UndatedImport key={undated[0].id} activity={undated[0]} left={undated.length - 1} twinDate={workspace.activities.find((x) => sameUndatedTrack(x, undated[0]))?.date}
          onSave={saveDated} onRoute={() => undatedToRoute(undated[0])} onSkip={() => setUndated((prev) => prev.slice(1))} />
      )}
      {showManualModal && (
        <ManualActivityDialog form={manualForm} userId={workspace.profile.id} onAdd={handleAddManualActivity} onClose={() => setShowManualModal(false)} />
      )}
      {showDeleteModal && (
        <DeleteAccountDialog
          online={canSyncCloud(workspace.profile)}
          confirm={deleteConfirm}
          onConfirm={setDeleteConfirm}
          status={deleteStatus}
          onOpenBackup={() => { setShowDeleteModal(false); setActiveTab('profil'); setProfilSubView('reglages'); }}
          onDelete={handleDeleteAccount}
          onClose={closeDelete}
        />
      )}
      {showPrivacyModal && <PrivacyDialog onClose={() => setShowPrivacyModal(false)} />}
    </div>
  );
}

export default App;