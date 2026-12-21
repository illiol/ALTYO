import type { HrRef } from '../domain/loadEngine';
import { useMemo } from 'react';
import type { ActivityRecord } from '../types/altyo';
import { DISCIPLINE_LABEL, groupMultisport, loadByDiscipline, type Discipline } from '../lib/multisport';

const fmt = (s: number) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
const fmtMin = (s: number) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
const KIND_LABEL = { triathlon: 'Triathlon', duathlon: 'Duathlon', multisport: 'Enchaînement multisport' } as const;

/** Enchaînements de disciplines (transitions mesurées) et charge TRIMP par discipline sur 28 jours. Masqué sans données multisport. */
export function MultisportPanel({ activities, maxHr }: { activities: ActivityRecord[]; maxHr: HrRef | undefined }) {
  const groups = useMemo(() => groupMultisport(activities, maxHr).reverse().slice(0, 5), [activities, maxHr]);
  const byDiscipline = useMemo(() => loadByDiscipline(activities, maxHr), [activities, maxHr]);
  const active = (Object.keys(byDiscipline) as Discipline[]).filter((d) => byDiscipline[d].sessions > 0);
  if (!groups.length && active.length < 2) return null;

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs text-slate-300">
      <h3 className="text-sm font-semibold text-slate-100">Multisport</h3>
      {active.length >= 2 && (
        <div>
          <p className="text-slate-400">Charge TRIMP par discipline, 28 derniers jours</p>
          <ul className="mt-1 space-y-0.5">
            {active.map((d) => (
              <li key={d} className="flex justify-between">
                <span>{DISCIPLINE_LABEL[d]} ({byDiscipline[d].sessions} séance{byDiscipline[d].sessions > 1 ? 's' : ''})</span>
                <span>
                  {byDiscipline[d].trimp}
                  {byDiscipline[d].withoutHr > 0 && <span className="text-slate-500"> + {byDiscipline[d].withoutHr} sans FC</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {groups.map((g) => (
        <div key={g.id} className="border-t border-slate-800 pt-2 space-y-1">
          <div className="flex justify-between">
            <strong className="text-slate-100">{KIND_LABEL[g.kind]} du {new Date(g.date).toLocaleDateString('fr-FR')}</strong>
            <span>{fmt(g.totalSec)} · {g.distanceKm} km</span>
          </div>
          {g.legs.map((l, i) => (
            <div key={l.activityId}>
              <div className="flex justify-between">
                <span>{DISCIPLINE_LABEL[l.discipline]}</span>
                <span>{fmt(l.durationSec)} · {l.distanceKm} km · TRIMP {l.trimp ?? '—'}</span>
              </div>
              {g.transitions[i] && (
                <div className="text-slate-500 pl-3">
                  Transition {i + 1} : {fmtMin(g.transitions[i].seconds)}
                </div>
              )}
            </div>
          ))}
          <div className="text-slate-400">
            TRIMP total {g.trimp ?? '—'}{g.trimp != null && !g.trimpComplete ? ' (partiel : une étape sans FC)' : ''}
          </div>
        </div>
      ))}
    </div>
  );
}
