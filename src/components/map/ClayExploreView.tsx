import { pluriel } from '../../lib/pluriel';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { ActivityRecord } from '../../types/altyo';
import type { GuideRoute } from '../../lib/guide';
import type { MapLayerVariant } from '../../types/altyoMap';
import { decimateTrackPoints } from '../../lib/replay3d';
import { useEcoGuard } from '../../lib/ecoMode';
import { lastPosition } from '../../lib/lastPosition';
import { AltyoMapCanvas, CLAY_COLOR, type AltyoMapHandle } from './AltyoMapCanvas';
import { POI_LABEL, type PointOfInterest, type PoiType } from '../../lib/mapLayers';
import { POI_MAX, mergePois, poisFromGpx } from '../../lib/poiImport';
import { shareFromActivity, shareFromGuide } from '../../lib/shareCard';
import { activityTitle, fullDate } from '../../lib/journal';
import { ShareCardButton } from '../share/ShareCardButton';
import { formatNumber } from '../../lib/format';

const VARIANTS: { id: MapLayerVariant; label: string }[] = [
  { id: 'CLAY_3D', label: 'Maquette' }, { id: 'SATELLITE', label: 'Satellite' }, { id: 'IGN_SCAN25', label: 'Plan IGN' }, { id: 'TOPO_DARK', label: 'Sombre' }
];
const chip = (on: boolean) => `px-3 min-h-[44px] rounded-xl border text-xs font-semibold ${on ? 'bg-sky-500/[0.14] text-sky-400 border-sky-500' : 'border-slate-600 text-slate-200 bg-slate-950/80'}`;
const mapChip = (on: boolean) => `px-3 min-h-[44px] rounded-xl border text-xs font-semibold bg-[var(--bg-map-btn)] text-white ${on ? 'border-sky-500 ring-1 ring-sky-500' : 'border-white/20'}`; // posé sur la carte claire : fond opaque

/** Vue d'exploration : le relief en maquette de plâtre (ombrage de 3 directions, courbes de niveau gravées), avec un parcours ou une sortie posés dessus. */
export function ClayExploreView({ activities, guides, pois, racePois, onChangePois, views }: { views?: ReactNode; activities: ActivityRecord[]; guides: GuideRoute[]; pois: PointOfInterest[]; racePois: PointOfInterest[]; onChangePois: (p: PointOfInterest[]) => void }) {
  const gps = useMemo(() => activities.filter((a) => a.points.length >= 2).slice(0, 40), [activities]);
  const [key, setKey] = useState(() => (guides[0] ? `g:${guides[0].id}` : gps[0] ? `a:${gps[0].id}` : ''));
  const [variant, setVariant] = useState<MapLayerVariant>('CLAY_3D');
  const [terrain3d, setTerrain3d] = useState(true);
  const [exaggeration, setExaggeration] = useState(1.5);
  const [contours, setContours] = useState(true);
  const [notice, setNotice] = useState('');
  const [here] = useState<[number, number] | undefined>(() => { const p = lastPosition(); return p ? [p.lon, p.lat] : undefined; }); // sans parcours : là où tu étais, sinon les Alpes
  const map = useRef<AltyoMapHandle>(null);
  useEcoGuard(() => map.current?.getMap() ?? null, terrain3d, (why) => { setTerrain3d(false); setNotice(why); });
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<{ lng: number; lat: number } | null>(null);
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState<PoiType>('refuge');
  const [poiMsg, setPoiMsg] = useState('');
  const shown = useMemo(() => [...racePois, ...pois, ...(pending ? [{ id: 'pending', name: 'Nouveau point', type: pType, lat: pending.lat, lon: pending.lng }] : [])], [racePois, pois, pending, pType]);

  const sel = useMemo(() => {
    const [kind, id] = [key.slice(0, 1), key.slice(2)];
    if (kind === 'g') { const g = guides.find((x) => x.id === id); return g ? { name: g.name, route: g.line as [number, number][], km: g.distanceKm, gain: g.gainM } : null; }
    const a = gps.find((x) => x.id === id);
    return a ? { name: a.title, route: decimateTrackPoints(a.points, 1500).map((p) => [p.lon, p.lat] as [number, number]), km: a.distanceKm, gain: a.elevationGainM } : null;
  }, [key, guides, gps]);

  const source = useMemo(() => {
    if (key.startsWith('g:')) { const g = guides.find((x) => x.id === key.slice(2)); return g ? shareFromGuide(g, g.profile ?? null, activities) : null; }
    const a = gps.find((x) => x.id === key.slice(2));
    return a ? shareFromActivity(a) : null;
  }, [key, guides, gps, activities]);

  const addPoint = () => {
    if (!pending || !pName.trim()) return;
    if (pois.length >= POI_MAX) return setPoiMsg(`Limite de ${POI_MAX} points atteinte : supprimes-en pour en ajouter.`);
    onChangePois([...pois, { id: `poi_${Date.now()}`, name: pName.trim().slice(0, 60), type: pType, lat: pending.lat, lon: pending.lng, source: 'Saisie ALTYO', date: new Date().toISOString().slice(0, 10) }]);
    setPending(null); setPName(''); setAdding(false); setPoiMsg('Point ajouté.');
  };
  const importPoints = async (file: File | undefined) => {
    if (!file) return;
    try {
      const found = poisFromGpx(await file.text(), file.name);
      if (!found.length) return setPoiMsg('Aucun point nommé (waypoint) dans ce fichier. Les traces seules ne contiennent pas de points remarquables.');
      const r = mergePois(pois, found);
      onChangePois(r.list);
      setPoiMsg(pluriel(`${r.added} point(s) importé(s)${r.skipped ? `, ${r.skipped} déjà présent(s) ignoré(s)` : ''}${r.full ? `, ${r.full} refusé(s) : limite de ${POI_MAX} atteinte` : ''}.`));
    } catch (e: any) { setPoiMsg(e?.message ?? 'Import impossible.'); }
  };

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-[#E9E3D5]">
        <AltyoMapCanvas ref={map} mode="EXPLORE_CLAY" variant={variant} route={sel?.route ?? []} center={here} fitKey={key} terrain3d={terrain3d} exaggeration={exaggeration} contours={contours} pois={shown} onMapClick={adding ? (lng, lat) => setPending({ lng, lat }) : undefined}
          routeColor={variant === 'CLAY_3D' || variant === 'IGN_SCAN25' ? CLAY_COLOR : undefined} onTerrainFallback={setNotice} className="relative h-[60vh] min-h-[360px]" ariaLabel="Carte en relief" />
        <div className="absolute top-2 left-2 right-2 flex flex-wrap gap-1.5 z-10" role="group" aria-label="Fond de la carte">
          {VARIANTS.map((v) => <button key={v.id} type="button" aria-pressed={variant === v.id} onClick={() => setVariant(v.id)} className={mapChip(variant === v.id)}>{v.label}</button>)}
          <button type="button" aria-pressed={terrain3d} onClick={() => { setNotice(''); setTerrain3d((v) => !v); }} className={mapChip(terrain3d)}>{terrain3d ? 'Relief 3D' : 'À plat'}</button>
        </div>
        {notice && <p role="status" className="absolute left-2 right-2 bottom-14 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">{notice}</p>}
      </div>

      {views}

      <section aria-label="Parcours affiché" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
        {guides.length + gps.length === 0 ? (
          <p className="text-slate-300">Aucun parcours ni sortie à poser sur la maquette. Importe un fichier ou trace un parcours dans « Navigation ».</p>
        ) : (
          <label className="block text-slate-300">Parcours ou sortie
            <select value={key} onChange={(e) => setKey(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100">
              {guides.length > 0 && <optgroup label="Mes parcours">{guides.map((g) => <option key={g.id} value={`g:${g.id}`}>{g.name}</option>)}</optgroup>}
              {gps.length > 0 && <optgroup label="Mes sorties">{gps.map((a) => <option key={a.id} value={`a:${a.id}`}>{fullDate(a.date)} · {activityTitle(a)}</option>)}</optgroup>}
            </select>
          </label>
        )}
        {sel && <p className="text-slate-200 font-semibold text-sm">{formatNumber(sel.km, 1, 1)} km · {sel.gain != null ? `+${formatNumber(sel.gain, 0)} m` : 'dénivelé indisponible'}</p>}
        <label className="block text-slate-300">Relief exagéré × {formatNumber(exaggeration, 1, 1)}
          <input type="range" min={1} max={2.5} step={0.1} value={exaggeration} onChange={(e) => setExaggeration(Number(e.target.value))} className="w-full accent-sky-500" />
        </label>
        <label className="flex items-center gap-2 min-h-[40px] text-slate-200 font-medium"><input type="checkbox" checked={contours} onChange={(e) => setContours(e.target.checked)} className="w-4 h-4 accent-sky-500" /> Courbes de niveau gravées (France)</label>
        {source && <ShareCardButton source={source} pois={[...racePois, ...pois]} />}
        <p className="text-slate-400">Relief : modèle d’altitude mondial, précision de l’ordre de la dizaine de mètres. Courbes : IGN – Géoplateforme. Pas un bulletin d’avalanche.</p>
      </section>
      <section aria-label="Points remarquables" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
        <h3 className="text-sm font-semibold">Points remarquables ({pois.length}/{POI_MAX})</h3>
        <p className="text-slate-300">Refuges, ravitaillements, points d’eau, cols… Ils s’affichent sur la carte, sur l’image de partage et dans le guidage (alerte à l’approche). Ils restent sur ce téléphone.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={adding} onClick={() => { setAdding((v) => !v); setPending(null); setPoiMsg(''); }} className={chip(adding)}>{adding ? 'Touche la carte…' : 'Ajouter sur la carte'}</button>
          <label className="px-3 min-h-[44px] rounded-xl border border-slate-600 text-slate-200 font-semibold flex items-center cursor-pointer">Importer un GPX
            <input type="file" accept=".gpx,application/gpx+xml,text/xml" className="sr-only" onChange={(e) => { importPoints(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {adding && !pending && <p className="text-slate-300">Touche l’endroit exact sur la carte (zoome d’abord pour plus de précision).</p>}
        {adding && pending && (
          <div className="flex flex-wrap items-center gap-2">
            <select value={pType} onChange={(e) => setPType(e.target.value as PoiType)} aria-label="Type de point" className="min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-2">
              {(Object.keys(POI_LABEL) as PoiType[]).map((t) => <option key={t} value={t}>{POI_LABEL[t]}</option>)}
            </select>
            <input value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Nom (ex. Ravito 2)" aria-label="Nom du point" className="min-h-[44px] flex-1 min-w-[140px] rounded-xl bg-slate-950 border border-slate-700 px-3" />
            <button type="button" disabled={!pName.trim()} onClick={addPoint} className="px-4 min-h-[44px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-bold disabled:opacity-40">Ajouter</button>
          </div>
        )}
        {poiMsg && <p role="status" className="text-amber-300">{poiMsg}</p>}
        {pois.length > 0 && (
          <ul className="space-y-1">
            {pois.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-slate-300">
                <span className="nom">{POI_LABEL[p.type]} · {p.name}</span>
                <button type="button" onClick={() => onChangePois(pois.filter((x) => x.id !== p.id))} className="min-h-[36px] px-2 text-slate-300 hover:text-rose-400">Supprimer</button>
              </li>
            ))}
          </ul>
        )}
        {racePois.length > 0 && <p className="text-slate-400">{pluriel(`${racePois.length} point(s)`)} des GPX de tes courses cibles, à modifier avec la course.</p>}
      </section>
    </div>
  );
}
