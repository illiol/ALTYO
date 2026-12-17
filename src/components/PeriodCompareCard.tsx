import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import { deltaPct, periodCompare } from '../lib/stats';
import { localDay } from '../lib/weeklySummary';

const PERIODS = [7, 30, 90] as const;
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`);
const fr = (n: number) => n.toLocaleString('fr-FR');

/** Bilan des 7, 30 ou 90 derniers jours, comparé à la période précédente de même durée. */
export function PeriodCompareCard({ activities }: { activities: ActivityRecord[] }) {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const today = localDay();
  const { current: c, previous: p } = useMemo(() => periodCompare(activities, days, today), [activities, days, today]);
  const tiles: { label: string; value: string; d: number | null }[] = [
    { label: 'Sorties', value: String(c.count), d: deltaPct(c.count, p.count) },
    { label: 'Distance', value: `${fr(c.km)} km`, d: deltaPct(c.km, p.km) },
    { label: 'Temps', value: hm(c.durationMin), d: deltaPct(c.durationMin, p.durationMin) },
    { label: 'Dénivelé +', value: `${fr(c.elevM)} m`, d: deltaPct(c.elevM, p.elevM) }
  ];
  return (
    <section aria-label="Bilan de période" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Bilan</h3>
        <div className="flex gap-1.5" role="group" aria-label="Durée du bilan">
          {PERIODS.map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}
              className={`px-3 min-h-[44px] rounded-lg text-xs font-semibold ${days === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{n} j</button>
          ))}
        </div>
      </div>
      {c.count === 0 ? (
        <p className="text-xs text-slate-400">Aucune sortie sur les {days} derniers jours.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">{t.label}</div>
              <div className="font-display text-lg font-bold">{t.value}</div>
              <div className="text-[11px] flex items-center gap-1 text-slate-400">
                {t.d === null ? <>—<span className="sr-only">pas de période précédente</span></> : (
                  <>
                    {t.d > 0 ? <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> : t.d < 0 ? <ArrowDownRight className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" /> : <Minus className="w-3.5 h-3.5" aria-hidden="true" />}
                    {t.d > 0 ? '+' : ''}{t.d} % <span>vs {days} j avant</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-500">« — » : aucune sortie sur la période précédente, donc pas de comparaison.</p>
    </section>
  );
}
