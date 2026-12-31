import { formatDuration, formatNumber } from '../lib/format';
import { pluriel } from '../lib/pluriel';
import { altitudeBands, type Places, type TimeSpent } from '../lib/timeSpent';

const m = (v: number) => formatNumber(v, 0);
const head = 'flex items-baseline justify-between gap-3';

/** Temps passé par tranche d'altitude. `one` : une seule sortie, dans le panneau de la trace touchée. */
export function Altitudes({ spent, one }: { spent: Pick<TimeSpent, 'sec' | 'altSec' | 'alt'>; one?: boolean }) {
  const bands = altitudeBands(spent.alt), top = Math.max(1, ...bands.map((b) => b.sec));
  if (one && !bands.length) return null;
  return (
    <section aria-label="Temps par altitude" className="space-y-2">
      <div className={head}><h2 className="text-lg font-bold">{one ? 'Temps par altitude' : 'Où est passé ton temps'}</h2><span className="shrink-0 text-sm text-slate-400">{formatDuration(spent.altSec || spent.sec)}</span></div>
      {!one && <p className="text-sm text-slate-400">Plus le trait est large, plus tu y es resté.{bands.length ? ' Par altitude, en mètres :' : ' Aucune altitude dans ces traces.'}</p>}
      {bands.length > 0 && <ul className="space-y-1.5 text-sm tabular-nums">{bands.map((b, i) => (
        <li key={b.from} className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-2">
          <span className="text-slate-300">{m(b.from)} à {m(b.to)}</span>
          <span aria-hidden="true" className="h-3 rounded-full bg-sky-500" style={{ width: `${Math.max(b.sec ? 2 : 0, (b.sec / top) * 100)}%`, opacity: 1 - (0.5 * i) / bands.length }} />
          <span className="text-right font-semibold">{formatDuration(b.sec)}</span>
        </li>
      ))}</ul>}
    </section>
  );
}

const PARTS = ['Matin', 'Après-midi', 'Soir'];
/** Temps passé dans la zone affichée et moments de la journée ; les cercles sont sur la carte. */
export function Lieux({ places, radiusKm }: { places: Places; radiusKm: number }) {
  const shown = PARTS.map((l, i) => ({ l, i, sec: places.parts[i] })).filter((p) => p.sec >= 60);
  return (
    <section aria-label="Temps par lieu" className="space-y-2">
      <h2 className="text-lg font-bold">{formatDuration(places.sec)} dans la zone affichée</h2>
      <p className="text-sm text-slate-400">Un cercle regroupe le temps passé dans un rayon de {radiusKm < 1 ? `${radiusKm * 1000} m` : `${m(radiusKm)} km`}. Déplace la carte pour changer de zone.</p>
      {shown.length > 0 && <>
        <div aria-hidden="true" className="flex gap-1 h-3">{shown.map((p) => <span key={p.l} className="rounded-full bg-sky-500 min-w-[6px]" style={{ flexGrow: p.sec, flexBasis: 0, opacity: 1 - 0.3 * p.i }} />)}</div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-300">{shown.map((p) => <span key={p.l} className="flex items-center gap-1.5"><span aria-hidden="true" className="w-3 h-3 rounded-full bg-sky-500" style={{ opacity: 1 - 0.3 * p.i }} />{p.l} {formatDuration(p.sec)}</span>)}</p>
        <p className="text-sm text-slate-400">Matin : avant 12 h. Soir : à partir de 18 h.</p>
      </>}
    </section>
  );
}

export const SansHeure = ({ n }: { n: number }) => (n ? <p className="text-sm text-slate-400">{pluriel(`${n} sortie(s) sans heure dans la trace : pas comptée(s).`)}</p> : null);
