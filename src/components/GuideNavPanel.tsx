import { useRef, useState } from 'react';
import { Navigation, OctagonAlert } from 'lucide-react';
import type { GuideRoute } from '../lib/guide';
import { etaOf } from '../lib/guideNav';
import { useGuideNavigation } from '../lib/useGuideNavigation';

const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;

interface Props {
  guide: GuideRoute;
  /** Vitesse habituelle de l'athlète (km/h) pour l'heure d'arrivée ; absente = pas d'estimation. */
  speedKmh?: number;
  /** Position reçue : la carte y place le point bleu (et se recentre si demandé). */
  onPosition: (lat: number, lon: number, center: boolean) => void;
  onStop: () => void;
}

/** Guidage en carte (Replay 3D) : distance restante, écart au tracé, alerte hors tracé. La position n'est ni enregistrée ni envoyée. */
export function GuideNavPanel({ guide, speedKmh, onPosition, onStop }: Props) {
  const [center, setCenter] = useState(true);
  const centerRef = useRef(center);
  centerRef.current = center;
  const { fix, error } = useGuideNavigation(guide, { title: 'ALTYO vous guide', message: 'Arrêtez le guidage dans l’appli pour couper le GPS.' }, (f) => onPosition(f.lat, f.lon, centerRef.current));

  const off = !!fix?.off;
  const eta = fix ? etaOf(fix.remainingM, speedKmh) : undefined;
  const arrived = !!fix && fix.remainingM < 30 && !off;
  return (
    <section aria-label="Guidage" className="rounded-2xl bg-slate-900 border border-pink-400/40 p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5"><Navigation className="w-4 h-4 text-pink-400" aria-hidden="true" /> Guidage : {guide.name}</h3>
        <button type="button" onClick={onStop} className="min-h-[44px] px-4 rounded-xl border border-slate-600 text-slate-200 font-semibold">Arrêter</button>
      </div>
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      {!fix && !error && <p role="status" className="text-slate-300">Recherche de votre position… Sortez à l’air libre si le signal tarde.</p>}
      {fix && (
        <>
          {off && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 p-3 font-semibold text-sm">
              <OctagonAlert className="w-5 h-5 shrink-0" aria-hidden="true" /> Vous êtes à {fix.offRouteM} m du parcours. Revenez vers la ligne rose.
            </p>
          )}
          {arrived && <p role="status" className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 p-3 font-semibold text-sm">Arrivée atteinte.</p>}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-[11px] text-slate-400">Reste</div><div className="font-display text-lg font-bold">{km(fix.remainingM)}</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-[11px] text-slate-400">Écart au tracé</div><div className={`font-display text-lg font-bold ${off ? 'text-rose-300' : ''}`}>{fix.offRouteM} m</div></div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5"><div className="text-[11px] text-slate-400">Arrivée vers</div><div className="font-display text-lg font-bold">{eta ? eta.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}</div></div>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-label="Avancement sur le parcours" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fix.progress * 100)}>
            <div className="h-full bg-pink-400" style={{ width: `${Math.round(fix.progress * 100)}%` }} />
          </div>
          <p className="text-slate-400">
            {Math.round(fix.progress * 100)} % du parcours · précision du GPS {fix.accuracy ? `±${Math.round(fix.accuracy)} m` : 'indisponible'}
            {!eta && ' · heure d’arrivée indisponible (pas assez de sorties de ce sport pour estimer votre allure)'}
          </p>
        </>
      )}
      <label className="flex items-center gap-2 min-h-[44px] text-slate-300">
        <input type="checkbox" checked={center} onChange={(e) => setCenter(e.target.checked)} className="w-4 h-4 accent-[#00D2FF]" /> Garder la carte centrée sur moi
      </label>
      <p className="text-slate-500">Aide à l’orientation, pas un guidage garanti : en montagne, fiez-vous aussi à la carte et au terrain. Votre position reste sur le téléphone.</p>
    </section>
  );
}
