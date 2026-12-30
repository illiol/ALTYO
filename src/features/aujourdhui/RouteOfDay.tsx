import { Navigation } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { TrackThumb } from '../../components/ActivityJournal';
import { formatDuration, formatNumber } from '../../lib/format';
import { kmText } from '../../lib/journal';
import type { PickedRoute } from '../../lib/routePick';

const RouteMap = lazy(() => import('../../components/map/RouteMap').then((m) => ({ default: m.RouteMap })));
const box = 'relative h-56 bg-slate-950';

/** La carte n'est créée que lorsqu'elle approche de l'écran : elle charge des tuiles et occupe la puce graphique. */
function useSeen() {
  const ref = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Aujourd'hui : un parcours à toi qui colle à la séance, sur la carte, et le départ guidé en un geste. */
export function RouteOfDay({ routes, targetMin, onGuide, onOpen }: { routes: PickedRoute[]; targetMin: number; onGuide: (r: PickedRoute) => void; onOpen: (r: PickedRoute) => void }) {
  const [i, setI] = useState(0), [ref, seen] = useSeen(), r = routes[i % routes.length];
  const thumb = <TrackThumb points={r.line.map(([lon, lat]) => ({ lat, lon, ele: 0 }))} w={320} h={200} className="w-full h-full" />;
  const why = [
    r.min === targetMin ? 'La durée prévue' : `${formatDuration(r.min * 60)} environ pour ${formatDuration(targetMin * 60)} prévues`,
    r.times > 1 ? `déjà fait ${r.times} fois` : r.from === 'sortie' ? 'déjà fait une fois' : null,
    r.awayKm !== null && r.awayKm >= 2 ? `départ à ${formatNumber(r.awayKm, 0)} km d’ici` : null
  ].filter(Boolean).join(', ');
  return (
    <section aria-label="Parcours proposé" className="space-y-3">
      <div ref={ref} className="rounded-xl overflow-hidden border border-slate-800">
        {seen ? <Suspense fallback={<div className={box}>{thumb}</div>}><RouteMap id={r.id} line={r.line} label={`Carte du parcours ${r.name}`} className={box} /></Suspense> : <div className={box}>{thumb}</div>}
      </div>
      <div>
        <h3 className="text-base font-bold leading-tight nom">{r.name}</h3>
        <p className="text-sm text-slate-200 tabular-nums">{kmText(r.km)}{r.gainM !== null ? `, ${formatNumber(r.gainM, 0)}\u00a0m de D+` : ', dénivelé inconnu'}</p>
        <p className="text-sm text-slate-400">{why}.</p>
        {r.hill && <p className="text-sm text-slate-200">Pour tes montées : {r.hill.gainM}{'\u00a0'}m à {formatNumber(r.hill.slopePct, 0)}{'\u00a0'}%, au km {formatNumber(r.hill.startKm, 1)}.</p>}
        {!r.loop && <p className="text-sm text-amber-300">Ce parcours ne revient pas au départ.</p>}
      </div>
      <button type="button" onClick={() => onGuide(r)} className="w-full min-h-[56px] rounded-xl bg-sky-500 text-slate-950 text-base font-bold flex items-center justify-center gap-2.5"><Navigation className="w-4 h-4 fill-current" aria-hidden="true" /> Démarrer avec le guidage</button>
      <div className="flex flex-wrap gap-2">
        {routes.length > 1 && <button type="button" onClick={() => setI((v) => (v + 1) % routes.length)} className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">Autre parcours ({(i % routes.length) + 1}/{routes.length})</button>}
        <button type="button" onClick={() => onOpen(r)} className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">{r.from === 'parcours' ? 'Voir le parcours' : 'Voir la sortie'}</button>
      </div>
    </section>
  );
}
