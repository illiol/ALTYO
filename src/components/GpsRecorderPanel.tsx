import { useBlock } from '../lib/theme';
import { FinishChoice } from './FinishChoice';
import type { HrRef } from '../domain/loadEngine';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ActivityRecord, SportId } from '../types/altyo';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import {
  addFix,
  finishRecording,
  liveStats,
  pauseRecording,
  RecordingDraft,
  resumeRecording,
  SAVE_EVERY_MS,
  SIGNAL_TEXT,
  signalState,
  startRecording
} from '../lib/gpsRecorder';
import { isNativeGps, openLocationSettings, watchLocation } from '../lib/locationSource';
import { idbDelete, idbGet, idbPut } from '../data/storage';
import { liveTelemetry } from '../lib/altyoMapData';
import { NO_REC, recordingBridge, type RecCommand } from '../lib/recordingBridge';
import { formatClock, formatNumber } from '../lib/format';
import { errorText } from '../lib/errorText';

// Chargée à la demande : MapLibre n'est téléchargé que pour l'enregistrement en direct
const LiveSplitHud = lazy(() => import('./map/LiveSplitHud').then((m) => ({ default: m.LiveSplitHud })));

interface Props {
  userId: string;
  defaultSport: SportId;
  maxHr?: HrRef;
  visible: boolean; // monté en permanence : changer d'onglet n'arrête pas l'enregistrement
  onOpen: () => void;
  onFinish: (activity: ActivityRecord) => void;
  /** « Revenir au départ » : ouvre le guidage sur la trace en cours, l'enregistrement continue. */
  onBackToStart?: () => void;
}


/** Lot 1.5 : enregistrement d'une sortie (démarrer, pause, reprise, arrêt), brouillon sauvegardé toutes les 30 s. */
export function GpsRecorderPanel({ userId, defaultSport, maxHr, visible, onOpen, onFinish, onBackToStart }: Props) {
  const key = `recording_${userId}`;
  const [draft, setDraft] = useState<RecordingDraft | null>(null);
  const kind = useBlock('enregistrer');
  const [sport, setSport] = useState<SportId>(defaultSport);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<{ message: string; settings?: boolean } | null>(null);
  const [restored, setRestored] = useState(false);
  const [hud, setHud] = useState(true); // carte plein écran avec tiroir ; « vue classique » la referme
  const [asking, setAsking] = useState(false); // « Terminer » touché : on attend la réponse, la sortie continue
  const stopWatch = useRef<(() => void) | null>(null);
  const external = useRef(false); // « Naviguer + enregistrer » : les positions viennent du guidage, un seul GPS
  const [extState, setExtState] = useState(false);
  const [busError, setBusError] = useState('');
  const lastSave = useRef(0);
  const draftRef = useRef<RecordingDraft | null>(null);
  draftRef.current = draft;

  const save = (d: RecordingDraft | null) => {
    lastSave.current = Date.now();
    (d ? idbPut(key, d) : idbDelete(key)).catch((e) => console.warn('Brouillon GPS non sauvegardé', e));
  };

  // Brouillon d'une sortie interrompue (appli fermée par le système) : repris en pause, le GPS n'étant plus actif
  useEffect(() => {
    idbGet<RecordingDraft>(key)
      .then((d) => {
        if (d && !draftRef.current) {
          setDraft(d.status === 'recording' ? pauseRecording(d, d.lastFixAt ?? Date.now()) : d);
          setRestored(true);
        }
      })
      .catch(() => undefined);
    return () => stopWatch.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!draft) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [Boolean(draft)]);

  const ensureWatching = async () => {
    if (stopWatch.current || external.current) return true;
    setError(null);
    try {
      stopWatch.current = await watchLocation(
        (fix) => {
          setDraft((prev) => (prev ? addFix(prev, fix) : prev));
          if (Date.now() - lastSave.current >= SAVE_EVERY_MS && draftRef.current) save(draftRef.current);
        },
        (message, settings) => setError({ message, settings })
      );
      return true;
    } catch (e: any) {
      setError({ message: `GPS indisponible : ${errorText(e)}` });
      return false;
    }
  };

  const stopWatching = () => {
    stopWatch.current?.();
    stopWatch.current = null;
  };

  const handleStart = async () => {
    const t = Date.now();
    const label = SPORTS_CATALOG[sport]?.label ?? 'Sortie';
    const d = startRecording(userId, sport, `${label} du ${new Date(t).toLocaleDateString('fr-FR')}`, t);
    setDraft(d);
    setHud(true);
    setRestored(false);
    save(d);
    if (!(await ensureWatching())) {
      setDraft(null);
      save(null);
    }
  };

  const handlePause = () => {
    const d = pauseRecording(draft!, Date.now());
    setDraft(d);
    save(d);
  };

  const handleResume = async () => {
    const d = resumeRecording(draft!, Date.now());
    setDraft(d);
    setRestored(false);
    save(d);
    await ensureWatching();
  };

  const handleStop = () => {
    setAsking(false);
    try {
      const activity = finishRecording(draft!);
      stopWatching();
      external.current = false; setExtState(false);
      onFinish(activity);
      setDraft(null);
      save(null);
    } catch (e: any) {
      setError({ message: errorText(e) });
    }
  };

  const handleDiscard = () => {
    if (!window.confirm('Supprimer cet enregistrement ? Les points GPS seront perdus.')) return;
    stopWatching();
    external.current = false; setExtState(false);
    setDraft(null);
    save(null);
  };

  // Commandes du guidage (démarrer, pause, reprise, terminer, positions). Un ref évite de se réabonner à chaque rendu.
  const cmdRef = useRef<(c: RecCommand) => void>(() => undefined);
  cmdRef.current = (c) => {
    const d = draftRef.current;
    if (c.type === 'start') {
      if (d) return; // déjà en cours : le guidage ne démarre pas un second enregistrement
      const nd = startRecording(userId, c.sport, c.title, Date.now());
      external.current = true; setExtState(true); setBusError('');
      setDraft(nd); setHud(false); setRestored(false); save(nd);
    } else if (c.type === 'fix') {
      if (!external.current || !d) return;
      setDraft((prev) => (prev ? addFix(prev, c.fix) : prev));
      if (Date.now() - lastSave.current >= SAVE_EVERY_MS && draftRef.current) save(draftRef.current);
    } else if (c.type === 'pause') { if (d) handlePause(); }
    else if (c.type === 'resume') { if (d) handleResume(); }
    else if (c.type === 'finish') {
      try { if (d) { const activity = finishRecording(d); stopWatching(); external.current = false; setExtState(false); onFinish(activity); setDraft(null); save(null); } }
      catch (e: any) { setBusError(errorText(e)); }
    } else if (c.type === 'nav-ended') {
      if (!external.current) return;
      external.current = false; setExtState(false);
      if (d?.status === 'recording') void ensureWatching(); // le guidage s'arrête : l'enregistreur reprend son propre GPS
    }
  };
  useEffect(() => recordingBridge.onCommand((c) => cmdRef.current(c)), []);

  const stats = draft ? liveStats(draft, now) : null;
  const signal = draft ? signalState(draft, now) : 'ok';
  useEffect(() => {
    recordingBridge.setTrack(draft?.points ?? []);
    recordingBridge.publish(draft && stats ? { active: true, status: draft.status, external: extState, movingSec: stats.movingSec, distanceKm: stats.distanceKm, error: busError, signal } : NO_REC);
  });
  const tele = draft ? liveTelemetry(draft, now, maxHr) : null;
  const goBack = onBackToStart && stats && stats.distanceKm >= 0.05 ? () => { recordingBridge.askBack(); onBackToStart(); } : undefined;

  if (!visible) {
    return draft ? (
      <button
        type="button"
        onClick={onOpen}
        className="fixed top-3 right-3 z-50 px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold shadow-lg"
      >
        {draft.status === 'recording' ? '● REC' : '❚❚ Pause'} {stats && formatClock(stats.movingSec)}
      </button>
    ) : null;
  }

  return (
    <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4" aria-label="Enregistrement GPS">
      {draft && tele && hud && (
        <Suspense fallback={null}>
          <LiveSplitHud draft={draft} tele={tele} onPause={handlePause} onResume={handleResume} onStop={handleStop} onClose={() => setHud(false)} onBackToStart={goBack} />
        </Suspense>
      )}
      <h3 className="text-sm font-semibold">Enregistrer une sortie</h3>

      {!isNativeGps() && (
        <p className="text-sm text-amber-300">
          Version navigateur : l’enregistrement s’arrête si l’écran se verrouille. Utilise l’appli Android pour enregistrer en poche.
        </p>
      )}
      {restored && (
        <p className="text-sm text-sky-300" role="status">
          Enregistrement interrompu récupéré ({draft?.points.length} points). Reprends-le, termine-le ou supprime-le.
        </p>
      )}
      {error && (
        <p className="text-sm text-rose-300" role="alert">
          {error.message}{' '}
          {error.settings && isNativeGps() && (
            <button type="button" className="underline" onClick={() => openLocationSettings()}>
              Ouvrir les réglages
            </button>
          )}
        </p>
      )}

      {!draft ? (
        <div className="flex flex-wrap gap-2 items-end">
          <label className="space-y-1 text-xs">
            <span className="text-slate-300 font-medium">Sport</span>
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value as SportId)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
            >
              {Object.values(SPORTS_CATALOG).map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={handleStart} className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-sm font-semibold">
            Démarrer
          </button>
        </div>
      ) : (
        <>
          <div className={`grid gap-3 ${kind === 'cadran' ? 'grid-cols-3' : 'grid-cols-2'} ${kind === 'tuiles' ? '' : 'text-center'}`}>
            <div className={kind === 'classique' ? 'rounded-xl bg-slate-950 p-3' : `col-span-full ${kind === 'tuiles' ? 'rounded-xl bg-slate-950 p-4' : 'pt-4'}`}>
              <div className="text-xs text-slate-400">Temps en mouvement</div>
              <div className={`${kind === 'classique' ? 'text-2xl' : 'text-[clamp(52px,19vw,84px)] leading-none font-display'} font-bold font-mono`} data-testid="gps-time">{formatClock(stats!.movingSec)}</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-xs text-slate-400">Distance</div>
              <div className={`${kind === 'cadran' ? 'text-lg' : 'text-2xl'} font-bold font-mono whitespace-nowrap`} data-testid="gps-distance">{formatNumber(stats!.distanceKm, 2, 2)} km</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-xs text-slate-400">Allure moyenne</div>
              <div className="text-lg font-semibold font-mono">
                {stats!.paceMinPerKm ? `${Math.floor(stats!.paceMinPerKm)}:${String(Math.round((stats!.paceMinPerKm % 1) * 60)).padStart(2, '0')} /km` : '—'}
              </div>
            </div>
            <div className={`rounded-xl bg-slate-950 p-3 ${kind === 'tuiles' ? 'col-span-2' : ''}`}>
              <div className="text-xs text-slate-400">Points GPS</div>
              <div className="text-lg font-semibold font-mono" data-testid="gps-points">{stats!.points}</div>
            </div>
          </div>

          <p className={`text-sm ${signal === 'perdu' ? 'text-rose-300' : signal === 'faible' ? 'text-amber-300' : 'text-slate-400'}`} role="status">
            {draft.status === 'paused'
              ? 'En pause : les positions ne sont pas enregistrées.'
              : signal !== 'ok'
              ? SIGNAL_TEXT[signal]
              : 'Enregistrement en cours. Brouillon sauvegardé toutes les 30 s.'}
          </p>

          {asking ? <FinishChoice onFinish={handleStop} onContinue={() => setAsking(false)} /> : <div className="flex flex-wrap gap-2">
            {!hud && <button type="button" onClick={() => setHud(true)} className="px-4 py-2.5 rounded-xl border border-sky-500 text-sky-300 text-sm font-semibold">Carte et tiroir</button>}
            {goBack && <button type="button" onClick={goBack} className="px-4 py-2.5 rounded-xl border border-sky-500 text-sky-300 text-sm font-semibold">Revenir au départ</button>}
            {draft.status === 'recording' ? (
              <button type="button" onClick={handlePause} className="px-4 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-semibold">
                Pause
              </button>
            ) : (
              <button type="button" onClick={handleResume} className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-sm font-semibold">
                Reprendre
              </button>
            )}
            <button type="button" onClick={() => setAsking(true)} className="px-4 py-2.5 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold">
              Terminer
            </button>
            <button type="button" onClick={handleDiscard} className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs text-slate-300">
              Supprimer
            </button>
          </div>}
        </>
      )}
    </section>
  );
}
