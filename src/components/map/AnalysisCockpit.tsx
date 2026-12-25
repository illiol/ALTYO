import { hasAltitude } from '../../lib/elevation';
import { ZONE_COLOR as ZONES } from '../../domain/planCalendar';
import type { HrRef } from '../../domain/loadEngine';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { ActivityRecord } from '../../types/altyo';
import { type MapLayerVariant } from '../../types/altyoMap';
import { buildActivitySummary, indexAtKm, profileOf } from '../../lib/altyoMapData';
import { ElevationProfile } from '../ElevationProfile';
import { AltyoMapCanvas, type AltyoMapHandle } from './AltyoMapCanvas';
import { shareFromActivity } from '../../lib/shareCard';
import { ShareCardButton } from '../share/ShareCardButton';
import { activityTitle, fullDate } from '../../lib/journal';
import type { PointOfInterest } from '../../lib/mapLayers';
import { formatDuration, formatNumber, formatPace } from '../../lib/format';

const ZONE_COLOR = Object.values(ZONES);
const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-3';

/** Analyse d'une sortie : carte (satellite ou relief), graphique d'altitude qu'on parcourt du doigt, et cartes de synthèse. */
export function AnalysisCockpit({ activities, maxHr, pois = [], views }: { activities: ActivityRecord[]; maxHr?: HrRef; pois?: PointOfInterest[]; views?: ReactNode }) {
  const gps = useMemo(() => activities.filter((a) => a.points.length >= 2), [activities]);
  const [id, setId] = useState(gps[0]?.id ?? '');
  const [variant, setVariant] = useState<MapLayerVariant>('SATELLITE');
  const [notice, setNotice] = useState('');
  const map = useRef<AltyoMapHandle>(null);
  const readout = useRef<HTMLDivElement>(null);
  const act = gps.find((a) => a.id === id) ?? gps[0];
  const s = useMemo(() => (act ? buildActivitySummary(act, maxHr) : null), [act, maxHr]);
  const route = useMemo(() => (s ? s.points.map((p) => [p.lng, p.lat] as [number, number]) : []), [s]);
  const profile = useMemo(() => (s ? profileOf(s.points) : []), [s]);
  const share = useMemo(() => (act ? shareFromActivity(act) : null), [act]);

  if (!s) return <div className="space-y-3"><p className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-sm text-slate-300">Aucune sortie avec une trace GPS à analyser. Enregistre ou importe une sortie.</p>{views}</div>;

  // Glissé sur le graphique : le curseur de la carte et la ligne de mesures bougent sans repasser par React
  const scrub = (km: number) => {
    const p = s.points[indexAtKm(s.points, km)];
    map.current?.setCursor(p.lng, p.lat);
    if (readout.current) readout.current.textContent = `${formatNumber(p.distanceKm, 2, 2)} km · ${formatNumber(p.altitudeM, 0)} m · pente ${formatNumber(p.gradePct, 1, 1)} % · allure ${formatPace(p.paceSecPerKm / 60)} · VAP ${formatPace(p.vapSecPerKm / 60)}${p.heartRateBpm ? ` · ${p.heartRateBpm} bpm` : ''}`;
  };
  const zoneTotal = s.zoneDistributionSec ? s.zoneDistributionSec.reduce((a, b) => a + b, 0) : 0;
  const avgPace = s.totalDistanceKm > 0 ? s.totalDurationSec / s.totalDistanceKm : 0;

  return (
    <div className="space-y-3">
      {gps.length > 1 && (
        <label className="block text-xs text-slate-300">Sortie analysée
          <select value={act.id} onChange={(e) => { setId(e.target.value); setNotice(''); }} className="mt-1 w-full min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 px-3 text-slate-100">
            {gps.slice(0, 60).map((a) => <option key={a.id} value={a.id}>{fullDate(a.date)} · {activityTitle(a)} · {formatNumber(a.distanceKm, 1, 1)} km</option>)}
          </select>
        </label>
      )}
      <div className="relative rounded-2xl overflow-hidden border border-slate-800">
        <AltyoMapCanvas ref={map} mode="ANALYSIS_COCKPIT" variant={variant} route={route} fitKey={s.id} terrain3d={variant !== 'IGN_SCAN25'} exaggeration={1.4} onTerrainFallback={setNotice} className="relative h-[40vh] min-h-[260px] bg-slate-950" ariaLabel="Carte de la sortie analysée" />
        <div className="absolute top-2 left-14 flex gap-1.5" role="group" aria-label="Fond de la carte">
          {([['SATELLITE', 'Satellite'], ['CLAY_3D', 'Relief'], ['IGN_SCAN25', 'Plan']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={variant === v} onClick={() => { setNotice(''); setVariant(v); }} className={`px-3 min-h-[44px] rounded-xl border text-xs font-semibold bg-[var(--bg-map-btn)] text-white ${variant === v ? 'border-sky-500 ring-1 ring-sky-500' : 'border-white/20'}`}>{l}</button>
          ))}
        </div>
        {notice && <p role="status" className="absolute left-2 right-2 bottom-14 rounded-lg bg-amber-500/90 text-slate-950 text-xs font-medium px-3 py-2">{notice}</p>}
      </div>

      {views}

      <div className={card}>
        <ElevationProfile profile={profile} height={96} onScrub={scrub} label="Profil d’altitude de la sortie" />
        {hasAltitude(act) && <div ref={readout} className="mt-1 min-h-[18px] text-xs font-mono text-slate-300" aria-live="off">Glisse le doigt sur le graphique pour suivre le tracé.</div>}
      </div>

      <ShareCardButton source={share} pois={pois} />

      <section aria-label="Synthèse de la sortie" className="grid grid-cols-2 gap-3 text-xs">
        <div className={card}>
          <div className="text-slate-300">{s.dateLabel}</div>
          <div className="font-display text-xl font-bold">{formatNumber(s.totalDistanceKm, 1, 1)} km</div>
          <div className="text-slate-300">{s.gainText} · {s.totalDurationSec ? formatDuration(s.totalDurationSec) : 'durée indisponible'}</div>
        </div>
        <div className={card}>
          <div className="text-slate-300">Charge d’entraînement</div>
          <div className="font-display text-xl font-bold">{s.totalDurationSec ? Math.round(s.trainingLoadScore) : '—'}</div>
          <div className="text-slate-300">Récupération : indisponible</div>
        </div>
        <div className={card}>
          <div className="text-slate-300">Efficacité</div>
          <div className="text-slate-200">Allure <b className="font-mono">{formatPace(avgPace / 60)}</b> /km</div>
          <div className="text-slate-200">VAP <b className="font-mono">{formatPace(s.avgVapSecPerKm / 60)}</b> /km</div>
          <div className="text-slate-200">VAM <b className="font-mono">{s.avgVamMh ? `${s.avgVamMh} m/h` : '—'}</b></div>
        </div>
        <div className={card}>
          <div className="text-slate-300 mb-1">Zones d’effort</div>
          {s.zoneDistributionSec && zoneTotal > 0 ? s.zoneDistributionSec.map((sec, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs leading-5">
              <span className="w-5 text-slate-300">Z{i + 1}</span>
              <span className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden"><span className="block h-full" style={{ width: `${(sec / zoneTotal) * 100}%`, background: ZONE_COLOR[i] }} /></span>
              <span className="w-9 text-right text-slate-300">{Math.round((sec / zoneTotal) * 100)} %</span>
            </div>
          )) : <p className="text-slate-400">Fréquence cardiaque ou FC max indisponible.</p>}
        </div>
        <div className={`${card} col-span-2`}>
          <div className="text-slate-300 mb-1">Splits par ascension</div>
          {s.ascents.length === 0 ? <p className="text-slate-400">{hasAltitude(act) ? 'Aucune montée d’au moins 40 m détectée.' : 'Indisponible : pas d’altitude dans cette trace.'}</p> : (
            <ul className="space-y-1">
              {s.ascents.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { const p = s.points[indexAtKm(s.points, a.startKm)]; map.current?.setCursor(p.lng, p.lat); map.current?.easeTo({ center: [p.lng, p.lat], zoom: 14.5, duration: 600 }); }} className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-slate-700 px-3 text-left">
                    <span className="font-semibold text-slate-100">{a.name}</span>
                    <span className="text-slate-300">+{formatNumber(a.elevationGainM, 0)} m · {a.durationSec ? `${formatDuration(a.durationSec)} · ${formatPace(a.avgPaceSecPerKm / 60)}/km` : 'temps indisponible'} · {a.avgVamMh ? `${a.avgVamMh} m/h` : 'VAM —'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <p className="text-sm text-slate-400">VAP : allure ramenée à plat (modèle de Minetti, course à pied) ; hors course, c’est l’allure mesurée. Récupération : aucune source dans ALTYO.</p>
    </div>
  );
}
