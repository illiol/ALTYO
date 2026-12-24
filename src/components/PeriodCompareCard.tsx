import { useMemo, useState } from 'react';
import type { ActivityRecord } from '../types/altyo';
import { deltaPct, periodCompare } from '../lib/stats';
import { localDay } from '../domain/weeklySummary';
import { SegmentedTabs } from './SegmentedTabs';

const PERIODS = [7, 30, 90] as const;
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`);
const fr = (n: number) => n.toLocaleString('fr-FR');

/** Bilan des 7, 30 ou 90 derniers jours, comparé à la période précédente de même durée. */
export function PeriodCompareCard({ activities }: { activities: ActivityRecord[] }) {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const today = localDay();
  const { current: c, previous: p } = useMemo(() => periodCompare(activities, days, today), [activities, days, today]);
  const tiles: { label: string; value: string; unit?: string; d: number | null }[] = [
    { label: 'Sorties', value: String(c.count), d: deltaPct(c.count, p.count) },
    { label: 'Distance', value: fr(c.km), unit: 'km', d: deltaPct(c.km, p.km) },
    { label: 'Temps', value: hm(c.durationMin), d: deltaPct(c.durationMin, p.durationMin) },
    { label: 'Dénivelé +', value: fr(c.elevM), unit: 'm', d: deltaPct(c.elevM, p.elevM) }
  ];
  return (
    <section aria-label="Bilan de période" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Bilan</h3>
        <SegmentedTabs label="Durée du bilan" className="w-44" value={days} onChange={setDays} tabs={PERIODS.map((n) => ({ id: n, label: `${n} j` }))} />
      </div>
      {c.count === 0 ? (
        <p className="text-sm text-slate-400">Aucune sortie sur les {days} derniers jours.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-xs text-slate-400">{t.label}</div>
              <div className="text-[26px] leading-8 font-bold whitespace-nowrap tabular-nums">{t.value}{t.unit && <span className="text-sm font-semibold text-slate-400"> {t.unit}</span>}</div>
              {t.d === null ? <span className="text-xs text-slate-400">—<span className="sr-only">pas de période précédente</span></span> : (
                <>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap tabular-nums ${t.d > 0 ? 'bg-altyo-ok/15 text-altyo-ok' : t.d < 0 ? 'bg-amber-500/15 text-amber-400' : 'bg-slate-800 text-slate-300'}`}>{t.d > 0 ? '+' : ''}{t.d.toLocaleString('fr-FR')}%</span>
                  <div className="text-xs text-slate-400 mt-1">vs {days} j préc.</div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="text-sm text-slate-500">« — » : aucune sortie sur la période précédente, donc pas de comparaison.</p>
    </section>
  );
}
