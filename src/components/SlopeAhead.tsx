import { slopeBandColor } from '../lib/mapLayers';
import { formatNumber } from '../lib/format';
import type { SlopeStep } from '../lib/nextClimb';

const pct = (v: number) => { const r = Math.round(v); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)} %`; };
const metres = (km: number) => `${formatNumber(Math.round(km * 1000), 0)} m`;

/** Guidage : pente moyenne des prochains kilomètres, par 500 m. Hauteur et couleur : raideur ; sens du biseau : montée ou descente. */
export function SlopeAhead({ steps, here }: { steps: SlopeStep[]; here: number | null }) {
  return (
    <section aria-label="Pente à venir" className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm text-slate-300"><span>{steps.length < 6 ? 'Pente jusqu’à l’arrivée, par 500 m' : 'Pente des 3 prochains kilomètres, par 500 m'}</span>{here !== null && <span className="shrink-0">Ici <b className="text-base text-slate-50 tabular-nums">{pct(here)}</b></span>}</div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
        {steps.map((s) => {
          const h = 14 + (Math.min(30, Math.abs(s.pct)) / 30) * 26, cut = Math.abs(s.pct) < 1 ? 0 : 9, [l, r] = s.pct > 0 ? [cut, 0] : [0, cut];
          return (
            <li key={s.from} className="text-center">
              <span className="sr-only">De {metres(s.from)} à {metres(s.to)} : </span>
              <span aria-hidden="true" className="flex h-10 items-end"><span className="w-full rounded-b" style={{ height: h, background: slopeBandColor(Math.round(s.pct)), clipPath: `polygon(0 ${l}px, 100% ${r}px, 100% 100%, 0 100%)` }} /></span>
              <span className="text-sm font-semibold text-slate-50 tabular-nums">{pct(s.pct)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
