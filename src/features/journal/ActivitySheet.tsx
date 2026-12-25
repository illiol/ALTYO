import { gainText, hasAltitude } from '../../lib/elevation';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { GearSelect } from '../../components/GearPanel';
import { MediaExportPanel } from '../../components/MediaExportPanel';
import { SessionAnalysisPanel, type AnalysisContext } from '../../components/SessionAnalysisPanel';
import { ActivitySportSelect, SkiPhasesPanel } from '../../components/SkiPhasesPanel';
import { TrackHero } from '../../components/TrackHero';
import { getSportById } from '../../data/sportsCatalog';
import { hrZoneSeconds } from '../../domain/coachingEngine';
import type { HrRef } from '../../domain/loadEngine';
import type { GearItem } from '../../lib/gear';
import { activityTitle, fullDate } from '../../lib/journal';
import type { ActivityRecord } from '../../types/altyo';
import { formatDuration, formatNumber, formatPace } from '../../lib/format';
import { measuredCalories } from '../../lib/gpxParser';

interface Props {
  activity: ActivityRecord;
  hrRef?: HrRef;
  gear: GearItem[];
  ctx: AnalysisContext;
  onBack: () => void;
  onReplay: () => void;
  onAsk: () => void;
  onFetchRoute: () => void;
  onChange: (activity: ActivityRecord) => void;
  onDelete: () => void;
}

/** Journal : fiche d'une sortie (trace, chiffres, analyse, données de la montre, actions). */
export function ActivitySheet({ activity: a, hrRef, gear, ctx, onBack, onReplay, onAsk, onFetchRoute, onChange, onDelete }: Props) {
  const zones = hrZoneSeconds(a, hrRef);
  const kcal = measuredCalories(a);
  const items = [
    a.avgHr && `FC moy ${a.avgHr} bpm`,
    a.maxHr && `FC max ${a.maxHr} bpm`,
    a.avgCadence && `Cadence ${a.avgCadence}`,
    a.avgPower && `Puissance ${a.avgPower} W`,
    kcal && `${formatNumber(kcal)} kcal`,
    a.trainingEffect && `Effet d’entraînement ${formatNumber(a.trainingEffect, 1, 1)}${a.anaerobicTrainingEffect ? ` / anaérobie ${formatNumber(a.anaerobicTrainingEffect, 1, 1)}` : ''}`
  ].filter(Boolean);
  const sec = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs';
  const sum = 'cursor-pointer text-sm font-semibold min-h-[44px] flex items-center';
  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-xs flex items-center gap-1.5">
        <ArrowLeft className="w-3.5 h-3.5" /> Historique
      </button>
      {a.points.length >= 2 ? (
        <TrackHero points={a.points} onReplay={onReplay} />
      ) : (
        <p className="text-sm text-slate-500">Pas de trace GPS : carte et replay indisponibles pour cette sortie.</p>
      )}
      <div>
        <div className="text-xs text-slate-400">{fullDate(a.date)} · {getSportById(a.sport).label}</div>
        <h2 className="text-base font-bold nom">{activityTitle(a)}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[['Distance', a.distanceKm ? `${formatNumber(a.distanceKm)} km` : 'indisponible'], ['Durée', a.durationSec ? formatDuration(a.durationSec) : 'indisponible'], ['Dénivelé positif', gainText(a).replace('dénivelé ', '')]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-xs text-slate-400">{l}</div>
            <div className={`font-display font-bold ${v === 'indisponible' ? 'text-sm' : 'text-lg'}`}>{v}</div>
          </div>
        ))}
      </div>
      <p className="text-sm text-slate-400">Vitesse moyenne {a.avgSpeedKmh ? `${formatNumber(a.avgSpeedKmh)} km/h` : 'indisponible'} · Charge {a.durationSec ? a.trainingLoad : 'indisponible'}</p>
      <SessionAnalysisPanel activity={a} ctx={ctx} onAsk={onAsk} />
      {a.hcRoutePending && (
        <button type="button" onClick={onFetchRoute} className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500/20 text-sky-300 text-xs font-semibold nom">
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
                    <td className="py-1.5">{formatPace(sp.paceMinPerKm)} /km</td>
                    <td className="py-1.5 text-emerald-400">{hasAltitude(a) ? `${formatPace(sp.effortPaceMinPerKm)} /km` : '—'}</td>
                    <td className="py-1.5">{!hasAltitude(a) ? '—' : sp.elevDiffM > 0 ? `+${sp.elevDiffM} m` : `${sp.elevDiffM} m`}</td>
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
          <ActivitySportSelect activity={a} onChange={onChange} />
          <GearSelect activity={a} gear={gear} onChange={onChange} />
          <MediaExportPanel activity={a} />
          {a.sport === 'ski_touring' && <SkiPhasesPanel activity={a} onChange={onChange} />}
        </div>
      </details>
      <button type="button" onClick={onDelete} className="min-h-[44px] px-4 text-sm text-rose-400 underline underline-offset-2 flex items-center gap-2"><Trash2 className="w-4 h-4" aria-hidden="true" /> Supprimer cette sortie</button>
    </div>
  );
}
