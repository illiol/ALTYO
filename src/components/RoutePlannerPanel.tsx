import { useEffect, useMemo, useState } from 'react';
import { Route, Undo2, Trash2, Repeat, Download, Save, X } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import { PLAN_SPORTS, estimateDurationSec, fetchElevations, planStats, resample, stepFor, toGpx, typicalPlanSpeed } from '../lib/routePlanner';
import { downloadBlob } from '../lib/exportMedia';
import { MISS_TEXT } from '../lib/pathSnap';
import type { RoutePlan } from '../hooks/useRoutePlan';
import { formatDuration, formatNumber } from '../lib/format';

interface Props {
  plan: RoutePlan;
  activities: ActivityRecord[];
  defaultSport: string;
  onClose: () => void;
  /** Enregistre le tracé comme parcours de guidage ; renvoie un message d'erreur éventuel. */
  onSave: (gpx: string) => string | undefined;
}

const btn = 'min-h-[44px] px-3 rounded-xl border border-slate-600 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40';

/** Tracer un parcours sur la carte : distance, dénivelé et durée estimée, puis export GPX ou enregistrement pour le guidage. */
export function RoutePlannerPanel({ plan, activities, defaultSport, onClose, onSave }: Props) {
  const { nodes: points, line: drawn, pending } = plan;
  const [sportId, setSportId] = useState(PLAN_SPORTS.some((s) => s.id === defaultSport) ? defaultSport : 'trail');
  const [name, setName] = useState('Mon parcours');
  const [msg, setMsg] = useState('');
  const [eles, setEles] = useState<(number | null)[]>([]);
  const [fetching, setFetching] = useState(false);
  const line = useMemo(() => (drawn.length >= 2 ? resample(drawn, stepFor(drawn)) : drawn), [drawn]);
  const straight = points.filter((n) => n.state === 'droit').length;
  const last = points[points.length - 1];

  useEffect(() => {
    let cancelled = false;
    if (line.length < 2) { setEles([]); return; }
    setFetching(true);
    fetchElevations(line).then((e) => { if (!cancelled) { setEles(e); setFetching(false); } });
    return () => { cancelled = true; };
  }, [line]);

  const loading = pending || fetching || (line.length >= 2 && eles.length !== line.length); // altitudes pas encore à jour pour ce tracé
  const complete = eles.length === line.length && eles.every((e) => e !== null);
  const stats = useMemo(() => planStats(line, complete ? eles : line.map(() => null)), [line, eles, complete]);
  const sport = PLAN_SPORTS.find((s) => s.id === sportId)!;
  const speed = typicalPlanSpeed(activities, sport);
  const dur = estimateDurationSec(stats, sport, speed);
  const safe = name.trim() || 'Parcours';
  const gpx = () => toGpx(safe, line, complete ? eles : line.map(() => null));

  return (
    <section aria-label="Planificateur de parcours" className="rounded-2xl bg-slate-900 border border-emerald-400/40 p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5"><Route className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Planifier un parcours</h3>
        <button type="button" onClick={onClose} aria-label="Fermer le planificateur" className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-600 text-slate-200"><X className="w-4 h-4" /></button>
      </div>

      {points.length === 0 && <p className="text-slate-300">Touche la carte pour poser le point de départ, puis chaque étape. {plan.snap ? 'Le tracé suit les sentiers et les routes de l’IGN entre tes points.' : 'Le tracé relie tes points en ligne droite.'}</p>}
      {points.length === 1 && <p className="text-slate-300">Départ posé. Touche la carte pour ajouter la prochaine étape.</p>}

      <label className="flex items-center gap-2 min-h-[44px] text-slate-100 text-sm">
        <input type="checkbox" checked={plan.snap} onChange={(e) => plan.setSnap(e.target.checked)} className="w-5 h-5 accent-sky-500" /> Suivre les sentiers et les routes
      </label>
      {plan.snap && points.length < 2 && <p className="text-slate-400">France seulement. Les points posés sont envoyés à l’IGN pour calculer le chemin. Pour couper hors sentier, décoche avant de poser le point suivant.</p>}
      {pending && <p role="status" className="text-sky-300">Recherche du chemin…</p>}
      {!pending && last?.why && <p role="status" className="text-amber-300">{MISS_TEXT[last.why]}</p>}
      {!pending && straight > 0 && <p className="text-slate-300">{straight === 1 ? '1 étape rejointe' : `${straight} étapes rejointes`} en ligne droite (pastille orange) : aucun chemin vérifié sur ce tronçon.</p>}
      {!pending && points.some((n) => n.state === 'sentier') && <p className="text-slate-400">Chemins : © IGN, BD TOPO. Un chemin sur la carte peut être fermé, enneigé ou dangereux : vérifie avant de partir.</p>}

      {points.length >= 2 && (
        <div className="grid grid-cols-3 gap-2" aria-live="polite">
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-xs text-slate-300">Distance</div><div className="font-display text-lg font-bold">{formatNumber(stats.distanceKm)} km</div></div>
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-xs text-slate-300">D+ / D−</div><div className="font-display text-lg font-bold">{loading ? '…' : stats.gainM === null ? 'indispo.' : `+${formatNumber(stats.gainM, 0)} m`}</div>{!loading && stats.lossM !== null && <div className="text-slate-300">−{formatNumber(stats.lossM, 0)} m</div>}</div>
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-xs text-slate-300">Durée estimée</div><div className="font-display text-lg font-bold">{loading ? '…' : dur ? formatDuration(dur) : '—'}</div></div>
        </div>
      )}
      {points.length >= 2 && !loading && !complete && <p role="status" className="text-amber-300">Altitudes indisponibles (réseau ?) : le dénivelé n’est pas calculé et le GPX sera sans altitude.</p>}
      {points.length >= 2 && !loading && complete && !dur && <p className="text-slate-300">Durée indisponible : aucune sortie « {sport.label} » dans ton historique pour estimer ton allure.</p>}
      {points.length >= 2 && dur && <p className="text-slate-400">Estimation d’après tes 5 dernières sorties de {sport.label.toLowerCase()}{sport.effort ? ' (distance + 1 km par 100 m de D+)' : ''}. Altitudes du fond de carte : ordre de grandeur, pas un relevé GPS.</p>}

      <label className="block text-slate-300">Sport pour l’estimation
        <select value={sportId} onChange={(e) => setSportId(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100">
          {PLAN_SPORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label className="block text-slate-300">Nom du parcours
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-slate-100" />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn} onClick={plan.undo} disabled={!points.length}><Undo2 className="w-4 h-4" aria-hidden="true" /> Annuler le dernier point</button>
        <button type="button" className={btn} onClick={plan.clear} disabled={!points.length}><Trash2 className="w-4 h-4" aria-hidden="true" /> Tout effacer</button>
        <button type="button" className={btn} onClick={plan.loop} disabled={points.length < 3 || pending}><Repeat className="w-4 h-4" aria-hidden="true" /> Boucler au départ</button>
        <button type="button" className={btn} disabled={points.length < 2 || loading} onClick={() => downloadBlob(new Blob([gpx()], { type: 'application/gpx+xml' }), `altyo-${safe.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'parcours'}.gpx`)}><Download className="w-4 h-4" aria-hidden="true" /> Exporter en GPX</button>
      </div>
      <button type="button" disabled={points.length < 2 || loading} onClick={() => setMsg(onSave(gpx()) ?? '')} className="w-full min-h-[48px] rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40">
        <Save className="w-4 h-4" aria-hidden="true" /> Enregistrer pour me guider dessus
      </button>
      {msg && <p role="alert" className="text-amber-300">{msg}</p>}
    </section>
  );
}
