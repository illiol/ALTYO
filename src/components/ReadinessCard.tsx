import { pluriel } from '../lib/pluriel';
import { formatNumber } from '../lib/format';
import type { LoadSummary, Readiness, ReadinessState } from '../domain/loadEngine';
import { HelpTip } from './HelpTip';

/** Une métrique absente s'affiche « — », jamais 0 ni une valeur par défaut. */
export const fmtMetric = (v: number | null, signed = false) => (v == null ? '—' : signed && v > 0 ? `+${formatNumber(v)}` : formatNumber(v));

const LABEL: Record<ReadinessState | 'indisponible', string> = {
  normal: 'Normal',
  prudence: 'Prudence',
  recuperation: 'Récupération recommandée',
  indisponible: 'Indisponible'
};
const COLOR: Record<ReadinessState | 'indisponible', string> = {
  normal: 'text-emerald-400',
  prudence: 'text-amber-400',
  recuperation: 'text-rose-400',
  indisponible: 'text-slate-400'
};

export function ReadinessCard({ readiness, className = '' }: { readiness: Readiness; className?: string }) {
  return (
    <div className={`rounded-3xl bg-slate-900 p-4 space-y-2 ${className}`}>
      <span className="text-xs text-slate-400">
        État de forme et de récupération
        <HelpTip label="l’état de forme et de récupération">
          Le verdict est le plus prudent des signaux disponibles : charge récente par rapport à l’habituelle (prudence au-delà de 1,3, récupération au-delà de 1,5), monotonie des séances (prudence au-delà de 2) et ressenti saisi depuis moins de 3 jours (fatigue 6 ou 8 sur 10, sommeil sous 6 h ou 4 h, courbatures 4 ou 5 sur 5), FC de repos et HRV comparées à ta propre référence des 4 dernières semaines (FC de repos +5 ou +10 bpm, HRV −12 % ou −25 % ; une seule mesure basse ne donne jamais plus que « prudence »). Il faut au moins deux signaux pour juger ; sinon, la liste « Données manquantes » dit quoi renseigner.
        </HelpTip>
      </span>
      <p className={`font-display text-xl font-bold ${COLOR[readiness.state]}`}>{LABEL[readiness.state]}</p>
      {readiness.signals.length > 0 && (
        <ul className="text-xs text-slate-300 space-y-0.5">
          {readiness.signals.map((s) => (
            <li key={s.id} className="flex justify-between gap-2">
              <span>{s.label}</span>
              <span className={COLOR[s.verdict]}>{s.value}</span>
            </li>
          ))}
        </ul>
      )}
      {readiness.missing.length > 0 && (
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer">Données manquantes ({readiness.missing.length})</summary>
          <ul className="list-disc pl-4 mt-1 space-y-0.5">
            {readiness.missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Détail de la charge : base de calcul, couverture, TRIMP de la semaine, monotonie. */
export function LoadDetails({ metrics }: { metrics: LoadSummary }) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1 text-xs text-slate-300 tabular-nums">
      <h3 className="text-sm font-semibold text-slate-100">
        Charge d’entraînement
        <HelpTip label="la charge d’entraînement">
          TRIMP : minutes passées dans chaque zone de fréquence cardiaque multipliées par le numéro de la zone (1 à 5). Une heure en zone 2 vaut 120. Charge 7 j : la somme des 7 derniers jours. Monotonie : charge moyenne divisée par sa variation ; elle grimpe quand tous les jours se ressemblent, ce qui fatigue plus qu’une semaine variée. Tension : charge de la semaine multipliée par la monotonie.
        </HelpTip>
      </h3>
      {metrics.loadBasis === null && <p className="text-slate-400">Indisponible : aucune séance récente avec une charge calculable.</p>}
      {metrics.loadBasis === 'trimp' && (
        <p className="text-slate-400">
          TRIMP (Edwards, par zones de FC) sur {pluriel(`${metrics.loadUsed} séance(s)`)} sur {metrics.loadTotal} des 42 derniers jours ; les séances sans FC sont exclues.
        </p>
      )}
      {metrics.loadBasis === 'estimee' && (
        <p className="text-amber-300">
          Aucune fréquence cardiaque : charge estimée à partir de la durée et du dénivelé, moins fiable qu’un TRIMP.
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <div><span className="text-slate-400">Charge 7 j</span><div className="font-bold text-base">{fmtMetric(metrics.weekLoad)}</div></div>
        <div><span className="text-slate-400">Monotonie</span><div className="font-bold text-base">{fmtMetric(metrics.monotony)}</div></div>
        <div><span className="text-slate-400">Tension</span><div className="font-bold text-base">{fmtMetric(metrics.strain)}</div></div>
      </div>
    </div>
  );
}
