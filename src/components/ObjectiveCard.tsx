import type { TrainingProgram } from '../types/altyo';
import { fmtDateFr } from '../lib/agenda';
import { formatNumber } from '../lib/format';

/** Jours entre aujourd'hui et l'objectif (AAAA-MM-JJ) ; négatif si la date est passée, null si illisible. */
export function daysUntil(goalDate: string, today: string): number | null {
  const g = Date.parse(`${goalDate}T00:00:00Z`), t = Date.parse(`${today}T00:00:00Z`);
  return Number.isNaN(g) || Number.isNaN(t) ? null : Math.round((g - t) / 86400000);
}

export function ObjectiveCard({ program, today }: { program: TrainingProgram; today: string }) {
  const d = daysUntil(program.goalDate, today);
  const facts = [
    program.goalDistanceKm ? `${formatNumber(program.goalDistanceKm)} km` : null,
    program.goalElevationGainM ? `+${formatNumber(program.goalElevationGainM, 0)} m` : null,
    `${program.daysPerWeek} séance${program.daysPerWeek > 1 ? 's' : ''} par semaine`
  ].filter(Boolean);
  return (
    <section aria-label="Objectif" className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-slate-400">Objectif</p>
          <h2 className="font-display text-lg font-bold">{program.goalDescription || program.title}</h2>
        </div>
        {d !== null && (
          <span className="font-display text-2xl font-bold text-emerald-400 shrink-0" aria-label={d >= 0 ? `Dans ${d} jours` : 'Objectif passé'}>
            {d > 0 ? `J-${d}` : d === 0 ? 'Jour J' : 'Passé'}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-400 mt-1">{fmtDateFr(program.goalDate)} · {facts.join(' · ')}</p>
    </section>
  );
}
