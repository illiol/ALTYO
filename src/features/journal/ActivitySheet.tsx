import { gainText, hasAltitude } from '../../lib/elevation';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { GearSelect } from '../../components/GearPanel';
import { MediaExportPanel } from '../../components/MediaExportPanel';
import { SessionAnalysisPanel, type AnalysisContext } from '../../components/SessionAnalysisPanel';
import { ActivitySportSelect, SkiPhasesPanel } from '../../components/SkiPhasesPanel';
import { OutingMap } from '../../components/OutingMap';
import { getSportById } from '../../data/sportsCatalog';
import { hrZoneSeconds } from '../../domain/coachingEngine';
import type { HrRef } from '../../domain/loadEngine';
import type { Refs } from '../../lib/performance';
import type { GearItem } from '../../lib/gear';
import { activityTitle, fullDate } from '../../lib/journal';
import type { ActivityRecord } from '../../types/altyo';
import { formatDuration, formatNumber, formatPace } from '../../lib/format';
import { measuredCalories } from '../../lib/gpxParser';
import { FLAT_PCT, WATCH_FIELDS, outingStats } from '../../lib/outingStats';
import { useMemo } from 'react';
import { useBlock } from '../../lib/theme';
import { Affiche, Attente, ProfilZones } from '../templates';

interface Props {
  activity: ActivityRecord;
  hrRef?: HrRef;
  gear: GearItem[];
  ctx: AnalysisContext;
  refs?: Refs;
  onBack: () => void;
  onReplay: () => void;
  onAsk: () => void;
  onFetchRoute: () => void;
  onChange: (activity: ActivityRecord) => void;
  onDelete: () => void;
}

/** Journal : fiche d'une sortie (trace, chiffres, analyse, données de la montre, actions). */
export function ActivitySheet({ activity: a, hrRef, gear, ctx, refs, onBack, onReplay, onAsk, onFetchRoute, onChange, onDelete }: Props) {
  const zones = hrZoneSeconds(a, hrRef), kind = useBlock('fiche');
  const kcal = measuredCalories(a);
  const st = useMemo(() => outingStats(a), [a]);
  const pausedSec = Math.round(a.points.reduce((t, p) => t + (p.pausedMs ?? 0), 0) / 1000), vague = a.points.filter((p) => p.acc).length;
  const kmh = (v: number | null | undefined) => (v ? `${formatNumber(v, 1, 1)} km/h` : null);
  const foot = ['running', 'trail', 'hiking'].includes(a.sport);
  // Tout ce que la montre, Strava ou le fichier ont donné ; ce qui manque n'est pas listé
  const details = ([
    ['Allure moyenne', foot && a.avgPaceMinPerKm ? `${formatPace(a.avgPaceMinPerKm)} /km` : null],
    ['Allure à plat', foot && st.flatKmh ? `${formatPace(60 / st.flatKmh)} /km` : null],
    ['Vitesse sur les 100 m les plus rapides', kmh(st.fastestKmh)],
    ['Temps en mouvement', !a.watch?.total_moving_time && st.movingSec ? formatDuration(st.movingSec) : null],
    ['Temps à l’arrêt', st.stoppedSec ? formatDuration(st.stoppedSec) : null],
    ['Pauses, non comptées dans la durée', pausedSec ? formatDuration(pausedSec) : null],
    ['Dénivelé négatif', hasAltitude(a) && a.elevationLossM ? `${formatNumber(a.elevationLossM, 0)} m` : null],
    ['Altitude', hasAltitude(a) && a.maxEleM ? `de ${formatNumber(a.minEleM, 0)} à ${formatNumber(a.maxEleM, 0)} m` : null],
    ['FC maximale', a.maxHr ? `${a.maxHr} bpm` : null],
    ['Cadence moyenne', a.avgCadence ? `${a.avgCadence}` : null],
    ['Puissance moyenne', a.avgPower ? `${a.avgPower} W` : null],
    ['Calories', kcal ? `${formatNumber(kcal)} kcal` : null],
    ['Effet d’entraînement aérobie', a.trainingEffect ? `${formatNumber(a.trainingEffect, 1, 1)} / 5` : null],
    ['Effet d’entraînement anaérobie', a.anaerobicTrainingEffect ? `${formatNumber(a.anaerobicTrainingEffect, 1, 1)} / 5` : null],
    ...WATCH_FIELDS.map(([k, label, unit, factor, dec]) => {
      const v = a.watch?.[k];
      return [label, v === undefined ? null : unit === 'min' ? formatDuration(v) : `${formatNumber(v * factor, dec)}${unit && ` ${unit}`}`];
    })
  ] as [string, string | null][]).filter((x): x is [string, string] => !!x[1]);
  const sec = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs';
  const sum = 'cursor-pointer text-sm font-semibold min-h-[44px] flex items-center';
  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-xs flex items-center gap-1.5">
        <ArrowLeft className="w-3.5 h-3.5" /> Historique
      </button>
      {kind === 'affiche' && <Attente h={260}><><Affiche a={a} /><ProfilZones a={a} hrRef={hrRef} /></></Attente>}
      {a.points.length >= 2 ? (
        <OutingMap key={a.id} activity={a} hrRef={hrRef} session={ctx.sessions.find((s) => s.completedActivityId === a.id)} refs={refs} onReplay={onReplay} />
      ) : (
        <p className="text-sm text-slate-500">Pas de trace GPS : carte et replay indisponibles pour cette sortie.</p>
      )}
      <div>
        <div className="text-xs text-slate-400">{fullDate(a.date)} · {getSportById(a.sport).label}</div>
        {kind !== 'affiche' && <h2 className={`${kind === 'carte' ? 'text-2xl leading-tight' : 'text-base'} font-bold nom`}>{activityTitle(a)}</h2>}
        {vague > 0 && <p className="text-sm text-amber-300">Signal GPS faible sur {Math.max(1, Math.round((vague / a.points.length) * 100))} % des points : tracé et distance approximatifs à ces endroits.</p>}
      </div>
      {kind === 'carte' && <Attente h={200}><ProfilZones a={a} hrRef={hrRef} /></Attente>}
      <div className="grid grid-cols-3 gap-2">
        {[['Distance', a.distanceKm ? `${formatNumber(a.distanceKm)} km` : 'indisponible'], ['Durée', a.durationSec ? formatDuration(a.durationSec) : 'indisponible'], ['Dénivelé positif', gainText(a).replace('dénivelé ', '')],
          ['Vitesse moyenne', kmh(a.avgSpeedKmh) ?? 'indisponible'], ['Vitesse à plat', kmh(st.flatKmh) ?? 'indisponible'], ['FC moyenne', a.avgHr ? `${a.avgHr} bpm` : 'indisponible']].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="text-xs text-slate-400">{l}</div>
            <div className={`font-display font-bold ${v === 'indisponible' ? 'text-sm' : 'text-lg'}`}>{v}</div>
          </div>
        ))}
      </div>
      <p className="text-sm text-slate-400">
        Charge {a.durationSec ? a.trainingLoad : 'indisponible'}. {st.flatKmh ? `Vitesse à plat : sur ${formatNumber(st.flatKm)} km entre −${FLAT_PCT} et +${FLAT_PCT} % de pente, arrêts exclus.` : 'Vitesse à plat : il faut les heures, les altitudes et au moins 500 m de plat.'}
      </p>
      <SessionAnalysisPanel activity={a} ctx={ctx} onAsk={onAsk} />
      {a.hcRoutePending && (
        <button type="button" onClick={onFetchRoute} className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500/20 text-sky-300 text-xs font-semibold nom">
          Récupérer la trace GPS de « {a.title} » (Health Connect)
        </button>
      )}
      <details className={sec}>
        <summary className={sum}>Statistiques de la montre{details.length ? ` (${details.length})` : ''}</summary>
        {details.length || zones ? (
          <div className="space-y-3">
            {details.length > 0 && (
              <dl className="divide-y divide-slate-800">
                {details.map(([l, v]) => <div key={l} className="flex justify-between gap-3 py-1.5 text-sm"><dt className="text-slate-400">{l}</dt><dd className="font-semibold tabular-nums text-right whitespace-nowrap">{v}</dd></div>)}
              </dl>
            )}
            {st.movingSec && <p className="text-sm text-slate-500">Allure à plat, temps à l’arrêt et 100 m les plus rapides : calculés par ALTYO sur la trace.</p>}
            {zones && (
              <div>
                <p className="text-sm text-slate-300">Temps par zone de fréquence cardiaque</p>
                <p className="text-slate-400 font-mono">{(['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((z) => `${z} ${Math.round(zones[z] / 60)} min`).join(' · ')}</p>
              </div>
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
