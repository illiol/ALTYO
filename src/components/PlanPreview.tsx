import { pluriel } from '../lib/pluriel';
import { useMemo } from 'react';
import { fmtDateFr, phaseLabel } from '../lib/agenda';
import { planAlerts, previewWeeks, removeSession, shiftSession } from '../lib/planPreview';
import type { PlannedSession, SportId } from '../types/altyo';
import { formatDuration } from '../lib/format';

/** Plan généré, pas encore enregistré : on peut décaler ou retirer des séances, puis valider. */
export function PlanPreview({ title, sessions, sportLabel, onChange, onConfirm, onCancel }: {
  title: string; sessions: PlannedSession[]; sportLabel: (s: SportId) => string;
  onChange: (s: PlannedSession[]) => void; onConfirm: () => void; onCancel: () => void;
}) {
  const weeks = useMemo(() => previewWeeks(sessions), [sessions]);
  const alerts = useMemo(() => planAlerts(sessions), [sessions]);
  const totalMin = sessions.reduce((t, s) => t + s.targetDurationMin, 0);
  const btn = 'px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold';
  return (
    <section aria-label="Aperçu du programme" className="rounded-2xl bg-slate-900 border border-emerald-500/40 p-4 space-y-3 text-xs">
      <div>
        <h2 className="text-base font-bold">Aperçu : {title}</h2>
        <p className="text-slate-400">
          {pluriel(`${sessions.length} séance(s) sur ${weeks.length} semaine(s)`)}, {formatDuration(totalMin * 60)} au total. Rien n’est enregistré tant que tu n’as pas validé.
        </p>
      </div>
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
      <div className="flex gap-2 justify-end pt-1">
        <button type="button" onClick={onCancel} className={`${btn} bg-slate-800 text-slate-300`}>Modifier les réglages</button>
        <button type="button" disabled={!sessions.length} onClick={onConfirm} className={`${btn} bg-emerald-500 text-slate-950 disabled:opacity-50`}>Valider le plan</button>
      </div>
    </section>
  );
}
