import { pluriel } from '../lib/pluriel';
import { useEffect, useMemo, useRef, useState } from 'react';
import { chip } from '../lib/chip';
import { fmtDateFr, phaseLabel } from '../lib/agenda';
import { planAlerts, previewWeeks, removeSession, shiftSession } from '../lib/planPreview';
import type { PlannedSession, SportId } from '../types/altyo';
import { formatDuration } from '../lib/format';

/** Plan généré, pas encore enregistré : on peut décaler ou retirer des séances, puis valider. */
export function PlanPreview({ title, sessions, warnings = [], current = 0, sportLabel, onChange, onConfirm, onCancel }: {
  title: string; sessions: PlannedSession[]; /** ce que le programme ne peut pas faire pour la course */ warnings?: string[]; /** séances encore à venir du plan déjà en place */ current?: number; sportLabel: (s: SportId) => string;
  onChange: (s: PlannedSession[]) => void; onConfirm: (replace: boolean) => void; onCancel: () => void;
}) {
  const [replace, setReplace] = useState<boolean | null>(null);
  const top = useRef<HTMLElement>(null);
  useEffect(() => { top.current?.scrollIntoView?.(); }, []); // le bouton « Générer » est en bas du formulaire : sans ça, les avertissements restent hors de l'écran
  const weeks = useMemo(() => previewWeeks(sessions), [sessions]);
  const alerts = useMemo(() => planAlerts(sessions), [sessions]);
  const totalMin = sessions.reduce((t, s) => t + s.targetDurationMin, 0);
  const btn = 'px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold';
  return (
    <section ref={top} aria-label="Aperçu du programme" className="scroll-mt-20 rounded-2xl bg-slate-900 border border-emerald-500/40 p-4 space-y-3 text-xs">
      <div>
        <h2 className="text-base font-bold">Aperçu : {title}</h2>
        <p className="text-slate-400">
          {pluriel(`${sessions.length} séance(s) sur ${weeks.length} semaine(s)`)}, {formatDuration(totalMin * 60)} au total. Rien n’est enregistré tant que tu n’as pas validé.
        </p>
      </div>
      {warnings.length > 0 && (
        <div role="alert" className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 space-y-1 text-sm text-amber-200">
          <div className="font-semibold">Avant de t’engager sur cette course</div>
          {warnings.map((w) => <p key={w}>{w}</p>)}
        </div>
      )}
      {alerts.length > 0 && (
        <div role="alert" className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-2.5 space-y-1 text-amber-200">
          <div className="font-semibold">{pluriel(`${alerts.length} point(s)`)} à regarder avant de valider</div>
          <ul className="list-disc pl-4 space-y-0.5">{alerts.map((a, i) => <li key={i}>{fmtDateFr(a.week)} : {a.text}</li>)}</ul>
        </div>
      )}
      {weeks.map((w, i) => (
        <div key={w.start} className="space-y-1.5">
          <h3 className="text-xs uppercase tracking-wide text-emerald-400 border-b border-slate-800 pb-1 flex justify-between">
            <span>Semaine {i + 1} · {fmtDateFr(w.start)} · {phaseLabel(w.sessions[0].phase)}</span><span>{formatDuration(w.totalMin * 60)}</span>
          </h3>
          {w.sessions.map((s) => (
            <div key={s.id} className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-100 nom">{s.title}</div>
                <div className="text-slate-400">{fmtDateFr(s.date)}{s.startTime ? ` · ${s.startTime}` : ''} · {sportLabel(s.sport)} · {s.targetDurationMin} min · {s.intensityZone}</div>
              </div>
              <button type="button" aria-label={`Avancer d’un jour : ${s.title}`} onClick={() => onChange(shiftSession(sessions, s.id, -1))} className={`${btn} bg-slate-800 text-slate-200`}>−1 j</button>
              <button type="button" aria-label={`Reculer d’un jour : ${s.title}`} onClick={() => onChange(shiftSession(sessions, s.id, 1))} className={`${btn} bg-slate-800 text-slate-200`}>+1 j</button>
              <button type="button" aria-label={`Retirer : ${s.title}`} onClick={() => onChange(removeSession(sessions, s.id))} className={`${btn} bg-rose-500/15 text-rose-300`}>Retirer</button>
            </div>
          ))}
        </div>
      ))}
      {sessions.length === 0 && <p className="text-amber-300">Plus aucune séance : annule pour modifier les réglages.</p>}
      {current > 0 && (
        <fieldset className="rounded-xl border border-amber-500/40 p-3 space-y-2">
          <legend className="px-1 text-sm font-semibold text-amber-300">Que faire du plan actuel ?</legend>
          <p className="text-sm text-slate-300">{pluriel(`Il reste ${current} séance(s) à venir`)} dans ton agenda.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={replace === true} onClick={() => setReplace(true)} className={chip(replace === true)}>Le remplacer</button>
            <button type="button" aria-pressed={replace === false} onClick={() => setReplace(false)} className={chip(replace === false)}>Garder les deux</button>
          </div>
          {replace && <p className="text-sm text-slate-400">Ces séances seront supprimées. Les séances passées restent.</p>}
        </fieldset>
      )}
      <div className="flex gap-2 justify-end pt-1">
        <button type="button" onClick={onCancel} className={`${btn} bg-slate-800 text-slate-300`}>Modifier les réglages</button>
        <button type="button" disabled={!sessions.length || (current > 0 && replace === null)} onClick={() => onConfirm(!!replace)} className={`${btn} bg-emerald-500 text-slate-950 disabled:opacity-50`}>Valider le plan</button>
      </div>
    </section>
  );
}
