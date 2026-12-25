import { useMemo } from 'react';
import type { ActivityRecord, SkiPhaseKind, SportId } from '../types/altyo';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { SKI_LABEL, detectSkiPhases, mergeWithNext, phaseStats, setPhaseKind, skiTotals } from '../lib/skiTouring';
import { formatDuration, formatNumber } from '../lib/format';

const KINDS: SkiPhaseKind[] = ['montee', 'transition', 'descente', 'pause'];
const dash = (v: number | null, unit: string) => (v == null ? '—' : `${v}${unit}`);

/** Changer le sport d'une séance (ex. une sortie de ski reçue de Garmin ou Strava arrive en « autre endurance »). */
export function ActivitySportSelect({ activity, onChange }: { activity: ActivityRecord; onChange: (a: ActivityRecord) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-slate-400">
      Sport de la séance
      <select
        value={activity.sport}
        onChange={(e) => onChange({ ...activity, sport: e.target.value as SportId })}
        className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-slate-100"
      >
        {Object.values(SPORTS_CATALOG).map((sp) => <option key={sp.id} value={sp.id}>{sp.label}</option>)}
      </select>
    </label>
  );
}

export function SkiPhasesPanel({ activity, onChange }: { activity: ActivityRecord; onChange: (a: ActivityRecord) => void }) {
  const phases = useMemo(() => activity.skiPhases ?? detectSkiPhases(activity.points), [activity]);
  const stats = useMemo(() => (phases ? phaseStats(activity.points, phases) : null), [activity, phases]);

  if (!phases || !stats) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs text-slate-400">
        <h3 className="text-sm font-semibold text-slate-100">Phases de la sortie</h3>
        Indisponibles : la trace n’a pas d’horodatage ou compte moins de 20 points.
      </div>
    );
  }
  const totals = skiTotals(stats);
  const save = (next: typeof phases) => onChange({ ...activity, skiPhases: next });

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Phases de la sortie</h3>
        {activity.skiPhases && (
          <button type="button" onClick={() => onChange({ ...activity, skiPhases: undefined })} className="text-sky-300 underline">
            Revenir à la détection automatique
          </button>
        )}
      </div>
      <p className="text-slate-300">
        {KINDS.map((k) => `${SKI_LABEL[k]} ${formatDuration(totals.byKind[k].durationSec)} (${totals.byKind[k].count})`).join(' · ')}
      </p>
      <p className="text-slate-400">
        D+ en montée {formatNumber(totals.ascentGainM, 0)} m · D- en descente {formatNumber(totals.descentLossM, 0)} m · vitesse ascensionnelle {dash(totals.vamMh, ' m/h')}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-slate-500">
            <tr><th>Phase</th><th>Durée</th><th>Dist.</th><th>D+/D-</th><th>VAM</th><th>Pente moy/max</th><th /></tr>
          </thead>
          <tbody>
            {stats.map((p, i) => (
              <tr key={`${p.startIdx}-${i}`} className="border-t border-slate-800">
                <td className="py-1">
                  <select
                    aria-label={`Type de la phase ${i + 1}`}
                    value={p.kind}
                    onChange={(e) => save(setPhaseKind(phases, i, e.target.value as SkiPhaseKind))}
                    className="rounded bg-slate-800 border border-slate-700 px-1 py-0.5"
                  >
                    {KINDS.map((k) => <option key={k} value={k}>{SKI_LABEL[k]}</option>)}
                  </select>
                  {p.manual && <span className="ml-1 text-amber-300">corrigée</span>}
                </td>
                <td>{formatDuration(p.durationSec)}</td>
                <td>{formatNumber(p.distanceKm)} km</td>
                <td>+{p.gainM} / -{formatNumber(p.lossM, 0)} m</td>
                <td>{dash(p.vamMh, ' m/h')}</td>
                <td>{p.avgSlopePct == null ? '—' : `${formatNumber(p.avgSlopePct)} % / ${p.maxSlopePct ?? '—'} %`}</td>
                <td>
                  {i < stats.length - 1 && (
                    <button type="button" onClick={() => save(mergeWithNext(phases, i))} className="text-sky-300" title="Fusionner avec la phase suivante">
                      Fusionner ↓
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-slate-500">
        Détection automatique à partir de la trace (réglages initiaux, à vérifier) : corrige les phases qui ne correspondent pas à ta sortie.
      </p>
    </div>
  );
}
