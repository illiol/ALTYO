import { hasAltitude } from '../lib/elevation';
import { useMemo } from 'react';
import { Mountain, Sun } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import type { ReplaySample } from '../lib/replay3d';
import { detectClimbs, detectPauses, sunTimes, type Climb } from '../lib/trackInsights';
import { formatDuration, formatNumber, formatPace, formatTime } from '../lib/format';

const SKI = ['ski_touring', 'ski_nordic'];
const BIKE = ['road_cycling', 'mtb', 'gravel'];

interface Props { samples: ReplaySample[]; activity: ActivityRecord; onSeek: (idx: number) => void }

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4 className="text-xs uppercase tracking-wider text-slate-400">{title}{count !== undefined ? ` (${count})` : ''}</h4>
      {children}
    </section>
  );
}

function ClimbRow({ c, i, samples, onSeek, bike }: { c: Climb; i: number; samples: ReplaySample[]; onSeek: (i: number) => void; bike: boolean }) {
  const up = c.kind === 'montee';
  return (
    <li>
      <button type="button" onClick={() => onSeek(c.startIdx)} className="w-full min-h-[44px] text-left rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2 flex items-center gap-3">
        <span aria-hidden="true" className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${up ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'}`}>{i + 1}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-slate-100">
            {up ? '+' : '−'}{formatNumber(c.deltaM, 0)} m sur {formatNumber(c.distKm)} km · {formatNumber(c.avgSlopePct)} % moy.
            {bike && c.category && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-xs">{c.category === 'HC' ? 'Hors catégorie' : `Cat. ${c.category}`}</span>}
          </span>
          <span className="block text-slate-400">
            km {formatNumber(samples[c.startIdx].distKm)} → {formatNumber(samples[c.endIdx].distKm)} · max {formatNumber(c.maxSlopePct)} %{c.vamMh !== undefined ? ` · ${c.vamMh} m/h` : ''}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Lecture de la sortie : montées et descentes, km par km, arrêts, lever et coucher du soleil. Tout est calculé sur la trace ; une donnée absente est dite absente. */
export function TrackInsightsPanel({ samples, activity, onSeek }: Props) {
  const bike = BIKE.includes(activity.sport);
  const alt = hasAltitude(activity);
  const ski = SKI.includes(activity.sport);
  const climbs = useMemo(() => detectClimbs(samples, 'montee', bike ? 30 : 40), [samples, bike]);
  const descents = useMemo(() => (bike ? [] : detectClimbs(samples, 'descente', 40)), [samples, bike]);
  const pauses = useMemo(() => detectPauses(samples), [samples]);
  const first = samples[0];
  const sun = useMemo(() => (first ? sunTimes(activity.date, first.lat, first.lon) : null), [first, activity.date]);
  const splits = (activity.splits ?? []).filter((s) => s.paceMinPerKm > 0);
  const mean = splits.length ? splits.reduce((t, s) => t + s.paceMinPerKm, 0) / splits.length : 0;
  const slowest = splits.length ? Math.max(...splits.map((s) => s.paceMinPerKm)) : 0;
  const seekKm = (km: number) => { const i = samples.findIndex((s) => s.distKm >= km - 1); onSeek(i < 0 ? 0 : i); };
  const pausedSec = pauses.reduce((t, p) => t + p.durationSec, 0);

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4 text-xs" aria-label="Lecture de la sortie">
      <h3 className="text-sm font-semibold flex items-center gap-1.5"><Mountain className="w-4 h-4 text-amber-400" aria-hidden="true" /> Lecture de la sortie</h3>

      <Section title={ski ? 'Montées' : 'Montées'} count={climbs.length}>
        {climbs.length ? <ul className="space-y-1.5">{climbs.map((c, i) => <ClimbRow key={c.startIdx} c={c} i={i} samples={samples} onSeek={onSeek} bike={bike} />)}</ul>
          : <p className="text-slate-400">{alt ? `Aucune montée marquée (au moins ${bike ? 30 : 40} m de dénivelé continu).` : 'Indisponible : pas d’altitude dans cette trace.'}</p>}
      </Section>

      {!bike && (
        <Section title="Descentes" count={descents.length}>
          {descents.length ? <ul className="space-y-1.5">{descents.map((c, i) => <ClimbRow key={c.startIdx} c={c} i={i} samples={samples} onSeek={onSeek} bike={false} />)}</ul>
            : <p className="text-slate-400">{alt ? 'Aucune descente marquée.' : 'Indisponible : pas d’altitude dans cette trace.'}</p>}
        </Section>
      )}

      {splits.length >= 2 && (
        <Section title="Kilomètre par kilomètre">
          <ul className="space-y-1" aria-label="Allure par kilomètre">
            {splits.map((s) => {
              const w = Math.max(18, Math.round((mean / s.paceMinPerKm) * 62)); // plus long = plus rapide
              const rel = s.paceMinPerKm / mean;
              const color = rel <= 0.93 ? 'bg-sky-500' : rel >= 1.07 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <li key={s.km}>
                  <button type="button" onClick={() => seekKm(s.km)} className="w-full min-h-[32px] flex items-center gap-2 text-left" aria-label={`Kilomètre ${s.km} : ${formatPace(s.paceMinPerKm)} par km${alt ? `, dénivelé ${s.elevDiffM > 0 ? '+' : ''}${s.elevDiffM} m` : ''}`}>
                    <span className="w-7 text-slate-400 shrink-0">{s.km}</span>
                    <span className="flex-1 h-4 rounded bg-slate-950 overflow-hidden"><span className={`block h-full rounded ${color}`} style={{ width: `${Math.min(100, w)}%` }} /></span>
                    <span className="w-24 shrink-0 text-right text-slate-200 font-mono">{formatPace(s.paceMinPerKm)} /km</span>
                    <span className="w-14 shrink-0 text-right text-slate-400">{alt ? `${s.elevDiffM > 0 ? '+' : ''}${s.elevDiffM} m` : '—'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-slate-500">Barre plus longue = plus rapide que ta moyenne de la sortie ({formatPace(mean)} /km) ; la plus lente est à {formatPace(slowest)} /km. Touche un km pour le voir sur la carte.</p>
        </Section>
      )}

      <Section title="Arrêts">
        {pauses.length ? <p className="text-slate-300">{pauses.length} arrêt{pauses.length > 1 ? 's' : ''} d’au moins 2 min, {formatDuration(pausedSec)} au total.</p>
          : <p className="text-slate-400">{samples.some((s) => s.vamMh !== undefined) ? 'Aucun arrêt de plus de 2 min.' : 'Indisponible : la trace n’a pas d’horodatage.'}</p>}
      </Section>

      {sun && (
        <Section title="Soleil ce jour-là">
          <p className="flex items-center gap-1.5 text-slate-300"><Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" /> Lever {formatTime(sun.sunrise)} · coucher {formatTime(sun.sunset)} <span className="text-slate-500">(heure de ton téléphone)</span></p>
        </Section>
      )}
    </div>
  );
}
