import { FormeCurve } from '../../components/FormeCharts';
import { FormeEnClair } from '../../components/FormeEnClair';
import { HelpTip } from '../../components/HelpTip';
import { MultisportPanel } from '../../components/MultisportPanel';
import { PeriodCompareCard } from '../../components/PeriodCompareCard';
import { LoadDetails } from '../../components/ReadinessCard';
import type { TrainingMetricsSummary } from '../../domain/coachingEngine';
import type { FormHistory, HrRef } from '../../domain/loadEngine';
import type { ActivityRecord } from '../../types/altyo';
import { useState } from 'react';
import { useBlock } from '../../lib/theme';
import { Attente, Reste, Stats } from '../templates';
import { Fold } from '../aujourdhui/Fold';

interface Props {
  activities: ActivityRecord[];
  metrics: TrainingMetricsSummary;
  history: FormHistory | null;
  hrRef?: HrRef;
}

/** Journal › Statistiques : comparaison de périodes, forme en mots simples (chiffres après 28 jours d'historique), multisport, zones cardio. */
export function StatsPanel(props: Props) {
  const kind = useBlock('stats'), [open, setOpen] = useState(false);
  if (kind === 'classique') return <StatsClassiques {...props} />;
  return <Attente h={600}><div className="space-y-6"><Stats kind={kind} activities={props.activities} metrics={props.metrics} hrRef={props.hrRef} /><Reste titre="Toutes les statistiques" open={open} onToggle={setOpen}>{() => <StatsClassiques {...props} />}</Reste></div></Attente>;
}

function StatsClassiques({ activities, metrics, history, hrRef }: Props) {
  return (
    <div className="space-y-4">
      <PeriodCompareCard activities={activities} />
      <FormeEnClair metrics={metrics} />
      {metrics.historyDays >= 28 && (
        <>
          <FormeCurve history={history} />
          <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4"><Fold title="Charge d’entraînement" value="Le calcul"><LoadDetails metrics={metrics} /></Fold></div>
        </>
      )}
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
