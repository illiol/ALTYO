import { App as CapApp } from '@capacitor/app';
import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { PhysioReading } from '../domain/loadEngine';
import {
  disconnectGarmin, exchangeStravaCode, fetchNewStravaActivities, garminConnectedKey, garminEnabled, listenGarminCallback, listenStravaCallback,
  openGarminAuthorization, openStravaAuthorization, stravaClientId, stravaConnectedKey, syncGarminInbox, unreadableText
} from '../lib/cloudServices';
import { errorText } from '../lib/errorText';
import { formatNumber } from '../lib/format';
import { connectHealthConnect, fetchHealthConnectActivities, fetchHealthConnectBiometrics, fetchHealthConnectRoute, hcEnabledKey, isHealthConnectPlatform } from '../lib/healthConnect';
import { pluriel } from '../lib/pluriel';
import { canSyncCloud, pushActivitiesToCloud } from '../sync/cloudSync';
import { expiryWarning, garminPersonalExpStore, garminPersonalKeyStore, garminPersonalLastStore, garminSinceDay, knownStarts, syncGarminPersonal } from '../sync/garminPersonal';
import { getSecret } from '../sync/secureStore';
import type { ActivityRecord, AthleteProfile } from '../types/altyo';
import type { UserWorkspace } from './useAccount';

const AUTO_SYNC_EVERY_MS = 5 * 60_000;

interface Props {
  profile: AthleteProfile | undefined;
  wsRef: MutableRefObject<UserWorkspace | null>;
  setWorkspace: Dispatch<SetStateAction<UserWorkspace | null>>;
  /** Ajoute les sorties reçues au journal, sans doublon. */
  onImport: (activities: ActivityRecord[], opts: { auto: true }) => { imported: number; duplicates: number };
  setImportBanner: (text: string) => void;
}

/** Montres et services : Strava, Garmin (compte et clé personnelle), Santé Connect. Synchro à l'ouverture et au retour dans l'appli. */
export function useWatchImports({ profile, wsRef, setWorkspace, onImport, setImportBanner }: Props) {
  const [stravaStatus, setStravaStatus] = useState('');
  const [garminStatus, setGarminStatus] = useState('');
  const [garminConnected, setGarminConnected] = useState(false);
  const [hcStatus, setHcStatus] = useState('');
  const [hcReadings, setHcReadings] = useState<PhysioReading[]>([]); // FC de repos / HRV lues dans Health Connect (relues à chaque synchro, non stockées)
  // Les écouteurs sont installés une seule fois : ils passent par cette ref pour voir l'état à jour
  const importRef = useRef(onImport); importRef.current = onImport;

  const syncStrava = async () => {
    const profile = wsRef.current?.profile;
    if (!profile) return;
    try {
      setStravaStatus('Import des activités Strava…');
      const { activities: acts, stopped, unreadable } = await fetchNewStravaActivities(profile.id, (n) =>
        setStravaStatus(pluriel(`Import Strava : ${n} activité(s)…`))
      );
      // Un seul import groupé : les objectifs et recommandations sont calculés une fois sur l'ensemble
      const { imported, duplicates } = acts.length ? importRef.current(acts, { auto: true }) : { imported: 0, duplicates: 0 };
      const summary = pluriel(`${imported} nouvelle(s) activité(s)` + (duplicates ? `, ${duplicates} déjà présente(s)` : ''));
      if (stopped && /non connecté/i.test(stopped)) localStorage.removeItem(stravaConnectedKey(profile.id));
      setStravaStatus((stopped ? `Import Strava interrompu après ${summary}. ${stopped}` : `Strava synchronisé : ${summary}.`) + unreadableText(unreadable));
      if (unreadable) setImportBanner(`Strava :${unreadableText(unreadable)}`);
    } catch (e: any) {
      setStravaStatus(`Échec import Strava : ${errorText(e)}`);
    }
  };

  const syncGarmin = async () => {
    const profile = wsRef.current?.profile;
    if (!profile) return;
    try {
      setGarminStatus('Réception des séances Garmin…');
      const { imported, duplicates, stopped, unreadable } = await syncGarminInbox(profile.id, (acts) => importRef.current(acts, { auto: true }));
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
    const profile = wsRef.current?.profile;
    if (!profile) return;
    try {
      setHcStatus('Lecture de Health Connect…');
      const acts = await fetchHealthConnectActivities(profile.id, profile.primarySport);
      // Facultatif : un refus ou un échec n'affecte pas les séances ; le nombre de jours lus permet de vérifier sur le téléphone
      fetchHealthConnectBiometrics()
        .then((r) => { setHcReadings(r); if (r.length) setHcStatus((st) => `${st} · FC de repos / HRV : ${pluriel(`${r.length} jour(s) lu(s)`)}`); })
        .catch(() => {});
      const { imported, duplicates } = acts.length ? importRef.current(acts, { auto: true }) : { imported: 0, duplicates: 0 };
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
    const profile = wsRef.current?.profile;
    if (!profile) return;
    try {
      const problem = await connectHealthConnect(profile.id);
      if (problem) return setHcStatus(problem);
      await syncHealthConnect();
    } catch (e: any) {
      setHcStatus(`Échec Health Connect : ${errorText(e)}`);
    }
  };

  const handleFetchHcRoute = async (act: ActivityRecord) => {
    try {
      const full = await fetchHealthConnectRoute(act);
      if (!full) return setImportBanner('Trace GPS non autorisée ou indisponible dans Health Connect.');
      // Remplacement explicite : la distance du résumé peut différer de plus de 5 % de celle de la trace
      setWorkspace((prev) => (prev ? { ...prev, activities: prev.activities.map((a) => (a.id === act.id ? full : a)) } : prev));
      const profile = wsRef.current?.profile;
      if (profile && canSyncCloud(profile)) pushActivitiesToCloud(profile, [full], [act.hash]);
      setImportBanner(`Trace GPS récupérée : ${formatNumber(full.distanceKm)} km.`);
    } catch (e: any) {
      setImportBanner(`Échec de la récupération de la trace : ${errorText(e)}`);
    }
    setTimeout(() => setImportBanner(''), 5000);
  };

  // Clé personnelle Garmin : seulement les nouvelles séances (après un premier import complet), en silence sauf nouveauté ou clé refusée
  const expiryShown = useRef(false); // rappel d'expiration : une fois par ouverture de l'appli
  const syncGarminPersonalAuto = async () => {
    const p = wsRef.current?.profile;
    if (!p) return;
    const key = await getSecret(garminPersonalKeyStore(p.id)); // coffre-fort du téléphone (lot 5)
    const last = localStorage.getItem(garminPersonalLastStore(p.id));
    if (!key) return;
    const warn = expiryWarning(localStorage.getItem(garminPersonalExpStore(p.id)));
    if (warn && !expiryShown.current) { expiryShown.current = true; setImportBanner(warn); setTimeout(() => setImportBanner(''), 8000); }
    if (!last) return;
    try {
      const r = await syncGarminPersonal({ key, userId: p.id, fallbackSport: p.primarySport, sinceDay: garminSinceDay(last), isKnown: knownStarts(wsRef.current?.activities ?? []) });
      const res = r.activities.length ? importRef.current(r.activities, { auto: true }) : { imported: 0 };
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
    const p = wsRef.current?.profile;
    if (!p || p.isDemo || Date.now() - lastAutoSync.current < AUTO_SYNC_EVERY_MS) return;
    lastAutoSync.current = Date.now();
    if (stravaClientId && canSyncCloud(p) && localStorage.getItem(stravaConnectedKey(p.id))) syncStrava();
    if (garminEnabled && canSyncCloud(p) && localStorage.getItem(garminConnectedKey(p.id))) syncGarmin();
    if (isHealthConnectPlatform() && localStorage.getItem(hcEnabledKey(p.id))) syncHealthConnect();
    syncGarminPersonalAuto();
  };
  useEffect(() => {
    if (profile?.id) autoSyncRef.current();
  }, [profile?.id]);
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
          if (wsRef.current) localStorage.setItem(stravaConnectedKey(wsRef.current.profile.id), '1');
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
        const id = wsRef.current?.profile.id;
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
    setGarminConnected(Boolean(profile?.id && localStorage.getItem(garminConnectedKey(profile.id))));
  }, [profile?.id]);

  const handleConnectGarmin = async () => {
    if (!profile || !canSyncCloud(profile)) {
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
      if (wsRef.current) localStorage.removeItem(garminConnectedKey(wsRef.current.profile.id));
      setGarminConnected(false);
      setGarminStatus('Garmin déconnecté.');
    } catch (e: any) {
      setGarminStatus(`Échec de la déconnexion Garmin : ${errorText(e)}`);
    }
  };

  const handleConnectStrava = async () => {
    if (!profile || !canSyncCloud(profile)) {
      setStravaStatus('La connexion Strava demande un compte en ligne (pas le mode Démo ni un compte local).');
      return;
    }
    try {
      await openStravaAuthorization();
    } catch (e: any) {
      setStravaStatus(errorText(e));
    }
  };

  return {
    stravaStatus, garminStatus, garminConnected, hcStatus, hcReadings, syncStrava, syncGarmin, syncHealthConnect,
    handleConnectStrava, handleConnectGarmin, handleDisconnectGarmin, handleConnectHealthConnect, handleFetchHcRoute
  };
}
