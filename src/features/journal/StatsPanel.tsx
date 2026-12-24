import { FormeCurve } from '../../components/FormeCharts';
import { HelpTip } from '../../components/HelpTip';
import { MultisportPanel } from '../../components/MultisportPanel';
import { PeriodCompareCard } from '../../components/PeriodCompareCard';
import { LoadDetails, fmtMetric } from '../../components/ReadinessCard';
import type { TrainingMetricsSummary } from '../../domain/coachingEngine';
import { GLOSSARY } from '../../domain/formeVerdict';
import type { FormHistory, HrRef } from '../../domain/loadEngine';
import type { ActivityRecord } from '../../types/altyo';

interface Props {
  activities: ActivityRecord[];
  metrics: TrainingMetricsSummary;
  history: FormHistory | null;
  hrRef?: HrRef;
}

/** Journal › Statistiques : comparaison de périodes, charge, multisport, zones cardio. */
export function StatsPanel({ activities, metrics, history, hrRef }: Props) {
  return (
    <div className="space-y-4">
      <PeriodCompareCard activities={activities} />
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
      <MultisportPanel activities={activities} maxHr={hrRef} />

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
  );
}
