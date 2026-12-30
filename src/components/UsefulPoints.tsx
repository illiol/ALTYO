import { Droplets } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorText } from '../lib/errorText';
import { formatNumber } from '../lib/format';
import { buildRouteIndex, locateOnRoute } from '../lib/guideNav';
import { fullDate } from '../lib/journal';
import type { PointOfInterest } from '../lib/mapLayers';
import { POI_MAX } from '../lib/poiImport';
import { OSM, USEFUL, loadUseful, refreshUseful } from '../lib/usefulPoints';

const btn = 'flex-1 min-h-[48px] px-3 rounded-xl border border-slate-600 text-sm font-semibold text-slate-200 disabled:opacity-60';

/** Fiche du parcours : eau, refuges et abris d'OpenStreetMap, chargés sur demande, gardés sur la carte et annoncés pendant le guidage. */
export function UsefulPoints({ line, pois, onPois }: { line: [number, number][]; pois: PointOfInterest[]; onPois: (next: PointOfInterest[]) => void }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const idx = useMemo(() => buildRouteIndex(line), [line]);
  const here = useMemo(() => pois.filter((p) => p.source === OSM).flatMap((p) => { const f = locateOnRoute(idx, p.lat, p.lon); return f && f.offRouteM <= USEFUL.RADIUS_M + 50 ? [{ p, km: f.alongM / 1000, off: f.offRouteM }] : []; }).sort((a, b) => a.km - b.km), [pois, idx]);
  const load = async () => {
    setBusy(true); setMsg('');
    try {
      const found = await loadUseful(line), next = refreshUseful(pois, found);
      if (!found.length) setMsg('OpenStreetMap ne connaît ni eau, ni refuge, ni abri à moins de 300 m de ce tracé. Il peut en manquer.');
      else if (next.length > POI_MAX) setMsg(`Ta carte a déjà beaucoup de points (${POI_MAX} au maximum). Retires-en avant d’en ajouter.`);
      else onPois(next);
    } catch (e) { setMsg(navigator.onLine ? errorText(e) : 'Pas de réseau : cherche les points avant de partir.'); }
    finally { setBusy(false); }
  };
  return (
    <section aria-label="Eau, refuges et abris" className="border-t border-slate-800 pt-3 space-y-2 text-sm">
      <h4 className="font-semibold text-slate-200 flex items-center gap-1.5"><Droplets className="w-4 h-4 text-sky-400" aria-hidden="true" /> Eau, refuges et abris</h4>
      {here.length > 0 ? (
        <>
          <ul className="divide-y divide-slate-800">
            {here.map(({ p, km, off }) => (
              <li key={p.id} className="py-2">
                <p className="flex justify-between gap-3 text-slate-100"><span className="font-semibold nom">{p.name}</span><span className="shrink-0 tabular-nums">km {formatNumber(km, 1, 1)}</span></p>
                <p className="text-slate-400">{off >= 30 ? `À ${Math.round(off / 10) * 10} m du tracé. ` : ''}{p.date ? `Fiche du ${fullDate(p.date)}.` : 'Fiche sans date.'}{p.note ? ` ${p.note}.` : ''}</p>
              </li>
            ))}
          </ul>
          <p className="text-amber-300">Une fontaine peut être coupée, une source à sec, un refuge fermé. Pars avec l’eau qu’il te faut et appelle avant de compter sur un refuge.</p>
          <div className="flex gap-2">
            <button type="button" onClick={load} disabled={busy} className={btn}>{busy ? 'Recherche…' : 'Mettre à jour'}</button>
            <button type="button" onClick={() => { const ids = new Set(here.map((x) => x.p.id)); onPois(pois.filter((p) => !ids.has(p.id))); }} className={btn}>Retirer de la carte</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-slate-300">Cherche ce qui se trouve à moins de 300 m du tracé. Pour ça, ALTYO envoie ce tracé simplifié au serveur d’OpenStreetMap, sans ton nom. Les points restent ensuite sur ton téléphone, même sans réseau.</p>
          <button type="button" onClick={load} disabled={busy} className={`${btn} w-full`}>{busy ? 'Recherche…' : 'Chercher sur ce parcours'}</button>
        </>
      )}
      {msg && <p role="status" className="text-slate-300">{msg}</p>}
      <p className="text-slate-400">Données © les contributeurs d’OpenStreetMap (ODbL).</p>
    </section>
  );
}
