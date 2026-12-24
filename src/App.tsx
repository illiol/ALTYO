import { pluriel } from './lib/pluriel';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  ArrowLeft,
  Download,
  LogOut,
  Play,
  Plus,
  Shield,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Search,
  User,
  X
} from 'lucide-react';
import {
  ActivityRecord,
  AthleteProfile,
  CoachRecommendation,
  CoachStyle,
  GoalItem,
  NavTab,
  Progression,
  PlannedSession,
  SessionFeedback,
  SportId,
  TrainingProgram,
  WellnessEntry
} from './types/altyo';
import { SPORTS_CATALOG, getSportById } from './data/sportsCatalog';
import { buildDemoWorkspace } from './data/demoAccount';
import { parseActivityUpload } from './lib/fitParser';
import {
  applyProposalToSession,
  computeTrainingMetrics,
  hrZoneSeconds,
  generateAdaptiveRecommendation,
  generateMultiWeekProgram,
  generateSessionLibrary
} from './domain/coachingEngine';
import { formHistory, hrMax, hrRefOf, mergeReadings, readinessOf, type PhysioReading } from './domain/loadEngine';
import { LoadDetails, ReadinessCard, fmtMetric } from './components/ReadinessCard';
import { FormeEnClair } from './components/FormeEnClair';
import { WeekStrip } from './components/WeekStrip';
import { TrackHero } from './components/TrackHero';
import { daysUntil, ObjectiveCard } from './components/ObjectiveCard';
import { GpxDropzone } from './components/GpxDropzone';
import { SegmentedTabs } from './components/SegmentedTabs';
import { SportIconBadge } from './components/SportIconBadge';
import { activityTitle, fullDate, kmText } from './lib/journal';
import { ZONE_COLOR } from './domain/planCalendar';
import { PeriodCompareCard } from './components/PeriodCompareCard';
import { CoachChat } from './components/CoachChat';
import { ProfileSummary } from './components/ProfileSummary';
import { SettingsPanel } from './components/SettingsPanel';
import { analysisState, factsHash } from './lib/analysisStore';
import { buildSessionFacts } from './lib/sessionAnalysis';
import { AutoAnalysis, LastAnalysisButton, SessionAnalysisPanel, type AnalysisContext } from './components/SessionAnalysisPanel';
import pictogramme from './assets/brand/pictogramme.png';
import motAltyo from './assets/brand/mot-altyo.png';
import { FormeCurve, PlanForecast } from './components/FormeCharts';
import { HelpTip } from './components/HelpTip';
import { GLOSSARY } from './domain/formeVerdict';
import { ActivitySportSelect, SkiPhasesPanel } from './components/SkiPhasesPanel';
import { MultisportPanel } from './components/MultisportPanel';
import { TargetRacePanel } from './components/TargetRacePanel';
import { CoachMemoryPanel } from './components/CoachMemoryPanel';
import { GearAlerts, GearPanel, GearSelect } from './components/GearPanel';
import { MediaExportPanel } from './components/MediaExportPanel';
import type { GuideRoute } from './lib/guide';
import type { DaySlot } from './types/altyo';
import { homePhrase, sessionAdvice, type HomeVersion } from './domain/homeSummary';
import { estimatedMaxHr } from './lib/bodyProfile';
import { needsRef, paceMinPerKm } from './lib/performance';
import { ActivityList, TrackThumb } from './components/ActivityJournal';
import { analyseRoute, parseRouteGpx } from './domain/targetRace';
import { recentLevel, startGuard } from './domain/planLevel';
import { NO_STRENGTH_SPORTS } from './domain/strengthSessions';
import { DAY_NAMES, describeSlots, slotMinutes, totalSlotHours, validateSlots } from './domain/planSlots';
import { ThresholdCalculators } from './components/ThresholdCalculators';
import { PlanCalendar } from './components/PlanCalendar';
import { PlanPreview } from './components/PlanPreview';
import { PlanRecalibrate } from './components/PlanRecalibrate';
import { QuickWellness } from './components/QuickWellness';
import { ConditionsCard } from './components/ConditionsCard';
import { GlobalSearch } from './components/GlobalSearch';
import { lastPosition } from './lib/lastPosition';
import { haptic } from './lib/haptic';
import { localDay, rollingWeeks, trendPct } from './domain/weeklySummary';
import { SessionDetail } from './components/SessionDetail';
import { ValidateSession, type SessionFelt } from './components/ValidateSession';
import { AdviceCard } from './components/AdviceCard';
import { adviceFacts, dailyAdvice } from './domain/coachAdvice';
import { feedbackProposal } from './domain/feedbackAdjust';
import { activitiesToCsv, planToIcs } from './lib/exportFiles';
import { downloadBlob } from './lib/exportMedia';
import { BodyProfileScreen } from './components/BodyProfileScreen';
import { fmtDateFr, phaseLabel, splitAgenda } from './lib/agenda';
import { ReminderPanel } from './components/ReminderPanel';
import { backupText, backupStatus, markBackup, readBackupState, type BackupState } from './lib/backupReminder';
import { readReminder, saveReminder, syncReminders, type ReminderSettings, type ReminderStatus } from './lib/dailyReminder';
import { Capacitor } from '@capacitor/core';
import type { GearItem } from './lib/gear';
import { memoryForAi, type CoachMemoryItem } from './lib/coachMemory';
import type { ChatInputs } from './lib/coachChat';
import { poiTypeFromText, type PointOfInterest } from './lib/mapLayers';
import {
  applyActivitiesToGoals,
  canSyncCloud,
  pullWorkspaceFromCloud,
  flushPendingToCloud,
  pushActivitiesToCloud,
  pushSessionsToCloud,
  syncProfileToCloud
} from './sync/cloudSync';
import { mergeActivities, MergeResult } from './lib/dedup';
import { loadWorkspace, saveWorkspace } from './data/storage';
import { mergeWorkspaces } from './lib/mergeWorkspace';
import { LocalAccountImport } from './components/LocalAccountImport';
import { AuthGate } from './components/AuthGate';
import { ConsentScreen } from './components/ConsentScreen';
import { SESSION_USER_KEY, hasConsent, recordConsent, deleteLocalUserData } from './lib/account';
import { BottomNav } from './components/BottomNav';
import { TemplateHero } from './components/TemplateHero';
import { currentTemplate } from './lib/theme';
import { weekHours } from './domain/weekRidge';
// Chargées à la demande : MapLibre et les vues cartographiques ne pèsent pas sur l'ouverture de l'appli
const HistoryMapView = lazy(() => import('./components/HistoryMapView').then((m) => ({ default: m.HistoryMapView })));
const NavigationView = lazy(() => import('./components/NavigationView').then((m) => ({ default: m.NavigationView })));
const Map2D3DView = lazy(() => import('./components/Map2D3DView').then((m) => ({ default: m.Map2D3DView })));
const ClayExploreView = lazy(() => import('./components/map/ClayExploreView').then((m) => ({ default: m.ClayExploreView })));
const AnalysisCockpit = lazy(() => import('./components/map/AnalysisCockpit').then((m) => ({ default: m.AnalysisCockpit })));
import { WearableConnectionsPanel } from './components/WearableConnectionsPanel';
import { ProgressPanel } from './components/ProgressPanel';
import { getSecret } from './sync/secureStore';
import { expiryWarning, garminPersonalExpStore, garminPersonalKeyStore, garminPersonalLastStore, garminSinceDay, knownStarts, syncGarminPersonal } from './sync/garminPersonal';
import { GpsRecorderPanel } from './components/GpsRecorderPanel';
import { supabase } from './lib/supabase';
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

/** Plage du curseur « distance par semaine » selon le sport (km). */
const KM_RANGE: Partial<Record<SportId, { min: number; max: number; step: number; def: number }>> = {
  running: { min: 10, max: 120, step: 5, def: 40 },
  trail: { min: 10, max: 120, step: 5, def: 40 },
  road_cycling: { min: 40, max: 500, step: 10, def: 150 },
  gravel: { min: 40, max: 400, step: 10, def: 120 }
};

interface UserWorkspace {
  profile: AthleteProfile;
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  programs: TrainingProgram[];
  goals: GoalItem[];
  recommendations: CoachRecommendation[];
  wellness: WellnessEntry[];
  pois?: PointOfInterest[]; // points d'intérêt saisis sur la carte (locaux, inclus dans la sauvegarde JSON)
  coachMemory?: CoachMemoryItem[]; // mémoire du coach (locale, jamais synchronisée)
  gear?: GearItem[]; // matériel et usure (local, inclus dans la sauvegarde JSON)
  guides?: GuideRoute[]; // parcours de guidage importés (GPX), locaux, inclus dans la sauvegarde JSON
  homeVersion?: HomeVersion; // phrase d'accueil : 'neutre' (B) ou 'coach' (C), local, inclus dans la sauvegarde JSON
}


/** Profil de dénivelé simplifié (80 points max) pour la carte « Dernière activité » ; null sans trace. */
function elevationSparkline(points: { ele: number }[]): { line: string; area: string } | null {
  if (points.length < 2) return null;
  const step = Math.max(1, Math.ceil(points.length / 80));
  const eles = points.filter((_, i) => i % step === 0).map((p) => p.ele);
  const min = Math.min(...eles);
  const range = Math.max(1, Math.max(...eles) - min);
  const xy = eles.map((e, i) => `${((i / (eles.length - 1)) * 320).toFixed(1)} ${(50 - ((e - min) / range) * 44).toFixed(1)}`);
  const line = `M${xy.join(' L')}`;
  return { line, area: `${line} L320 54 L0 54 Z` };
}
const AUTO_SYNC_EVERY_MS = 5 * 60_000;
/** Squelette pendant le chargement du module carte (chargé à la demande) */
type CartesMode = 'replay' | 'chaleur' | 'temps' | 'navigation' | 'maquette' | 'analyse';
const MAP_GROUPS: { id: string; label: string; modes: [CartesMode, string][] }[] = [
  { id: 'parcours', label: 'Parcours', modes: [['navigation', 'Guider'], ['maquette', 'Maquette 3D']] },
  { id: 'sortie', label: 'Sortie', modes: [['analyse', 'Bilan'], ['replay', 'Replay 3D']] },
  { id: 'historique', label: 'Mes traces', modes: [['chaleur', 'Chaleur'], ['temps', 'Temps']] }
];
const MAP_SKELETON = <div role="status" aria-label="Chargement de la carte" className="h-[60vh] rounded-2xl bg-slate-800/60 animate-pulse" />;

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

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}`;
  return `${m} min`;
}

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
  const [draftPlan, setDraftPlan] = useState<{ program: TrainingProgram; sessions: PlannedSession[] } | null>(null); // aperçu avant enregistrement
  const [activitesSubView, setActivitesSubView] = useState<'historique' | 'progression' | 'statistiques' | 'gps'>('historique');
  const [cartesMode, setCartesMode] = useState<CartesMode>('navigation'); // la Carte s'ouvre sur Parcours (Guider)
  const [ficheOpen, setFicheOpen] = useState(false); // fiche détaillée de la sortie choisie (sinon : liste)
  const [formeSubView, setFormeSubView] = useState<'coach' | 'bienetre'>('coach');
  const [profilSubView, setProfilSubView] = useState<'athlete' | 'montres' | 'donnees' | 'reglages'>('athlete');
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
  // File d'attente de synchro (lot 5) : rejouée quand la synchro de démarrage est faite et à chaque retour du réseau
  const wsRef = useRef(workspace); wsRef.current = workspace;
  useEffect(() => {
    const ws = wsRef.current;
    if (online && cloudStatus === 'synced' && ws) flushPendingToCloud(ws.profile, ws).catch(() => { /* reste dans la file */ });
  }, [online, cloudStatus]);

  // Manual Activity Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSport, setManualSport] = useState<SportId>('running');
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualDurationMin, setManualDurationMin] = useState(45);
  const [manualDistanceKm, setManualDistanceKm] = useState(8);
  const [manualElevGain, setManualElevGain] = useState(120);
  const [manualAvgHr, setManualAvgHr] = useState(145);

  // Program generator form
  const [progTitle, setProgTitle] = useState('Préparation Trail & Endurance');
  const [progSport, setProgSport] = useState<SportId>('trail');
  const [progGoalKm, setProgGoalKm] = useState('');
  const [progGoalDp, setProgGoalDp] = useState('');
  const [progGpxMsg, setProgGpxMsg] = useState('');
  const [progProgression, setProgProgression] = useState<Progression>('standard');
  const [progStrength, setProgStrength] = useState(true);
  const [progJalons, setProgJalons] = useState(true);
  const [progGoalDate, setProgGoalDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 56);
    return d.toISOString().slice(0, 10);
  });
  const [progDays, setProgDays] = useState(4);
  const [progHours, setProgHours] = useState(6);
  const [progKm, setProgKm] = useState(40);
  const [progSlots, setProgSlots] = useState<DaySlot[]>([]);
  const [progError, setProgError] = useState('');

  // Library filter
  const [libSportFilter, setLibSportFilter] = useState<SportId | 'all'>('all');

  // Goal form
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalSport, setNewGoalSport] = useState<SportId>('trail');
  const [newGoalTarget, setNewGoalTarget] = useState(100);
  const [newGoalUnit, setNewGoalUnit] = useState('km');
  const [newGoalDeadline, setNewGoalDeadline] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 2);
    return d.toISOString().slice(0, 10);
  });

  // Wellness form
  const [fatigueScore, setFatigueScore] = useState(3);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sleepQuality, setSleepQuality] = useState(4);
  const [soreness, setSoreness] = useState(2);
  const [hydrationLiters, setHydrationLiters] = useState(2.2);
  const [stressLevel, setStressLevel] = useState(2);
  const [wellnessNotes, setWellnessNotes] = useState('');
  const [restingHrInput, setRestingHrInput] = useState('');
  const [hrvInput, setHrvInput] = useState('');

  // Privacy modal
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Strava (OAuth + import serveur) et Coach Gemini
  const [stravaStatus, setStravaStatus] = useState('');
  const [garminStatus, setGarminStatus] = useState('');
  const [garminConnected, setGarminConnected] = useState(false);
  const [hcStatus, setHcStatus] = useState('');
  const [hcReadings, setHcReadings] = useState<PhysioReading[]>([]); // FC de repos / HRV lues dans Health Connect (relues à chaque synchro, non stockées)
  const [coachFocusId, setCoachFocusId] = useState<string | null>(null); // sortie dont on parle au coach (depuis son rapport)

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Load workspace when user changes + pull cloud if configured
  useEffect(() => {
    if (!currentUser) {
      setWorkspace(null);
      return;
    }
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentUser));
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
    if (initialWs.activities[0]) {
      setSelectedActivityId(initialWs.activities[0].id);
      setReplayActivityId(initialWs.activities[0].id);
    }

    if (canSyncCloud(currentUser)) {
      setCloudStatus('syncing');
      pullWorkspaceFromCloud(currentUser)
        .then((remote) => {
          if (remote) {
            setWorkspace((prev) => {
              if (!prev) return prev;
              const mergedActivities = mergeActivities(prev.activities, remote.activities).activities;

              const existingSessionIds = new Set(prev.sessions.map((s) => s.id));
              const mergedSessions = [
                ...prev.sessions,
                ...remote.sessions.filter((s) => !existingSessionIds.has(s.id))
              ].sort((a, b) => a.date.localeCompare(b.date));

              return {
                ...prev,
                profile: remote.profile ? { ...prev.profile, ...remote.profile } : prev.profile,
                activities: mergedActivities,
                sessions: mergedSessions,
                goals: remote.goals.length > 0 ? remote.goals : prev.goals
              };
            });
          }
          setCloudStatus('synced');
        })
        .catch(() => setCloudStatus('local'));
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
      setDeleteStatus(`Échec de la suppression sur le serveur : ${e?.message ?? e}. Rien n’a été effacé.`);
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
      setExplain({ id: rec.id, error: `Explication indisponible : ${e?.message ?? e}` });
    }
  };

  // Mot du coach Gemini : demandé par le sportif (jamais automatique), gardé pour la journée tant que le conseil des règles ne change pas
  // Conseil du jour « Pas aujourd'hui » : masqué jusqu'au lendemain (date + type de conseil)
  const [adviceSkip, setAdviceSkip] = useState<string>(() => { try { return localStorage.getItem('altyo.adviceSkip') ?? ''; } catch { return ''; } });
  const COACH_DAY_KEY = 'altyo.coachDay.v1';
  const [coachDay, setCoachDay] = useState<{ date: string; rule: string; text?: string; error?: string; loading?: boolean } | null>(() => {
    try { return JSON.parse(localStorage.getItem(COACH_DAY_KEY) || 'null'); } catch { return null; }
  });
  const handleCoachDay = async (rule: string) => {
    if (!workspace) return;
    const date = new Date().toISOString().slice(0, 10);
    setCoachDay({ date, rule, loading: true });
    try {
      const text = (await rephraseDailyWithGemini(rule, workspace.profile.coachStyle, memoryForAi(workspace.coachMemory))).trim();
      const v = { date, rule, text };
      setCoachDay(v);
      try { localStorage.setItem(COACH_DAY_KEY, JSON.stringify(v)); } catch { /* stockage indisponible : vaut pour cette ouverture */ }
    } catch (e: any) {
      setCoachDay({ date, rule, error: `Coach Gemini indisponible : ${e?.message ?? e}` });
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

  const handleGpxFilesUpload = async (files: FileList | null) => {
    if (!files || !workspace) return;
    const parsedFiles: ActivityRecord[] = [];

    const failed: string[] = [];
    for (const file of Array.from(files)) {
      const parsed = await parseActivityUpload(file, workspace.profile.id, workspace.profile.primarySport);
      if (parsed) parsedFiles.push(parsed);
      else failed.push(file.name);
    }
    const merge = mergeActivities(workspace.activities, parsedFiles);
    const { added } = merge;
    const skipped = merge.duplicates;
    applyMerge(parsedFiles, merge);

    if (added.length > 0) {
      const latestRec = generateAdaptiveRecommendation(
        workspace.profile.id,
        workspace.profile.coachStyle,
        added[0],
        [...added, ...workspace.activities],
        workspace.sessions,
        hrRefOf(workspace.profile, [...added, ...workspace.activities]),
        readinessWith([...added, ...workspace.activities])
      );
      const updatedGoals = applyActivitiesToGoals(workspace.goals, added);

      setWorkspace((prev) =>
        prev ? { ...prev, goals: updatedGoals, recommendations: [latestRec, ...prev.recommendations] } : prev
      );
      setSelectedActivityId(added[0].id);
      setReplayActivityId(added[0].id);
    }

    setImportBanner(pluriel(
      `${added.length} activité(s) importée(s)${skipped > 0 ? ` • ${skipped} doublon(s) détecté(s)${merge.replaced.length ? `, dont ${merge.replaced.length} remplacé(s) par une trace plus précise` : ''}` : ''}${failed.length ? ` • ${failed.length} illisible(s) ou sans GPS` : ''}`
    ) + (failed.length ? ` : ${failed.join(', ')}.` : '.'));
    setTimeout(() => setImportBanner(''), 5000);
  };

  const handleWearableActivitiesImported = (
    newActs: ActivityRecord[],
    opts?: { history?: boolean }
  ): { imported: number; duplicates: number } => {
    if (!workspace) return { imported: 0, duplicates: 0 };
    const merge = mergeActivities(workspace.activities, newActs);
    const unique = merge.added;
    const duplicates = merge.duplicates;
    applyMerge(newActs, merge);

    // Historique (export complet) : ni conseil sur une séance ancienne, ni progression des objectifs en cours
    if (unique.length > 0 && !opts?.history) {
      const rec = generateAdaptiveRecommendation(
        workspace.profile.id,
        workspace.profile.coachStyle,
        unique[0],
        [...unique, ...workspace.activities],
        workspace.sessions,
        hrRefOf(workspace.profile, [...unique, ...workspace.activities]),
        readinessWith([...unique, ...workspace.activities])
      );
      const updatedGoals = applyActivitiesToGoals(workspace.goals, unique);

      setWorkspace((prev) =>
        prev ? { ...prev, goals: updatedGoals, recommendations: [rec, ...prev.recommendations] } : prev
      );
      setSelectedActivityId(unique[0].id);
      setReplayActivityId(unique[0].id);
    }
    return { imported: unique.length, duplicates };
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
      const { imported, duplicates } = acts.length ? importActivitiesRef.current(acts) : { imported: 0, duplicates: 0 };
      const summary = pluriel(`${imported} nouvelle(s) activité(s)` + (duplicates ? `, ${duplicates} déjà présente(s)` : ''));
      if (stopped && /non connecté/i.test(stopped)) localStorage.removeItem(stravaConnectedKey(profile.id));
      setStravaStatus((stopped ? `Import Strava interrompu après ${summary}. ${stopped}` : `Strava synchronisé : ${summary}.`) + unreadableText(unreadable));
      if (unreadable) setImportBanner(`Strava :${unreadableText(unreadable)}`);
    } catch (e: any) {
      setStravaStatus(`Échec import Strava : ${e?.message ?? e}`);
    }
  };

  const syncGarmin = async () => {
    const profile = profileRef.current;
    if (!profile) return;
    try {
      setGarminStatus('Réception des séances Garmin…');
      const { imported, duplicates, stopped, unreadable } = await syncGarminInbox(profile.id, (acts) => importActivitiesRef.current(acts));
      const summary = pluriel(`${imported} nouvelle(s) séance(s)` + (duplicates ? `, ${duplicates} déjà présente(s)` : ''));
      if (stopped && /non connecté/i.test(stopped)) {
        localStorage.removeItem(garminConnectedKey(profile.id));
        setGarminConnected(false);
      }
      setGarminStatus((stopped ? `Réception Garmin interrompue après ${summary}. ${stopped}` : `Garmin synchronisé : ${summary}.`) + unreadableText(unreadable));
      if (unreadable) setImportBanner(`Garmin :${unreadableText(unreadable)}`);
    } catch (e: any) {
      setGarminStatus(`Échec de la réception Garmin : ${e?.message ?? e}`);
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
      const { imported, duplicates } = acts.length ? importActivitiesRef.current(acts) : { imported: 0, duplicates: 0 };
      const pending = acts.filter((a) => a.hcRoutePending).length;
      setHcStatus(pluriel(
        `Health Connect synchronisé : ${imported} nouvelle(s) séance(s)` +
          (duplicates ? `, ${duplicates} déjà présente(s)` : '') +
          (pending ? `. ${pending} trace(s) GPS à autoriser : ouvre l’activité dans le Journal.` : '')
      ));
    } catch (e: any) {
      setHcStatus(`Échec Health Connect : ${e?.message ?? e}`);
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
      setHcStatus(`Échec Health Connect : ${e?.message ?? e}`);
    }
  };

  // Modification d'une séance (sport, phases de ski corrigées) : état local puis cloud (même clé track_hash : mise à jour)
  const handleActivityUpdate = (updated: ActivityRecord) => {
    setWorkspace((prev) => (prev ? { ...prev, activities: prev.activities.map((a) => (a.id === updated.id ? updated : a)) } : prev));
    const profile = profileRef.current;
    if (profile && canSyncCloud(profile)) pushActivitiesToCloud(profile, [updated]);
  };

  const handleFetchHcRoute = async (act: ActivityRecord) => {
    try {
      const full = await fetchHealthConnectRoute(act);
      if (!full) return setImportBanner('Trace GPS non autorisée ou indisponible dans Health Connect.');
      // Remplacement explicite : la distance du résumé peut différer de plus de 5 % de celle de la trace
      setWorkspace((prev) => (prev ? { ...prev, activities: prev.activities.map((a) => (a.id === act.id ? full : a)) } : prev));
      const profile = profileRef.current;
      if (profile && canSyncCloud(profile)) pushActivitiesToCloud(profile, [full], [act.hash]);
      setImportBanner(`Trace GPS récupérée : ${full.distanceKm} km.`);
    } catch (e: any) {
      setImportBanner(`Échec de la récupération de la trace : ${e?.message ?? e}`);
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
      const res = r.activities.length ? importActivitiesRef.current(r.activities) : { imported: 0 };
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
        if (!code) return setStravaStatus(`Connexion Strava annulée${error ? ` (${error})` : ''}`);
        try {
          setStravaStatus('Connexion à Strava…');
          await exchangeStravaCode(code);
          if (profileRef.current) localStorage.setItem(stravaConnectedKey(profileRef.current.id), '1');
          await syncStrava();
        } catch (e: any) {
          setStravaStatus(`Échec connexion Strava : ${e?.message ?? e}`);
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
      setGarminStatus(`Garmin indisponible : ${e?.message ?? e}`);
    }
  };

  const handleDisconnectGarmin = async () => {
    try {
      await disconnectGarmin();
      if (profileRef.current) localStorage.removeItem(garminConnectedKey(profileRef.current.id));
      setGarminConnected(false);
      setGarminStatus('Garmin déconnecté.');
    } catch (e: any) {
      setGarminStatus(`Échec de la déconnexion Garmin : ${e?.message ?? e}`);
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
      setStravaStatus(e?.message ?? String(e));
    }
  };

  const handleSaveManualActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    const durationSec = Math.max(60, manualDurationMin * 60);
    const avgSpeedKmh = manualDistanceKm > 0 ? Math.round((manualDistanceKm / (durationSec / 3600)) * 10) / 10 : 0;
    const trainingLoad = Math.round((durationSec / 60) * 0.85 + manualElevGain * 0.04);
    const newAct: ActivityRecord = {
      id: `act_manual_${Date.now()}`,
      userId: workspace.profile.id,
      title: manualTitle.trim() || `Séance ${getSportById(manualSport).label}`,
      sport: manualSport,
      date: `${manualDate}T09:00:00Z`,
      durationSec,
      distanceKm: Number(manualDistanceKm) || 0,
      elevationGainM: Number(manualElevGain) || 0,
      elevationLossM: Number(manualElevGain) || 0,
      maxEleM: 0,
      minEleM: 0,
      avgSpeedKmh,
      avgHr: Number(manualAvgHr) || undefined,
      trainingLoad,
      source: 'demo',
      hash: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      points: [],
      splits: []
    };

    const rec = generateAdaptiveRecommendation(
      workspace.profile.id,
      workspace.profile.coachStyle,
      newAct,
      [newAct, ...workspace.activities],
      workspace.sessions,
      hrRefOf(workspace.profile, [newAct, ...workspace.activities]),
        readinessWith([newAct, ...workspace.activities])
    );
    const updatedGoals = applyActivitiesToGoals(workspace.goals, [newAct]);

    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            activities: [newAct, ...prev.activities].sort((a, b) => b.date.localeCompare(a.date)),
            goals: updatedGoals,
            recommendations: [rec, ...prev.recommendations]
          }
        : prev
    );
    if (canSyncCloud(workspace.profile)) {
      pushActivitiesToCloud(workspace.profile, [newAct]);
    }
    setShowManualModal(false);
    setManualTitle('');
    setImportBanner('Séance manuelle ajoutée et analysée par le coach.');
    setTimeout(() => setImportBanner(''), 4000);
  };

  const handleGoalGpx = async (file: File | undefined) => {
    if (!file) return;
    try {
      const race = analyseRoute(parseRouteGpx(await file.text()));
      const km = Math.round(race.distanceKm);
      setProgGoalKm(String(km));
      setProgGoalDp(race.gainM !== null ? String(Math.round(race.gainM)) : '');
      setProgGpxMsg(race.gainM !== null ? `Tracé « ${race.name} » : ${km} km, ${Math.round(race.gainM)} m D+.` : `Tracé « ${race.name} » : ${km} km. Ce fichier n’a pas d’altitudes : D+ indisponible, saisis-le si tu le connais.`);
    } catch (e: any) {
      setProgGpxMsg(e?.message ?? 'Import impossible.');
    }
  };

  const handleGenerateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    const slotError = validateSlots(progSlots);
    if (slotError) return setProgError(slotError);
    setProgError('');
    const pace = paceMinPerKm(progSport);
    const { program, sessions } = generateMultiWeekProgram({
      userId: workspace.profile.id,
      title: progTitle,
      sport: progSport,
      goalDistanceKm: Number(progGoalKm) > 0 ? Number(progGoalKm) : undefined,
      goalElevationGainM: Number(progGoalDp) > 0 ? Number(progGoalDp) : undefined,
      progression: progProgression,
      strength: progStrength && !NO_STRENGTH_SPORTS.includes(progSport),
      jalons: progJalons,
      goalDate: progGoalDate,
      daysPerWeek: progDays,
      weeklyHours: pace ? Math.round(((progKm * pace) / 60) * 10) / 10 : progHours,
      weeklyDistanceKm: pace ? progKm : undefined,
      availability: progSlots.length ? progSlots : undefined,
      constraints: progSlots.length ? describeSlots(progSlots) : 'Jours choisis par le générateur'
    });

    setDraftPlan({ program, sessions }); // rien n'est enregistré avant la validation de l'aperçu
  };

  const handleConfirmDraft = () => {
    if (!workspace || !draftPlan) return;
    const { program, sessions } = draftPlan;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            programs: [program, ...prev.programs],
            sessions: [...prev.sessions, ...sessions].sort((a, b) => a.date.localeCompare(b.date))
          }
        : prev
    );

    if (canSyncCloud(workspace.profile)) {
      pushSessionsToCloud(workspace.profile, sessions);
    }
    setDraftPlan(null);
    setPlanSubView('calendrier');
    setImportBanner(`Programme "${program.title}" enregistré (${sessions.length} séances planifiées).`);
    setTimeout(() => setImportBanner(''), 4500);
  };

  const handleRecalibrate = (next: PlannedSession[]) => {
    if (!workspace) return;
    setWorkspace((prev) => (prev ? { ...prev, sessions: next } : prev));
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, next);
    setImportBanner('Plan recalé.');
    setTimeout(() => setImportBanner(''), 3500);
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
  };

  // Valider une séance (avec l'avis éventuel) ou annuler ; un avis « trop dure / pas pu finir / trop facile »
  // ajoute une proposition d'ajustement de la prochaine séance du même genre, à accepter ou refuser
  const handleToggleSessionStatus = (sessionId: string, feedback?: SessionFeedback, felt?: SessionFelt) => {
    if (!workspace) return;
    haptic();
    const updated = workspace.sessions.map((s) =>
      s.id !== sessionId ? s : s.status === 'completed' ? { ...s, status: 'planned' as const, feedback: undefined, rpe: undefined, pain: undefined } : { ...s, status: 'completed' as const, feedback, rpe: felt?.rpe, pain: felt?.pain }
    );
    const done = updated.find((s) => s.id === sessionId);
    // Le ressenti va aussi sur la sortie de la séance (liée, sinon même jour et même sport) : charge de secours quand la FC manque
    const linked = done && (workspace.activities.find((x) => x.id === done.completedActivityId)
      ?? workspace.activities.find((x) => x.date.slice(0, 10) === done.date && x.sport === done.sport));
    const rpe = done?.status === 'completed' ? done.rpe : undefined;
    const rec = done?.status === 'completed' ? feedbackProposal(done, updated, { userId: workspace.profile.id, style: workspace.profile.coachStyle, readiness: readiness ?? undefined }) : null;
    setWorkspace((prev) => (prev ? { ...prev, sessions: updated, activities: linked ? prev.activities.map((x) => (x.id === linked.id ? { ...x, rpe } : x)) : prev.activities, recommendations: rec ? [rec, ...prev.recommendations] : prev.recommendations } : prev));
    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, updated);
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
      date: tomorrow.toISOString().slice(0, 10),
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

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !newGoalTitle.trim()) return;
    const g: GoalItem = {
      id: `goal_${Date.now()}`,
      userId: workspace.profile.id,
      category: 'distance', // l'unité choisie décide de ce qui est compté (applyActivitiesToGoals)
      sport: newGoalSport,
      title: newGoalTitle.trim(),
      targetValue: Number(newGoalTarget) || 50,
      currentValue: 0,
      unit: newGoalUnit,
      deadline: newGoalDeadline,
      completed: false
    };
    setWorkspace((prev) => (prev ? { ...prev, goals: [g, ...prev.goals] } : prev));
    setNewGoalTitle('');
  };

  // Un seul enregistrement pour le journal complet (Coach › Bien-être) et la saisie rapide de l'accueil
  const saveWellnessEntry = (entry: WellnessEntry) => {
    haptic();
    setWorkspace((prev) => (prev ? { ...prev, wellness: [entry, ...prev.wellness.filter((w) => w.date !== entry.date)] } : prev));
    setImportBanner('Journal bien-être enregistré et score de fraîcheur mis à jour.');
    setTimeout(() => setImportBanner(''), 3500);
  };

  const handleSaveWellness = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    const today = new Date().toISOString().slice(0, 10);
    saveWellnessEntry({
      date: today,
      fatigueScore,
      sleepHours,
      sleepQuality,
      soreness,
      hydrationLiters,
      stressLevel,
      notes: wellnessNotes,
      // Facultatives : un champ vide reste absent (jamais 0) ; les valeurs aberrantes sont écartées par le moteur
      ...(Number(restingHrInput) > 0 ? { restingHr: Number(restingHrInput) } : {}),
      ...(Number(hrvInput) > 0 ? { hrvMs: Number(hrvInput) } : {})
    });
  };

  const handleExportBackupJson = () => {
    if (!workspace) return;
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // Nom ASCII : Chromium/WebView rejette les noms avec accents ou parenthèses (fichier nommé « download »).
    const slug = workspace.profile.fullName.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.download = `altyo-backup-${slug}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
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
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              activities: parsed.activities || prev.activities,
              sessions: parsed.sessions || prev.sessions,
              programs: parsed.programs || prev.programs,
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
      setImportBanner('Sauvegarde JSON restaurée avec succès.');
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
      ? pluriel(`Importé : ${n('activities')} sortie(s), ${n('sessions')} séance(s), ${n('wellness')} jour(s) de journal, ${n('goals')} objectif(s). Le compte local reste intact sur ce téléphone.`)
      : 'Tout était déjà dans ce compte : rien à importer.';
  };

  const sessionLibrary = useMemo(() => {
    if (!workspace) return [];
    const all = generateSessionLibrary(workspace.profile.id);
    if (libSportFilter === 'all') return all;
    return all.filter((s) => s.sport === libSportFilter);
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
    return (
      <BodyProfileScreen
        firstName={workspace.profile.fullName.split(' ')[0]}
        onDone={(fields) => setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...(fields ?? {}), bodyAsked: true } } : prev))}
      />
    );
  }

  const pendingRecs = workspace.recommendations.filter((r) => r.status === 'pending');
  const startRecording = () => { haptic(); setActiveTab('activites'); setFicheOpen(false); setActivitesSubView('gps'); };
  const todayStr = localDay(); // date locale : en UTC, la journée changeait à 1 h du matin en hiver
  const agenda = splitAgenda(workspace.sessions, todayStr);
  // la plus proche dans le temps (la liste n'est pas triée à la source)
  const nextSession =
    agenda.upcoming.find((s) => s.status === 'planned') ||
    workspace.sessions.find((s) => s.status === 'planned') ||
    null;
  const selectedActivity =
    workspace.activities.find((a) => a.id === selectedActivityId) || workspace.activities[0] || null;

  // Accueil : profil de dénivelé et zones de FC de la dernière activité
  const lastAct = workspace.activities[0];
  const lastElevation = lastAct ? elevationSparkline(lastAct.points) : null;
  const lastZoneSec = lastAct ? hrZoneSeconds(lastAct, hrRefOf(workspace.profile, workspace.activities)) : null;
  const lastZoneTotal = lastZoneSec ? Object.values(lastZoneSec).reduce((a, b) => a + b, 0) : 0;
  const lastZones = lastZoneSec && lastZoneTotal
    ? (['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((zone) => ({
        zone,
        min: Math.round(lastZoneSec[zone] / 60),
        pct: (lastZoneSec[zone] / lastZoneTotal) * 100,
        color: ZONE_COLOR[zone]
      }))
    : null;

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
    return <SessionDetail session={s} refs={{ ...refs, maxHr: workspace.profile.maxHr }} refLink={refLink} />;
  };

  const mapGroup = MAP_GROUPS.find((g) => g.modes.some((m) => m[0] === cartesMode)) ?? MAP_GROUPS[2];
  // Sous la carte, pour lui laisser la hauteur : la vue (guider, maquette…) et le « + »
  const mapViews = (
    <div className="flex gap-2 items-center">
      <SegmentedTabs className="flex-1" label={mapGroup.label} value={cartesMode} onChange={setCartesMode} tabs={mapGroup.modes.map(([id, label]) => ({ id, label }))} />
      <button type="button" onClick={() => setShowQuickAdd(true)} aria-haspopup="dialog" aria-label="Ajouter : enregistrer une sortie, importer un fichier ou ajouter une séance"
        className="w-12 h-12 shrink-0 rounded-full border border-slate-600 bg-slate-900 text-slate-100 flex items-center justify-center">
        <Plus className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
  const dayAdvice = dailyAdvice(adviceFacts({ today: todayStr, activities: workspace.activities, sessions: workspace.sessions, load: metrics, readiness }), todayStr);
  const weekWord = (() => {
    const target = workspace.profile.weeklyHoursTarget || 0;
    const version = workspace.homeVersion ?? 'neutre';
    const phrase = homePhrase(
      { historyDays: metrics.historyDays, acwr: metrics.acwr, tsb: metrics.tsb, readiness: readiness ? readiness.state : 'indisponible', weekHours: metrics.weeklyHours, targetHours: target, advice: dayAdvice.kind },
      version, workspace.profile.coachStyle
    );
    const pct = target > 0 ? Math.min(100, Math.round((metrics.weeklyHours / target) * 100)) : 0;
    const advice = sessionAdvice(phrase.situation, workspace.sessions.find((x) => x.date === todayStr && x.status !== 'completed'));
    const rule = advice ? `${phrase.text} ${advice}` : phrase.text;
    return { target, version, phrase, pct, advice, rule, fromGemini: coachDay && coachDay.date === todayStr && coachDay.rule === rule ? coachDay : null };
  })();

  const renderPlanned = (s: PlannedSession) => (
        <div
          key={s.id}
          className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-emerald-400">{fmtDateFr(s.date)}{s.startTime ? ` à ${s.startTime}` : ''}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                {getSportById(s.sport).label}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                {s.intensityZone}
              </span>
              <span className="text-slate-500">{phaseLabel(s.phase)}</span>
            </div>
            <h3 className="font-semibold text-sm">{s.title}</h3>
            {sessionDetail(s)}
            {s.exercises && s.exercises.length > 0 && (
              <details className="pt-1">
                <summary className="cursor-pointer text-xs text-emerald-300 min-h-[44px] flex items-center">Exercices ({s.exercises.length})</summary>
                <ul className="text-xs text-slate-300 list-disc pl-4 space-y-0.5">{s.exercises.map((ex, i) => <li key={i}>{ex}</li>)}</ul>
              </details>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <div className="text-right text-xs">
              <div className="font-semibold">{s.targetDurationMin} min</div>
              <div className="text-slate-500">Charge {s.targetLoad}</div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleSessionStatus(s.id)}
              className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                s.status === 'completed'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {s.status === 'completed' ? 'Fait' : 'Valider'}
            </button>
          </div>
        </div>
  );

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
    today: new Date().toISOString().slice(0, 10),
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
                  ? 'Synchronisé avec Supabase'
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
              onChange={(e) => handleGpxFilesUpload(e.target.files)}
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
          <div className="space-y-5">
            {/* Salutation (thème Sommet), ou grande image de tête dans un template */}
            {currentTemplate() ? (
              <TemplateHero template={currentTemplate()!} date={new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                firstName={workspace.profile.fullName.split(' ')[0]} session={workspace.sessions.find((x) => x.date === todayStr && x.status === 'planned')}
                weeks={weekHours(workspace.activities, workspace.sessions, todayStr)} onStart={startRecording}
                caution={['douleur', 'surcharge', 'reprise', 'denivele', 'prudence'].includes(weekWord.phrase.situation)} />
            ) : (
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              <h1 className="text-2xl font-bold mt-0.5">Bonjour {workspace.profile.fullName.split(' ')[0]}</h1>
            </div>
            )}

            {/* Votre semaine : phrase selon la charge (version B neutre ou C ton du coach, au choix dans Profil) */}
            {(() => {
              const { target, version, phrase, pct, advice, fromGemini } = weekWord;
              return (
                <section aria-label="Ta semaine" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                  <p className="text-xs uppercase tracking-wider text-slate-400">{version === 'coach' ? 'Ton coach te dit' : 'Ta semaine'}</p>
                  {fromGemini?.text ? (
                    <p className="text-lg font-semibold leading-snug">{fromGemini.text}<span className="block mt-1 text-xs font-normal text-slate-500">Reformulé par le coach Gemini à partir des règles d’ALTYO</span></p>
                  ) : (
                    <>
                      <p className="text-lg font-semibold leading-snug">{phrase.text}</p>
                      {advice && <p className="text-sm text-sky-200 leading-snug">{advice}</p>}
                    </>
                  )}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>7 derniers jours</span>
                      <span>{metrics.weeklyHours.toLocaleString('fr-FR')} h{target > 0 ? ` sur ${target.toLocaleString('fr-FR')} h visées` : ''}</span>
                    </div>
                    {target > 0 && (
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Objectif d’heures de la semaine">
                        <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  {(() => {
                    // Période, tendance et objectif de chaque indicateur (7 derniers jours comparés aux 7 d'avant)
                    const { cur, prev } = rollingWeeks(workspace.activities, todayStr);
                    const stats: [string, string, number, number][] = [
                      ['Séances', String(cur.sessions), cur.sessions, prev.sessions],
                      ['Distance', `${(Math.round(cur.km * 10) / 10).toLocaleString('fr-FR')} km`, cur.km, prev.km],
                      ['Dénivelé +', `${Math.round(cur.gainM).toLocaleString('fr-FR')} m`, cur.gainM, prev.gainM]
                    ];
                    const noBase = stats.every(([, , , pr]) => trendPct(1, pr) == null);
                    return (
                      <>
                      <dl className="grid grid-cols-3 gap-2 text-xs">
                        {stats.map(([label, value, c, pr]) => {
                          const t = trendPct(c, pr);
                          return (
                            <div key={label}>
                              <dt className="text-slate-400">{label}</dt>
                              <dd className="text-xl font-bold tabular-nums">{value}</dd>
                              {!noBase && <dd className={`tabular-nums ${t == null || t === 0 ? 'text-slate-400' : t > 0 ? 'text-altyo-ok' : 'text-amber-300'}`}>
                                {t == null ? 'pas de semaine avant' : `${t > 0 ? '▲' : t < 0 ? '▼' : '='} ${Math.abs(t)} %`}
                                <span className="sr-only"> par rapport aux 7 jours précédents</span>
                              </dd>}
                            </div>
                          );
                        })}
                      </dl>
                      <button type="button" onClick={() => { setActiveTab('forme'); setFormeSubView('coach'); }}
                        className="min-h-[44px] px-4 rounded-full border border-slate-600 text-sm font-semibold text-slate-200 hover:bg-slate-800 inline-flex items-center gap-2">
                        <Bot className="w-4 h-4 text-sky-400" aria-hidden="true" /> Demander au coach Gemini
                        {pendingRecs.length > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs">{pendingRecs.length} à valider</span>}
                      </button>
                      <p className="text-sm text-slate-500">{noBase ? 'Tendances : visibles dès que la semaine précédente compte une sortie.' : 'Tendances : comparées aux 7 jours précédents.'}</p>
                      </>
                    );
                  })()}
                </section>
              );
            })()}

            {/* Ma prochaine séance : un seul bouton plein, « Créer mon programme » tant qu'il n'y a pas de programme, « Valider » ensuite */}
            {(() => {
              const program = workspace.programs[0];
              const left = program?.goalDate ? daysUntil(program.goalDate, todayStr) : null;
              const create = (
                <button type="button" onClick={() => { setActiveTab('plan'); setPlanSubView('generateur'); }}
                  className="min-h-[48px] px-5 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" aria-hidden="true" /> Créer mon programme
                </button>
              );
              return (
                <section aria-label="Ma prochaine séance" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-wider text-slate-400">Ma prochaine séance</p>
                    {left != null && left >= 0 && <span className="px-2.5 py-0.5 rounded-full bg-sky-500/[0.14] border border-sky-500 text-sky-400 text-xs font-semibold" aria-label={`Objectif dans ${left} jours`}>{left > 0 ? `J-${left}` : 'Jour J'}</span>}
                  </div>
                  {nextSession ? (
                    <>
                      <div>
                        <h2 className="text-xl font-bold leading-tight">{nextSession.title}</h2>
                        <p className="text-sm text-slate-400 mt-1">{nextSession.date === todayStr ? 'Aujourd’hui' : fmtDateFr(nextSession.date)} · {getSportById(nextSession.sport).label} · {nextSession.targetDurationMin} min · {nextSession.intensityZone}</p>
                      </div>
                      {sessionDetail(nextSession)}
                    </>
                  ) : (
                    <>
                      <h2 className="text-xl font-bold leading-tight">Aucune séance prévue</h2>
                      <p className="text-sm text-slate-300">Crée un plan à ton niveau, ou importe une sortie GPS pour démarrer.</p>
                    </>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {nextSession && <ValidateSession done={false} secondary={!program || !!currentTemplate()} onValidate={(fb, felt) => handleToggleSessionStatus(nextSession.id, fb, felt)} />}
                    {!program && create}
                    {!nextSession && needsRef(workspace.profile.primarySport) === 'vma' && !refs.vmaKmh && !refs.thresholdPaceSecKm && refPill('VMA')}
                    {nextSession && <button type="button" onClick={() => { setActiveTab('plan'); setPlanSubView('calendrier'); }} className="min-h-[44px] px-4 rounded-xl border border-slate-600 hover:bg-slate-800 text-slate-200 text-sm font-semibold">Voir l’agenda</button>}
                  </div>
                </section>
              );
            })()}

            {/* Conseil du jour (lot 3) : règles seules, hors ligne, jamais envoyé à l'IA (il peut citer une douleur) */}
            {(() => {
              const advice = dayAdvice;
              const skipKey = `${todayStr}|${advice.kind}`;
              if (adviceSkip === skipKey) {
                return (
                  <p className="text-sm text-slate-400">Conseil du jour masqué. <button type="button" onClick={() => { setAdviceSkip(''); try { localStorage.removeItem('altyo.adviceSkip'); } catch { /* */ } }} className="min-h-[44px] underline underline-offset-2 text-slate-200">Le réafficher</button></p>
                );
              }
              const s = advice.session;
              const planned = !!s && workspace.sessions.some((x) => x.date === todayStr && x.title === s.title);
              return (
                <AdviceCard advice={advice} planned={planned}
                  onSkip={() => { setAdviceSkip(skipKey); try { localStorage.setItem('altyo.adviceSkip', skipKey); } catch { /* */ } }}
                  onAdd={() => {
                    if (!s) return;
                    const created: PlannedSession = {
                      id: crypto.randomUUID(), userId: workspace.profile.id, date: todayStr, sport: workspace.profile.primarySport, title: s.title,
                      sessionType: s.sessionType, phase: s.zone === 'Z1' ? 'recuperation' : 'developpement', targetDurationMin: s.durationMin,
                      intensityZone: s.zone, targetLoad: Math.round(s.durationMin * (s.zone === 'Z1' ? 0.6 : 0.85)),
                      description: `Proposée par le conseil du jour : ${advice.conseil}`, status: 'planned'
                    };
                    haptic();
                    setWorkspace((prev) => (prev ? { ...prev, sessions: [...prev.sessions, created].sort((a, b) => a.date.localeCompare(b.date)) } : prev));
                    if (canSyncCloud(workspace.profile)) pushSessionsToCloud(workspace.profile, [created]);
                  }} />
              );
            })()}

            {/* Conditions du jour : dernière position connue, sinon départ de la dernière sortie avec trace */}
            {(() => {
              const last = lastPosition();
              const withTrack = workspace.activities.find((a) => a.points.length > 0);
              return <ConditionsCard position={last ?? (withTrack ? { lat: withTrack.points[0].lat, lon: withTrack.points[0].lon } : null)} />;
            })()}

            <WeekStrip sessions={workspace.sessions} activities={workspace.activities} onOpen={() => { setActiveTab('plan'); setPlanSubView('calendrier'); }} />

            {/* Journal du jour en trois touches : disparaît dès qu'une saisie existe pour aujourd'hui */}
            {!workspace.wellness.some((w) => w.date === todayStr) && (
              <QuickWellness
                onSave={(q) => saveWellnessEntry({ date: todayStr, ...q })}
                onMore={() => { setActiveTab('forme'); setFormeSubView('bienetre'); }}
              />
            )}

            {/* État du jour : le verdict d'abord, l'explication en mots simples sur demande (une seule carte au lieu de deux) */}
            {readiness && <ReadinessCard readiness={readiness} />}
            <details className="group rounded-2xl bg-slate-900 border border-slate-800">
              <summary className="min-h-[48px] px-4 flex items-center justify-between cursor-pointer text-sm font-semibold list-none">
                Ma forme en détail <ChevronRight className="w-4 h-4 text-slate-400 transition group-open:rotate-90" aria-hidden="true" />
              </summary>
              <div className="px-1 pb-1"><FormeEnClair metrics={metrics} /></div>
            </details>

            {/* Alerte Coach IA si recommandation en attente */}
            {pendingRecs.length > 0 && (
              <div className="rounded-2xl bg-slate-900 border border-amber-500/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                    <Bot className="w-4 h-4" />
                    <span>Proposition d’ajustement du Coach ({workspace.profile.coachStyle})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('forme');
                      setFormeSubView('coach');
                    }}
                    className="text-xs text-slate-400 hover:text-white flex items-center gap-0.5"
                  >
                    Tout voir <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{pendingRecs[0].summary}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyRecommendation(pendingRecs[0], true)}
                    className="px-3.5 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-xs font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Appliquer ({pendingRecs[0].proposedAction.label})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyRecommendation(pendingRecs[0], false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                  >
                    Ignorer
                  </button>
                </div>
              </div>
            )}

            {/* Dernière activité GPS + Objectifs actifs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Dernière activité</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('activites');
                      setFicheOpen(false);
                      setActivitesSubView('historique');
                    }}
                    className="px-2 -mr-2 min-w-[48px] text-xs text-sky-400 hover:underline"
                  >
                    Historique complet
                  </button>
                </div>
                {workspace.activities[0] ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{activityTitle(workspace.activities[0])}</span>
                      <span className="text-xs text-slate-400 whitespace-nowrap">{fullDate(workspace.activities[0].date)}</span>
                    </div>
                    {lastElevation && (
                      <svg width="100%" height="54" viewBox="0 0 320 54" preserveAspectRatio="none" aria-hidden="true">
                        <path d={lastElevation.area} fill="rgb(var(--sky-500) / 0.14)" />
                        <path d={lastElevation.line} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                      </svg>
                    )}
                    <div className="grid grid-cols-4 gap-2 text-xs text-slate-400">
                      <span><strong className="block font-display text-base text-slate-100">{kmText(workspace.activities[0].distanceKm) ?? '—'}</strong>distance</span>
                      <span><strong className="block font-display text-base text-slate-100">+{Math.round(workspace.activities[0].elevationGainM || 0).toLocaleString('fr-FR')} m</strong>D+</span>
                      <span><strong className="block font-display text-base text-slate-100">{formatDuration(workspace.activities[0].durationSec)}</strong>durée</span>
                      <span><strong className="block font-display text-base text-slate-100">{workspace.activities[0].trainingLoad}</strong>Charge</span>
                    </div>
                    {lastZones && (
                      <div className="space-y-1">
                        <div
                          className="flex h-2 rounded-full overflow-hidden bg-slate-800"
                          role="img"
                          aria-label={`Temps par zone de FC : ${lastZones.map((z) => `${z.zone} ${z.min} min`).join(', ')}`}
                        >
                          {lastZones.map((z) => (
                            <span key={z.zone} style={{ width: `${z.pct}%`, background: z.color }} />
                          ))}
                        </div>
                        <p className="text-sm text-slate-400">
                          {workspace.activities[0].avgHr ? `FC moy ${workspace.activities[0].avgHr} bpm · ` : ''}
                          {lastZones.filter((z) => z.min > 0).map((z) => `${z.zone} ${z.min} min`).join(' · ')}
                        </p>
                      </div>
                    )}
                    <LastAnalysisButton
                      activity={workspace.activities[0]}
                      ctx={analysisCtx}
                      onOpen={() => { setSelectedActivityId(workspace.activities[0].id); setFicheOpen(true); setActiveTab('activites'); setActivitesSubView('historique'); }}
                    />
                    {workspace.activities[0].points.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplayActivityId(workspace.activities[0].id);
                          setActiveTab('carte');
                          setCartesMode('replay');
                        }}
                        className="mt-1 w-full min-h-[48px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-sm font-semibold flex items-center justify-center gap-2"
                      >
                        <Play className="w-5 h-5" /> Lancer le Replay 3D
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-slate-400">Aucune activité pour l’instant : importe ta première sortie, ou enregistre-la avec le bouton rouge.</p>
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold text-sm inline-flex items-center gap-1.5">
                      <Upload className="w-4 h-4" aria-hidden="true" /> Importer une sortie (GPX, TCX, FIT)
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Objectifs actifs</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profil');
                      setProfilSubView('donnees');
                    }}
                    className="px-2 -mr-2 min-w-[48px] text-xs text-sky-400 hover:underline"
                  >
                    Gérer
                  </button>
                </div>
                {workspace.goals.length === 0 ? (
                  <p className="text-sm text-slate-500">Aucun objectif défini pour le moment.</p>
                ) : (
                  <div className="space-y-2.5">
                    {workspace.goals.slice(0, 3).map((g) => {
                      const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                      return (
                        <div key={g.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium pr-2">{g.title}</span>
                            <span className="tabular-nums text-slate-400 shrink-0">
                              {g.currentValue} / {g.targetValue} {g.unit}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <GearAlerts gear={workspace.gear ?? []} activities={workspace.activities} />

          </div>
        )}

        {/* ==================== 2. PLAN (CALENDRIER / GÉNÉRATEUR / BIBLIOTHÈQUE) ==================== */}
        {activeTab === 'plan' && (
          <div className="space-y-4">
            <SegmentedTabs label="Plan" value={planSubView} onChange={setPlanSubView} tabs={[{ id: 'calendrier', label: 'Agenda' }, { id: 'generateur', label: 'Programme' }, { id: 'bibliotheque', label: 'Séances types' }] as const} />

            {planSubView === 'calendrier' && (
              <div className="space-y-3">
                {workspace.programs[0]?.goalDate && <ObjectiveCard program={workspace.programs[0]} today={todayStr} />}
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Séances planifiées ({workspace.sessions.length})</h2>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleExportIcs}
                      className="px-3 py-1.5 min-h-[44px] rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Agenda (.ics)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanSubView('generateur')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Nouveau programme
                    </button>
                  </div>
                </div>
                <PlanRecalibrate sessions={workspace.sessions} today={todayStr} onApply={handleRecalibrate} />

                {workspace.sessions.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
                    <p className="text-sm text-slate-400">
                      Ton agenda d’entraînement est vierge. Génère un plan sur-mesure ou pioche dans les séances types.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPlanSubView('generateur')}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs"
                    >
                      Créer mon programme
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <PlanForecast history={history} sessions={workspace.sessions} goalDate={workspace.programs[0]?.goalDate} />
                    <PlanCalendar
                      sessions={workspace.sessions}
                      today={todayStr}
                      goalDate={workspace.programs[0]?.goalDate}
                      sportLabel={(sp) => getSportById(sp).label}
                      detail={sessionDetail}
                      onToggle={handleToggleSessionStatus}
                      onNewProgram={() => setPlanSubView('generateur')}
                    />
                    {agenda.past.length > 0 && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-xs text-slate-400 py-2 min-h-[44px] flex items-center">
                          Séances passées ({agenda.past.length}{agenda.missed ? pluriel(`, dont ${agenda.missed} non validée(s)`) : ''})
                        </summary>
                        <div className="space-y-2.5 pt-2">{agenda.past.map(renderPlanned)}</div>
                      </details>
                    )}
                  </div>
                )}
              </div>
            )}

            {planSubView === 'generateur' && draftPlan && (
              <PlanPreview
                title={draftPlan.program.title}
                sessions={draftPlan.sessions}
                sportLabel={(sp) => getSportById(sp).label}
                onChange={(s) => setDraftPlan((d) => (d ? { ...d, sessions: s } : d))}
                onConfirm={handleConfirmDraft}
                onCancel={() => setDraftPlan(null)}
              />
            )}

            {planSubView === 'generateur' && !draftPlan && (
              <form
                onSubmit={handleGenerateProgram}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-base font-bold">Ton programme sur mesure</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-300 font-medium">Nom du programme</span>
                    <input
                      type="text"
                      value={progTitle}
                      onChange={(e) => setProgTitle(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>

                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-slate-300 font-medium">Sport principal</span>
                    <select
                      value={progSport}
                      onChange={(e) => { const sp = e.target.value as SportId; setProgSport(sp); setProgKm(KM_RANGE[sp]?.def ?? 40); }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      {Object.values(SPORTS_CATALOG).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>
                  </label>

                                    <label className="space-y-1">
                    <span className="text-slate-300 font-medium">Date de l’objectif</span>
                    <input
                      type="date"
                      value={progGoalDate}
                      onChange={(e) => setProgGoalDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-slate-300 font-medium">Séances / semaine ({progDays})</span>
                    <input
                      type="range"
                      min={2}
                      max={7}
                      value={progDays}
                      onChange={(e) => setProgDays(Number(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </label>

                  {paceMinPerKm(progSport) ? (
                    <label className="space-y-1">
                      <span className="text-slate-300 font-medium">Distance par semaine ({progKm} km)</span>
                      <input
                        type="range"
                        min={KM_RANGE[progSport]?.min ?? 10}
                        max={KM_RANGE[progSport]?.max ?? 120}
                        step={KM_RANGE[progSport]?.step ?? 5}
                        value={progKm}
                        onChange={(e) => setProgKm(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                      <span className="text-xs text-slate-500">
                        Soit environ {String(Math.round(((progKm * (paceMinPerKm(progSport) ?? 6)) / 60) * 10) / 10).replace(".", ",")} h par semaine, à une allure de footing de référence.
                      </span>
                    </label>
                  ) : (
                    <label className="space-y-1">
                      <span className="text-slate-300 font-medium">Volume hebdo cible ({progHours} h)</span>
                      <input
                        type="range"
                        min={2}
                        max={20}
                        step={0.5}
                        value={progHours}
                        onChange={(e) => setProgHours(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                  )}
                  </div>
                </div>

                {(() => {
                  const pace = paceMinPerKm(progSport);
                  const level = recentLevel(workspace.activities, progSport);
                  const guard = startGuard(pace ? progKm : progHours, level ? (pace ? level.kmPerWeek : level.hoursPerWeek) : undefined, pace ? 'km' : 'h');
                  const kr = KM_RANGE[progSport];
                  const useLevel = () => {
                    if (!level) return;
                    if (pace) setProgKm(Math.max(kr?.min ?? 10, Math.min(kr?.max ?? 120, Math.round(level.kmPerWeek / (kr?.step ?? 5)) * (kr?.step ?? 5))));
                    else setProgHours(Math.max(2, Math.min(20, Math.round(level.hoursPerWeek * 2) / 2)));
                  };
                  return (
                    <div className="space-y-1 text-xs">
                      {level ? (
                        <p role="status" className="text-slate-300">
                          Ton niveau réel ({getSportById(progSport).label}, 4 dernières semaines) : {String(level.kmPerWeek).replace('.', ',')} km, {level.gainPerWeek} m D+, {String(level.hoursPerWeek).replace('.', ',')} h par semaine.{' '}
                          <button type="button" onClick={useLevel} className="underline text-emerald-300 min-h-[44px]">Partir de ce niveau</button>
                        </p>
                      ) : (
                        <p role="status" className="text-slate-500">Niveau réel indisponible : aucune sortie de ce sport sur les 4 dernières semaines.</p>
                      )}
                      {guard && <p role="alert" className="text-amber-300">{guard}</p>}
                    </div>
                  );
                })()}

                <div className="space-y-3 text-xs">
                  <div className="text-slate-300 font-medium">Ce que tu prépares</div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-400">Distance (km)</span>
                      <input type="number" min={0} step={1} value={progGoalKm} onChange={(e) => setProgGoalKm(e.target.value)} placeholder="Facultatif" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">D+ (m)</span>
                      <input type="number" min={0} step={50} value={progGoalDp} onChange={(e) => setProgGoalDp(e.target.value)} placeholder="Facultatif" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
                    </label>
                  </div>
                  <p className="text-slate-400">Ou lire le tracé de la course :</p>
                  <GpxDropzone onFile={handleGoalGpx} />
                  {progGpxMsg && <p role="status" className="text-slate-300">{progGpxMsg}</p>}
                  {Number(progGoalKm) > 0 && Number(progGoalDp) > 0 && (
                    <p className="text-slate-400">Pente moyenne de l’objectif : {Math.round(Number(progGoalDp) / Number(progGoalKm))} m de D+ par km.</p>
                  )}
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Progression</span>
                    <select value={progProgression} onChange={(e) => setProgProgression(e.target.value as Progression)} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <option value="prudente">Prudente (+2 % / sem.)</option>
                      <option value="standard">Standard (+3 % / sem.)</option>
                      <option value="ambitieuse">Ambitieuse (+4 % / sem.)</option>
                    </select>
                    <span className="block text-slate-400">Une semaine allégée toutes les {progProgression === 'prudente' ? 3 : 4} semaines.</span>
                  </label>
                  <label className="flex items-start gap-2 min-h-[44px]">
                    <input type="checkbox" checked={progJalons} onChange={(e) => setProgJalons(e.target.checked)} className="w-5 h-5 mt-0.5" />
                    <span className="text-slate-300">Ajouter des séances jalons : un test de forme à mi-parcours et une répétition générale l’avant-dernière semaine. Elles remplacent des séances existantes, sans changer la charge.</span>
                  </label>
                  {!NO_STRENGTH_SPORTS.includes(progSport) && (
                    <label className="flex items-start gap-2 min-h-[44px]">
                      <input type="checkbox" checked={progStrength} onChange={(e) => setProgStrength(e.target.checked)} className="w-5 h-5 mt-0.5" />
                      <span className="text-slate-300">Ajouter une séance de renforcement par semaine, avec des exercices adaptés au sport. Placée loin des séances dures, allégée en semaine allégée, absente en semaine d’affûtage.</span>
                    </label>
                  )}
                </div>

                <fieldset className="space-y-2 text-xs">
                  <legend className="text-slate-300 font-medium">Mes créneaux d’entraînement</legend>
                  <p className="text-slate-400">
                    Coche les jours où tu peux t’entraîner et donne l’heure de début et de fin. Les séances sont placées sur ces créneaux,
                    les plus longues sur les créneaux les plus longs. Sans créneau, le générateur choisit les jours.
                  </p>
                  {DAY_NAMES.map((name, i) => {
                    const day = i + 1;
                    const slot = progSlots.find((s) => s.day === day);
                    const setSlot = (patch: Partial<DaySlot> | null) =>
                      setProgSlots((prev) => (patch === null ? prev.filter((s) => s.day !== day) : prev.some((s) => s.day === day) ? prev.map((s) => (s.day === day ? { ...s, ...patch } : s)) : [...prev, { day, start: '18:00', end: '19:00', ...patch }]));
                    return (
                      <div key={day} className="flex flex-wrap items-center gap-2 min-h-[44px]">
                        <label className="flex items-center gap-2 w-28 min-h-[48px]">
                          <input type="checkbox" checked={!!slot} onChange={(e) => setSlot(e.target.checked ? {} : null)} className="w-5 h-5" />
                          <span className="text-slate-200">{name}</span>
                        </label>
                        {slot && (
                          <>
                            <input type="time" aria-label={`${name} : début`} value={slot.start} onChange={(e) => setSlot({ start: e.target.value })} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-800" />
                            <span className="text-slate-500">à</span>
                            <input type="time" aria-label={`${name} : fin`} value={slot.end} onChange={(e) => setSlot({ end: e.target.value })} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-800" />
                            <span className="text-slate-500">{Math.max(0, slotMinutes(slot))} min</span>
                          </>
                        )}
                      </div>
                    );
                  })}
                  {progSlots.length > 0 && (
                    <p className="text-slate-400">
                      {pluriel(`${progSlots.length} créneau(x)`)}, {totalSlotHours(progSlots).toLocaleString('fr-FR')} h disponibles par semaine
                      {progSlots.length < progDays ? pluriel(` : le plan aura ${progSlots.length} séance(s) par semaine, pas ${progDays}`) : ''}.
                    </p>
                  )}
                  {progError && <p role="alert" className="text-amber-300">{progError}</p>}
                </fieldset>

                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" /> Générer mon plan complet
                </button>
              </form>
            )}

            {planSubView === 'bibliotheque' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-base font-bold">Bibliothèque de séances structurées</h2>
                  <select
                    value={libSportFilter}
                    onChange={(e) => setLibSportFilter(e.target.value as SportId | 'all')}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                  >
                    <option value="all">Tous les sports (12)</option>
                    {Object.values(SPORTS_CATALOG).map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                </div>

                <ThresholdCalculators profile={workspace.profile} onSave={(patch) => setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...patch } } : prev))} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sessionLibrary.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                            {getSportById(tpl.sport).label}
                          </span>
                          <span className="text-slate-400">
                            {tpl.targetDurationMin} min • {tpl.intensityZone}
                          </span>
                        </div>
                        <h3 className="font-semibold text-sm">{tpl.title}</h3>
                        {sessionDetail(tpl)}
                        {tpl.exercises && tpl.exercises.length > 0 && (
                          <ul className="text-xs text-slate-300 list-disc pl-4 pt-1 space-y-0.5">
                            {tpl.exercises.map((ex, i) => (
                              <li key={i}>{ex}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddLibrarySessionToTomorrow(tpl)}
                        className="w-full py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-semibold transition flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> Planifier pour demain
                      </button>
                    </div>
                  ))}
                </div>
              </div>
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
                    <ActivityList
                      activities={workspace.activities}
                      onOpen={(id) => { setSelectedActivityId(id); setFicheOpen(true); }}
                      onReplay={(id) => { setReplayActivityId(id); setCartesMode('replay'); setActiveTab('carte'); }}
                    />
                    <button type="button" onClick={handleExportCsv} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5" /> Exporter mes sorties (.csv)
                    </button>
                  </>
                ) : (() => {
                  const a = selectedActivity;
                  const zones = hrZoneSeconds(a, hrRefOf(workspace.profile, workspace.activities));
                  const items = [
                    a.avgHr && `FC moy ${a.avgHr} bpm`,
                    a.maxHr && `FC max ${a.maxHr} bpm`,
                    a.avgCadence && `Cadence ${a.avgCadence}`,
                    a.avgPower && `Puissance ${a.avgPower} W`,
                    a.calories && `${a.calories} kcal`,
                    a.trainingEffect && `Effet d’entraînement ${a.trainingEffect.toFixed(1)}${a.anaerobicTrainingEffect ? ` / anaérobie ${a.anaerobicTrainingEffect.toFixed(1)}` : ''}`
                  ].filter(Boolean);
                  const sec = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs';
                  const sum = 'cursor-pointer text-sm font-semibold min-h-[44px] flex items-center';
                  return (
                    <div className="space-y-3">
                      <button type="button" onClick={() => setFicheOpen(false)} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-xs flex items-center gap-1.5">
                        <ArrowLeft className="w-3.5 h-3.5" /> Historique
                      </button>
                      {a.points.length >= 2 ? (
                        <TrackHero points={a.points} onReplay={() => { setReplayActivityId(a.id); setCartesMode('replay'); setActiveTab('carte'); }} />
                      ) : (
                        <p className="text-sm text-slate-500">Pas de trace GPS : carte et replay indisponibles pour cette sortie.</p>
                      )}
                      <div>
                        <div className="text-xs text-slate-400">{fullDate(a.date)} · {getSportById(a.sport).label}</div>
                        <h2 className="text-base font-bold">{activityTitle(a)}</h2>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[['Distance', a.distanceKm ? `${String(a.distanceKm).replace('.', ',')} km` : 'indisponible'], ['Durée', a.durationSec ? formatDuration(a.durationSec) : 'indisponible'], ['Dénivelé positif', `+${a.elevationGainM || 0} m`]].map(([l, v]) => (
                          <div key={l} className="rounded-xl bg-slate-900 border border-slate-800 p-3">
                            <div className="text-xs text-slate-400">{l}</div>
                            <div className="font-display text-lg font-bold">{v}</div>
                          </div>
                        ))}
                      </div>
                      <p className="text-sm text-slate-400">Vitesse moyenne {a.avgSpeedKmh ? `${a.avgSpeedKmh} km/h` : 'indisponible'} · Charge {a.trainingLoad}</p>
                      <SessionAnalysisPanel activity={a} ctx={analysisCtx} onAsk={() => { setCoachFocusId(a.id); setActiveTab('forme'); setFormeSubView('coach'); }} />
                      {a.hcRoutePending && (
                        <button type="button" onClick={() => handleFetchHcRoute(a)} className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500/20 text-sky-300 text-xs font-semibold">
                          Récupérer la trace GPS de « {a.title} » (Health Connect)
                        </button>
                      )}
                      <details open className={sec}>
                        <summary className={sum}>Données de la montre</summary>
                        {items.length || zones ? (
                          <div className="space-y-2">
                            {items.length > 0 && <p className="text-slate-300">{items.join(' • ')}</p>}
                            {zones && (
                              <p className="text-slate-400 font-mono">
                                {(['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((z) => `${z} ${Math.round(zones[z] / 60)} min`).join(' · ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-500">Indisponible : cette sortie n’a pas de données de montre.</p>
                        )}
                      </details>
                      {a.splits.length > 0 && (
                        <details className={sec}>
                          <summary className={sum}>Temps de passage par km</summary>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead className="text-slate-400 border-b border-slate-800">
                                <tr><th className="py-2">Km</th><th className="py-2">Allure</th><th className="py-2">Allure effort</th><th className="py-2">Dénivelé</th></tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {a.splits.map((sp) => (
                                  <tr key={sp.km}>
                                    <td className="py-1.5 font-mono">{sp.km}</td>
                                    <td className="py-1.5">{sp.paceMinPerKm.toFixed(2)} min/km</td>
                                    <td className="py-1.5 text-emerald-400">{sp.effortPaceMinPerKm.toFixed(2)} min/km</td>
                                    <td className="py-1.5">{sp.elevDiffM > 0 ? `+${sp.elevDiffM} m` : `${sp.elevDiffM} m`}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </details>
                      )}
                      <details className={sec}>
                        <summary className={sum}>Actions : sport, matériel, partage</summary>
                        <div className="space-y-3">
                          <ActivitySportSelect activity={a} onChange={handleActivityUpdate} />
                          <GearSelect activity={a} gear={workspace.gear ?? []} onChange={handleActivityUpdate} />
                          <MediaExportPanel activity={a} />
                          {a.sport === 'ski_touring' && <SkiPhasesPanel activity={a} onChange={handleActivityUpdate} />}
                        </div>
                      </details>
                    </div>
                  );
                })()}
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
              <div className="space-y-4">
                <PeriodCompareCard activities={workspace.activities} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                    <div className="grid grid-cols-[1fr_auto] items-center -mr-3 text-xs text-slate-400"><span>Forme de fond (CTL)</span><HelpTip className="contents" label={GLOSSARY.ctl[0]}>{GLOSSARY.ctl[1]}</HelpTip></div>
                    <div className="text-2xl font-bold tabular-nums text-sky-400 mt-1">{fmtMetric(metrics.ctl)}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                    <div className="grid grid-cols-[1fr_auto] items-center -mr-3 text-xs text-slate-400"><span>Fatigue récente (ATL)</span><HelpTip className="contents" label={GLOSSARY.atl[0]}>{GLOSSARY.atl[1]}</HelpTip></div>
                    <div className="text-2xl font-bold tabular-nums text-amber-400 mt-1">{fmtMetric(metrics.atl)}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                    <div className="grid grid-cols-[1fr_auto] items-center -mr-3 text-xs text-slate-400"><span>Fraîcheur (TSB)</span><HelpTip className="contents" label={GLOSSARY.tsb[0]}>{GLOSSARY.tsb[1]}</HelpTip></div>
                    <div className="text-2xl font-bold tabular-nums text-emerald-400 mt-1">{fmtMetric(metrics.tsb, true)}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                    <div className="grid grid-cols-[1fr_auto] items-center -mr-3 text-xs text-slate-400"><span>Montée de charge (ACWR)</span><HelpTip className="contents" label={GLOSSARY.acwr[0]}>{GLOSSARY.acwr[1]}</HelpTip></div>
                    <div className="text-2xl font-bold tabular-nums mt-1">{fmtMetric(metrics.acwr)}</div>
                  </div>
                </div>
                <FormeCurve history={history} />
                <LoadDetails metrics={metrics} />
                <MultisportPanel activities={workspace.activities} maxHr={hrRefOf(workspace.profile, workspace.activities)} />

                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                  <h3 className="text-sm font-semibold">
                    Répartition des intensités cardio
                    <HelpTip label="les zones de fréquence cardiaque">
                      Les zones sont des tranches de ta fréquence cardiaque maximale : Z1 moins de 60 % (récupération), Z2 de 60 à 70 % (endurance, on peut parler), Z3 de 70 à 80 % (soutenu), Z4 de 80 à 90 % (seuil, difficile), Z5 à partir de 90 % (très dur, court). Beaucoup de Z1 et Z2 avec un peu de Z4 et Z5 est la répartition classique d’une bonne préparation.
                    </HelpTip>
                  </h3>
                  {!metrics.zoneDistribution && (
                    <p className="text-sm text-slate-400">
                      Aucune donnée de fréquence cardiaque sur les 7 derniers jours (ou FC max inconnue : renseigne-la dans Profil).
                    </p>
                  )}
                  <div className="space-y-2 text-xs">
                    {metrics.zoneDistribution && (['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((zone) => {
                      const pct = metrics.zoneDistribution![zone];
                      return (
                        <div key={zone} className="space-y-1">
                          <div className="flex justify-between">
                            <span>Zone {zone}</span>
                            <span className="font-mono">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ==================== CARTE (onglet dédié) : Préparer (guider, maquette 3D), Relire (bilan, replay 3D), Historique (chaleur, temps) ==================== */}
        {activeTab === 'carte' && (
          <div className="space-y-3">
            <SegmentedTabs label="Carte" value={mapGroup.id} onChange={(id) => { const g = MAP_GROUPS.find((x) => x.id === id)!; if (g !== mapGroup) setCartesMode(g.modes[0][0]); }} tabs={MAP_GROUPS} />
            <div className="relative">
            {cartesMode === 'maquette' ? (
              <Suspense fallback={MAP_SKELETON}>
                <ClayExploreView views={mapViews} activities={workspace.activities} guides={workspace.guides ?? []} pois={workspace.pois ?? []} racePois={racePois} onChangePois={(p) => setWorkspace((prev) => (prev ? { ...prev, pois: p } : prev))} />
              </Suspense>
            ) : cartesMode === 'analyse' ? (
              <Suspense fallback={MAP_SKELETON}>
                <AnalysisCockpit views={mapViews} activities={workspace.activities} maxHr={hrRefOf(workspace.profile, workspace.activities)} pois={[...racePois, ...(workspace.pois ?? [])]} />
              </Suspense>
            ) : cartesMode === 'navigation' ? (
              <Suspense fallback={MAP_SKELETON}>
                <NavigationView views={mapViews}
                  key={navGuideId ?? 'nav'}
                  initialGuideId={navGuideId}
                  activities={workspace.activities}
                  guides={workspace.guides ?? []}
                  pois={[...racePois, ...(workspace.pois ?? [])]}
                  onAddPoi={(p) => setWorkspace((prev) => (prev ? { ...prev, pois: [...(prev.pois ?? []), p] } : prev))}
                  onChangeGuides={(g) => setWorkspace((prev) => (prev ? { ...prev, guides: g } : prev))}
                />
              </Suspense>
            ) : cartesMode === 'replay' ? (
              <Suspense fallback={MAP_SKELETON}>
                <Map2D3DView views={mapViews}
                  activeTab="replay"
                  activities={workspace.activities}
                  selectedActivityId={replayActivityId}
                  pois={workspace.pois ?? []}
                  racePois={racePois}
                  onAddPoi={(p) => setWorkspace((prev) => (prev ? { ...prev, pois: [...(prev.pois ?? []), p] } : prev))}
                  onRemovePoi={(id) => setWorkspace((prev) => (prev ? { ...prev, pois: (prev.pois ?? []).filter((x) => x.id !== id) } : prev))}
                  guides={workspace.guides ?? []}
                  onChangeGuides={(g) => setWorkspace((prev) => (prev ? { ...prev, guides: g } : prev))}
                  ftpWatts={workspace.profile.ftpWatts}
                />
              </Suspense>
            ) : (
              <Suspense fallback={MAP_SKELETON}>
                <HistoryMapView views={mapViews} activities={workspace.activities} mode={cartesMode === 'temps' ? 'temps' : 'chaleur'} onOpenActivity={(id) => { setSelectedActivityId(id); setFicheOpen(true); setActiveTab('activites'); setActivitesSubView('historique'); }} />
              </Suspense>
            )}
            </div>
            {(cartesMode === 'temps' || cartesMode === 'chaleur') && (() => {
              const noTrack = workspace.activities.filter((a) => a.points.length < 2).length;
              return (
                <section aria-label="Dernières sorties" className="space-y-3">
                  {noTrack > 0 && (
                    <p role="status" className="rounded-xl bg-slate-900 border border-amber-500/40 px-3 py-2.5 text-sm text-slate-200">
                      {noTrack > 1 ? `${noTrack} séances importées` : '1 séance importée'} sans trace GPS : {noTrack > 1 ? 'elles comptent' : 'elle compte'} dans tes statistiques, pas sur la carte.
                    </p>
                  )}
                  {workspace.activities.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                      {workspace.activities.slice(0, 8).map((a) => (
                        <button key={a.id} type="button" onClick={() => { setSelectedActivityId(a.id); setFicheOpen(true); setActivitesSubView('historique'); setActiveTab('activites'); }}
                          className="shrink-0 w-[190px] rounded-2xl bg-slate-900 border border-slate-800 p-3 text-left flex flex-col gap-2">
                          <span className="flex items-center gap-2">
                            <SportIconBadge sport={a.sport} className="w-11 h-11" />
                            {a.points.length >= 2 && <TrackThumb points={a.points} w={100} h={44} className="flex-1 h-11 rounded-xl bg-slate-950" />}
                          </span>
                          <span className="text-sm font-semibold leading-snug">{activityTitle(a)}</span>
                          <span className="text-xs text-slate-400 mt-auto">{fullDate(a.date)}</span>
                          <span className="text-base font-bold leading-none tabular-nums">{kmText(a.distanceKm) ?? 'Sans distance'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full min-h-[48px] rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2">
                    <Upload className="w-4 h-4" aria-hidden="true" /> Importer un fichier GPX
                  </button>
                </section>
              );
            })()}
          </div>
        )}

        {/* ==================== 4. FORME & COACH (COACH IA / CHARGE / BIEN-ÊTRE) ==================== */}
        {activeTab === 'forme' && (
          <div className="space-y-4">
            <SegmentedTabs label="Coach" value={formeSubView} onChange={setFormeSubView} tabs={[{ id: 'coach', label: 'Coach IA' }, { id: 'bienetre', label: 'Bien-être' }] as const} />

            {formeSubView === 'coach' && (
              <div className="space-y-4">
                {canSyncCloud(workspace.profile) && (
                  <section aria-label="Le mot du jour" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wider text-slate-400">Le mot du jour</p>
                    <p className="text-sm text-slate-200">{weekWord.fromGemini?.text ?? weekWord.rule}</p>
                    {!weekWord.fromGemini?.text && weekWord.phrase.situation !== 'douleur' && (
                      <button type="button" onClick={() => handleCoachDay(weekWord.rule)} disabled={!!weekWord.fromGemini?.loading} className="min-h-[44px] px-4 rounded-full border border-slate-600 text-sm font-semibold text-slate-200 disabled:opacity-50">
                        {weekWord.fromGemini?.loading ? 'Le coach réfléchit…' : 'Le reformuler avec Gemini'}
                      </button>
                    )}
                    {weekWord.fromGemini?.error && <p role="alert" className="text-xs text-rose-300">{weekWord.fromGemini.error}</p>}
                  </section>
                )}
                <CoachChat
                  inputs={chatInputs}
                  coachStyle={workspace.profile.coachStyle}
                  canAI={analysisCtx.canAI}
                  focusTitle={coachFocus?.title}
                  onClearFocus={() => setCoachFocusId(null)}
                />
                <CoachMemoryPanel
                  items={workspace.coachMemory ?? []}
                  onChange={(items) => setWorkspace((prev) => (prev ? { ...prev, coachMemory: items } : prev))}
                />
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-2">
                      <Bot className="w-4 h-4 text-emerald-400" /> Style de coaching actif
                    </h2>
                    <p className="text-sm text-slate-400 mt-0.5">
                      Adapte automatiquement le ton et les ajustements de charge après chaque sortie.
                    </p>
                  </div>
                  <select
                    value={workspace.profile.coachStyle}
                    onChange={(e) => {
                      const style = e.target.value as CoachStyle;
                      setWorkspace((prev) =>
                        prev ? { ...prev, profile: { ...prev.profile, coachStyle: style } } : prev
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                  >
                    <option value="bienveillant">Bienveillant</option>
                    <option value="encourageant">Encourageant</option>
                    <option value="analytique">Analytique</option>
                    <option value="exigeant">Exigeant</option>
                    <option value="direct">Direct</option>
                  </select>
                </div>

                {workspace.recommendations.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center text-xs text-slate-400">
                    Importe ou saisis une séance pour déclencher l’analyse adaptative du Coach ALTYO.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {workspace.recommendations.map((rec) => (
                      <div key={rec.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-emerald-400 capitalize">Coach {rec.style}</span>
                          <span className="text-slate-500">{rec.createdAt.slice(0, 10)}</span>
                        </div>
                        {rec.situation && <p className="text-sm text-slate-400"><strong className="text-slate-300">Situation initiale :</strong> {rec.situation}</p>}
                        <p className="text-sm font-medium text-slate-100"><span className="sr-only">Modification proposée : </span>{rec.summary}</p>
                        <p className="text-sm text-slate-400"><strong className="text-slate-300">Justification :</strong> {rec.rationale}</p>
                        {rec.consequences && <p className="text-sm text-slate-400"><strong className="text-slate-300">Conséquences :</strong> {rec.consequences}</p>}
                        {rec.aiExplanation && (
                          <div className="rounded-xl bg-slate-950 border border-sky-500/30 p-3 text-xs text-slate-300 space-y-1">
                            <p className="font-semibold text-sky-300">L’explication du coach Gemini</p>
                            <p className="whitespace-pre-line">{rec.aiExplanation}</p>
                            <p className="text-sm text-slate-500">Texte rédigé par IA. La modification elle-même est calculée par les règles d’ALTYO ci-dessus.</p>
                          </div>
                        )}
                        {!rec.aiExplanation && canSyncCloud(workspace.profile) && (
                          <div className="space-y-1">
                            <button
                              type="button"
                              onClick={() => handleExplainRec(rec)}
                              disabled={explain?.id === rec.id && !explain.error}
                              className="px-3 py-2 min-h-[44px] rounded-xl border border-sky-500/40 text-sky-300 text-xs font-semibold disabled:opacity-60"
                            >
                              {explain?.id === rec.id && !explain.error ? 'Explication en cours…' : 'Expliquer avec le coach Gemini'}
                            </button>
                            {explain?.id === rec.id && explain.error && <p className="text-sm text-rose-300" role="alert">{explain.error}</p>}
                          </div>
                        )}

                        {rec.status === 'pending' ? (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleApplyRecommendation(rec, true)}
                              className="px-3.5 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-xs font-semibold flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> Accepter ({rec.proposedAction.label})
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyRecommendation(rec, false)}
                              className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                            >
                              Refuser
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            Statut : {rec.status === 'accepted' ? 'Appliquée au planning' : 'Ignorée'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {formeSubView === 'bienetre' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveWellness}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs"
                >
                  <h2 className="text-base font-bold">Journal bien-être & récupération du jour</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span>Fatigue ressentie : {fatigueScore}/10</span>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={fatigueScore}
                        onChange={(e) => setFatigueScore(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Sommeil : {sleepHours} h</span>
                      <input
                        type="range"
                        min={3}
                        max={12}
                        step={0.5}
                        value={sleepHours}
                        onChange={(e) => setSleepHours(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Qualité sommeil : {sleepQuality}/5</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={sleepQuality}
                        onChange={(e) => setSleepQuality(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Courbatures : {soreness}/5</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={soreness}
                        onChange={(e) => setSoreness(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Hydratation : {hydrationLiters} L</span>
                      <input
                        type="range"
                        min={0.5}
                        max={5}
                        step={0.25}
                        value={hydrationLiters}
                        onChange={(e) => setHydrationLiters(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Stress : {stressLevel}/5</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={stressLevel}
                        onChange={(e) => setStressLevel(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span>FC de repos (bpm, facultatif)<HelpTip label={GLOSSARY.restingHr[0]}>{GLOSSARY.restingHr[1]}</HelpTip></span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={25}
                        max={120}
                        value={restingHrInput}
                        onChange={(e) => setRestingHrInput(e.target.value)}
                        placeholder="Ex : 48"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>HRV (ms, facultatif)<HelpTip label={GLOSSARY.hrv[0]}>{GLOSSARY.hrv[1]}</HelpTip></span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={5}
                        max={300}
                        value={hrvInput}
                        onChange={(e) => setHrvInput(e.target.value)}
                        placeholder="Ex : 62"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span>Notes / sensations</span>
                    <input
                      type="text"
                      value={wellnessNotes}
                      onChange={(e) => setWellnessNotes(e.target.value)}
                      placeholder="Ex: Jambes légères après sortie en montagne..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>

                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                  >
                    Enregistrer mon état du jour
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ==================== 5. PROFIL (ATHLÈTE / MONTRES / OBJECTIFS & SAUVEGARDE) ==================== */}
        {activeTab === 'profil' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs">
              <span className={backupDue ? 'text-amber-300' : 'text-slate-400'}>{backupText(backupDays)}</span>
              <button type="button" onClick={handleExportBackupJson} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">
                Exporter une sauvegarde
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 w-full sm:w-auto">
              {(
                [
                  { id: 'athlete', label: 'Mon Profil' },
                  { id: 'montres', label: 'Montres & Apps' },
                  { id: 'donnees', label: 'Objectifs & Sauvegarde' },
                  { id: 'reglages', label: 'Paramètres' }
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setProfilSubView(sub.id)}
                  aria-pressed={profilSubView === sub.id}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition ${
                    profilSubView === sub.id ? 'bg-sky-500/[0.14] border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {sub.label}
                  {sub.id === 'donnees' && backupDue && <span aria-hidden="true" className="ml-1 inline-block w-2 h-2 rounded-full bg-amber-400" />}
                </button>
              ))}
            </div>

            {profilSubView === 'athlete' && (
              <>
              <ProfileSummary profile={workspace.profile} />
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Paramètres physiologiques & préférences</h2>
                  <button
                    type="button"
                    onClick={() => {
                      if (canSyncCloud(workspace.profile)) {
                        setCloudStatus('syncing');
                        syncProfileToCloud(workspace.profile).finally(() => setCloudStatus('synced'));
                      }
                      setImportBanner('Profil athlète sauvegardé.');
                      setTimeout(() => setImportBanner(''), 3000);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                  >
                    Sauvegarder
                  </button>
                </div>

                <fieldset className="space-y-3">
                  <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Identité</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-slate-400">Nom affiché</span>
                    <input
                      type="text"
                      value={workspace.profile.fullName}
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev ? { ...prev, profile: { ...prev.profile, fullName: e.target.value } } : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Année de naissance</span>
                    <input inputMode="numeric" value={workspace.profile.birthYear ?? ''} placeholder="1985" onChange={(e) => { const n = Number(e.target.value); setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, birthYear: Number.isInteger(n) && n > 1900 && n < new Date().getFullYear() - 9 ? n : undefined } } : prev)); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
                    {estimatedMaxHr(workspace.profile.birthYear) && <span className="text-xs text-slate-500">FC max indicative (220 − âge) : {estimatedMaxHr(workspace.profile.birthYear)} bpm. Saisis ta valeur mesurée si tu la connais.</span>}
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Genre</span>
                    <select value={workspace.profile.gender ?? ''} onChange={(e) => { const g = e.target.value; setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, gender: g === 'femme' || g === 'homme' || g === 'autre' ? g : undefined } } : prev)); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <option value="">Non renseigné</option>
                      <option value="femme">Femme</option>
                      <option value="homme">Homme</option>
                      <option value="autre">Autre</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Taille (cm)</span>
                    <input inputMode="numeric" value={workspace.profile.heightCm ?? ''} placeholder="178" onChange={(e) => { const n = Number(e.target.value); setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, heightCm: n >= 120 && n <= 230 ? Math.round(n) : undefined } } : prev)); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Poids (kg)</span>
                    <input inputMode="decimal" value={workspace.profile.weightKg ?? ''} placeholder="72" onChange={(e) => { const n = Number(e.target.value.replace(',', '.')); setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, weightKg: n >= 30 && n <= 250 ? n : undefined } } : prev)); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
                  </label>
                  </div>
                </fieldset>
                <fieldset className="space-y-3">
                  <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Sport et accueil</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-slate-400">Sport principal</span>
                    <select
                      value={workspace.profile.primarySport}
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev
                            ? { ...prev, profile: { ...prev.profile, primarySport: e.target.value as SportId } }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      {Object.values(SPORTS_CATALOG).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Accueil : phrase du jour</span>
                    <select value={workspace.homeVersion ?? 'neutre'} onChange={(e) => { const v = e.target.value === 'coach' ? 'coach' : 'neutre'; setWorkspace((prev) => (prev ? { ...prev, homeVersion: v } : prev)); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <option value="neutre">Sobre</option>
                      <option value="coach">Avec le ton de mon coach</option>
                    </select>
                  </label>
                  </div>
                </fieldset>
                <fieldset className="space-y-3">
                  <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Repères physiologiques</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1">
                    <span className="text-slate-400">FC Max (bpm)</span>
                    <input
                      type="number"
                      value={workspace.profile.maxHr || ''}
                      placeholder="188"
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev
                            ? { ...prev, profile: { ...prev.profile, maxHr: Number(e.target.value) || undefined } }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">FC Repos (bpm)</span>
                    <input
                      type="number"
                      value={workspace.profile.restingHr || ''}
                      placeholder="50"
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                profile: { ...prev.profile, restingHr: Number(e.target.value) || undefined }
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">VMA (km/h)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={workspace.profile.vmaKmh || ''}
                      placeholder="16.5"
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                profile: { ...prev.profile, vmaKmh: Number(e.target.value) || undefined }
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">FTP Cyclisme (Watts)</span>
                    <input
                      type="number"
                      value={workspace.profile.ftpWatts || ''}
                      placeholder="260"
                      onChange={(e) =>
                        setWorkspace((prev) =>
                          prev
                            ? {
                                ...prev,
                                profile: { ...prev.profile, ftpWatts: Number(e.target.value) || undefined }
                              }
                            : prev
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                    />
                  </label>
                  </div>
                </fieldset>

                <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPrivacyModal(true)}
                    className="text-slate-400 hover:text-white flex items-center gap-1.5"
                  >
                    <Shield className="w-4 h-4 text-emerald-400" /> Politique de confidentialité & RGPD
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold flex items-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" /> Changer de compte / Déconnexion
                  </button>
                  {!workspace.profile.isDemo && (
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(true)}
                      className="px-4 py-2 rounded-xl text-rose-400 underline flex items-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4" /> Supprimer mon compte et mes données
                    </button>
                  )}
                </div>
              </div>
              <GearPanel
                gear={workspace.gear ?? []}
                activities={workspace.activities}
                onChange={(g) => setWorkspace((prev) => (prev ? { ...prev, gear: g } : prev))}
              />
              </>
            )}

            {profilSubView === 'reglages' && <SettingsPanel profile={workspace.profile} />}
            {profilSubView === 'montres' && (
              <WearableConnectionsPanel
                userId={workspace.profile.id}
                primarySport={workspace.profile.primarySport}
                onActivitiesImported={handleWearableActivitiesImported}
                onConnectStrava={stravaClientId ? handleConnectStrava : undefined}
                onSyncStrava={stravaClientId && canSyncCloud(workspace.profile) ? syncStrava : undefined}
                onConnectHealthConnect={isHealthConnectPlatform() ? handleConnectHealthConnect : undefined}
                healthConnectStatus={hcStatus}
                stravaStatus={stravaStatus}
                onConnectGarmin={garminEnabled ? (garminConnected ? handleDisconnectGarmin : handleConnectGarmin) : undefined}
                onSyncGarmin={garminEnabled && garminConnected && canSyncCloud(workspace.profile) ? syncGarmin : undefined}
                garminConnected={garminConnected}
                garminStatus={garminStatus}
                activities={workspace.activities}
                isDemo={workspace.profile.isDemo}
              />
            )}

            {profilSubView === 'donnees' && (
              <div className="space-y-4">
                {canSyncCloud(workspace.profile) && <LocalAccountImport onImport={handleImportLocalAccount} />}
                <form
                  onSubmit={handleAddGoal}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs"
                >
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-emerald-400" /> Ajouter un objectif (mise à jour auto à chaque sortie)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      placeholder="Ex: Cumuler 150 km ce mois"
                      value={newGoalTitle}
                      onChange={(e) => setNewGoalTitle(e.target.value)}
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                    />
                    <select
                      value={newGoalSport}
                      onChange={(e) => setNewGoalSport(e.target.value as SportId)}
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      {Object.values(SPORTS_CATALOG).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={newGoalTarget}
                        onChange={(e) => setNewGoalTarget(Number(e.target.value))}
                        className="w-24 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                      />
                      <select
                        value={newGoalUnit}
                        onChange={(e) => setNewGoalUnit(e.target.value)}
                        className="flex-1 px-2 py-2 rounded-xl bg-slate-950 border border-slate-800"
                      >
                        <option value="km">km</option>
                        <option value="m D+">m D+</option>
                        <option value="h">heures</option>
                        <option value="séances">séances</option>
                      </select>
                    </div>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-slate-400">Échéance</span>
                    <input type="date" required value={newGoalDeadline} onChange={(e) => setNewGoalDeadline(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800" />
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                  >
                    Créer l’objectif
                  </button>
                </form>

                <TargetRacePanel
                  goals={workspace.goals}
                  userId={workspace.profile.id}
                  onAddGoal={(g) => setWorkspace((prev) => (prev ? { ...prev, goals: [g, ...prev.goals] } : prev))}
                  onUpdateGoal={(g) => setWorkspace((prev) => (prev ? { ...prev, goals: prev.goals.map((x) => (x.id === g.id ? g : x)) } : prev))}
                  onAddSession={(s) => setWorkspace((prev) => (prev ? { ...prev, sessions: [...prev.sessions, s].sort((a, b) => a.date.localeCompare(b.date)) } : prev))}
                />

                {workspace.goals.length > 0 && (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                    <h3 className="text-sm font-semibold">Mes objectifs</h3>
                    <div className="space-y-3">
                      {workspace.goals.map((g) => {
                        const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                        return (
                          <div key={g.id} className="space-y-1 text-xs">
                            <div className="flex justify-between items-center">
                              <span className="font-medium">
                                {g.title} ({getSportById(g.sport).label})
                                {g.deadline && <span className="block font-normal text-slate-400">{g.category === 'competition' ? 'le' : 'avant le'} {fullDate(g.deadline)}</span>}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="tabular-nums text-slate-400">
                                  {g.currentValue} / {g.targetValue} {g.unit} ({pct}%)
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWorkspace((prev) =>
                                      prev ? { ...prev, goals: prev.goals.filter((x) => x.id !== g.id) } : prev
                                    )
                                  }
                                  aria-label={`Supprimer l’objectif ${g.title}`}
                                  className="w-12 h-12 -my-3 shrink-0 flex items-center justify-center text-slate-400 hover:text-rose-400"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                              <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
                  <h3 className="text-sm font-semibold">Sauvegarde & transfert complet (JSON)</h3>
                  <p className="text-slate-400">
                    Exporte l’intégralité de tes séances, plans et objectifs en un clic ou restaure une sauvegarde sur un autre téléphone.
                  </p>
                  <p className="text-slate-500">{backupText(backupStatus(backupState, true).daysSince)}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportBackupJson}
                      className="px-4 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Exporter ma sauvegarde (.json)
                    </button>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => handleImportBackupJson(e.target.files)}
                    />
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" /> Restaurer un fichier .json
                    </button>
                  </div>
                </div>

                <ReminderPanel
                  settings={reminder}
                  status={reminderStatus}
                  native={Capacitor.isNativePlatform()}
                  onChange={(s) => { saveReminder(s); setReminder(s); }}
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
            const { imported } = handleWearableActivitiesImported([activity]);
            setImportBanner(imported ? `Sortie enregistrée : ${activity.distanceKm} km.` : 'Sortie déjà présente (doublon).');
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
          onOpenActivity={(id) => { setShowSearch(false); setSelectedActivityId(id); setFicheOpen(true); setActiveTab('activites'); setActivitesSubView('historique'); }}
          onOpenGuide={(id) => { setShowSearch(false); setNavGuideId(id); setCartesMode('navigation'); setActiveTab('carte'); }}
          onSummitGoal={(peak, gainM) => {
            setShowSearch(false);
            setProgTitle(`Objectif sommet : ${peak.name}`);
            setProgGoalKm('');
            setProgGoalDp(gainM ? String(gainM) : '');
            setProgGpxMsg(gainM ? `Dénivelé repris de tes sorties vers ${peak.name} (médiane depuis ton départ le plus fréquent) : ${gainM} m. À corriger si ton itinéraire diffère.` : `Aucune de tes sorties ne mène à ${peak.name} : indique le dénivelé de l’itinéraire prévu.`);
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
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end" onClick={() => setShowQuickAdd(false)}>
          <div role="dialog" aria-modal="true" aria-label="Ajouter" onClick={(e) => e.stopPropagation()} className="w-full max-w-md mx-auto rounded-t-3xl bg-slate-900 border-t border-slate-700 p-5 space-y-2 safe-bottom">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-base font-bold">Ajouter</h3>
              <button type="button" aria-label="Fermer" onClick={() => setShowQuickAdd(false)} className="w-11 h-11 flex items-center justify-center"><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {[
              { label: 'Enregistrer une sortie GPS', icon: <Play className="w-5 h-5" />, run: () => { setActiveTab('activites'); setFicheOpen(false); setActivitesSubView('gps'); } },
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

      {/* Modale de saisie manuelle d'activité */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveManualActivity}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Ajouter une séance manuelle</h3>
              <button type="button" onClick={() => setShowManualModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-slate-400">Titre</span>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Ex: Footing endurance ou Renforcement"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-400">Sport</span>
                  <select
                    value={manualSport}
                    onChange={(e) => setManualSport(e.target.value as SportId)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  >
                    {Object.values(SPORTS_CATALOG).map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Date</span>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Durée (minutes)</span>
                  <input
                    type="number"
                    min={5}
                    value={manualDurationMin}
                    onChange={(e) => setManualDurationMin(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Distance (km)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={manualDistanceKm}
                    onChange={(e) => setManualDistanceKm(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Dénivelé + (m)</span>
                  <input
                    type="number"
                    min={0}
                    value={manualElevGain}
                    onChange={(e) => setManualElevGain(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">FC Moyenne (bpm)</span>
                  <input
                    type="number"
                    min={60}
                    max={220}
                    value={manualAvgHr}
                    onChange={(e) => setManualAvgHr(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suppression du compte (RGPD : droit à l'effacement) */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-rose-500/40 p-5 space-y-3 text-sm text-slate-300">
            <h3 id="delete-title" className="text-base font-bold text-white">Supprimer mon compte et mes données</h3>
            <p>Seront effacés définitivement, sans retour possible :</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>sur ce téléphone : profil, séances, traces GPS, plans, objectifs, bien-être, enregistrement en cours ;</li>
              {canSyncCloud(workspace.profile) && <li>sur le serveur ALTYO : ton compte en ligne et toutes ses données ; l’accès Strava est révoqué ;</li>}
            </ul>
            <p className="text-slate-400">
              Pense à{' '}
              <button type="button" onClick={() => { setShowDeleteModal(false); setActiveTab('profil'); setProfilSubView('donnees'); }} className="underline underline-offset-2 text-slate-200">
                exporter une sauvegarde JSON
              </button>{' '}avant. Les données que tes montres ont écrites dans
              Santé Connect ne sont pas touchées ; l’autorisation se retire dans Santé Connect › Autorisations des applis › ALTYO.
            </p>
            <label className="block">
              Tape <strong>SUPPRIMER</strong> pour confirmer
              <input
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700"
              />
            </label>
            {deleteStatus && <p role="status" className="text-amber-300">{deleteStatus}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setShowDeleteModal(false); setDeleteConfirm(''); setDeleteStatus(''); }}
                className="px-4 py-2 rounded-xl border border-slate-700"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleteConfirm.trim() !== 'SUPPRIMER'}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold disabled:opacity-40"
              >
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale Confidentialité */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-3 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Politique de confidentialité ALTYO</h3>
              <button type="button" onClick={() => setShowPrivacyModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p>
              Tes données GPS, physiologiques et de planification restent strictement isolées par compte utilisateur.
              En mode hors-ligne, tout est stocké localement sur ton appareil et exportable à tout moment au format JSON.
            </p>
            <p>
              Aucune donnée de santé ou de localisation n’est revendue ni partagée avec des tiers publicitaires.
            </p>
            <iframe src="confidentialite.html" title="Politique de confidentialité" className="w-full h-80 rounded-xl bg-white" />
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;