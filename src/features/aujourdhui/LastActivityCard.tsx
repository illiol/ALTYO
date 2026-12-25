import { gainText, hasAltitude, knownGain } from '../../lib/elevation';
import { Play, Upload } from 'lucide-react';
import { LastAnalysisButton, type AnalysisContext } from '../../components/SessionAnalysisPanel';
import { hrZoneSeconds } from '../../domain/coachingEngine';
import type { HrRef } from '../../domain/loadEngine';
import { ZONE_COLOR } from '../../domain/planCalendar';
import { activityTitle, fullDate, kmText } from '../../lib/journal';
import type { ActivityRecord } from '../../types/altyo';
import { formatDuration, formatNumber } from '../../lib/format';

/** Profil de dénivelé simplifié (80 points max) pour la carte « Dernière activité » ; null sans trace. */
function elevationSparkline(points: { ele: number }[]): { line: string; area: string } | null {
  if (points.length < 2) return null;
  const step = Math.max(1, Math.ceil(points.length / 80));
  const eles = points.filter((_, i) => i % step === 0).map((p) => p.ele);
  const min = Math.min(...eles);
  const range = Math.max(1, Math.max(...eles) - min);
  const xy = eles.map((e, i) => `${((i / (eles.length - 1)) * 320).toFixed(1)} ${(50 - ((e - min) / range) * 44).toFixed(1)}`);
  const line = `M${xy.join(' L')}`;
  return { line, area: `${line} L320 54 L0 54 Z` };
}

interface Props {
  activity?: ActivityRecord;
  hrRef?: HrRef;
  ctx: AnalysisContext;
  onHistory: () => void;
  onOpen: (id: string) => void;
  onReplay: (id: string) => void;
  onImport: () => void;
}

/** Aujourd'hui › Dernière activité : profil de dénivelé, chiffres et temps par zone de FC. */
export function LastActivityCard({ activity, hrRef, ctx, onHistory, onOpen, onReplay, onImport }: Props) {
  const elevation = activity && hasAltitude(activity) ? elevationSparkline(activity.points) : null;
  const zoneSec = activity ? hrZoneSeconds(activity, hrRef) : null;
  const total = zoneSec ? Object.values(zoneSec).reduce((a, b) => a + b, 0) : 0;
  const zones = zoneSec && total
    ? (['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const).map((zone) => ({
        zone,
        min: Math.round(zoneSec[zone] / 60),
        pct: (zoneSec[zone] / total) * 100,
        color: ZONE_COLOR[zone]
      }))
    : null;

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Dernière activité</h3>
        <button
          type="button"
          onClick={onHistory}
          className="px-2 -mr-2 min-w-[48px] text-xs text-sky-400 hover:underline"
        >
          Historique complet
        </button>
      </div>
      {activity ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm nom">{activityTitle(activity)}</span>
            <span className="text-xs text-slate-400 whitespace-nowrap">{fullDate(activity.date)}</span>
          </div>
          {elevation && (
            <svg width="100%" height="54" viewBox="0 0 320 54" preserveAspectRatio="none" aria-hidden="true">
              <path d={elevation.area} fill="rgb(var(--sky-500) / 0.14)" />
              <path d={elevation.line} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <div className="grid grid-cols-4 gap-2 text-xs text-slate-400">
            <span><strong className="block font-display text-base text-slate-100">{kmText(activity.distanceKm) ?? '—'}</strong>distance</span>
            <span><strong className="block font-display text-base text-slate-100">{knownGain(activity) !== null ? gainText(activity) : '—'}</strong>D+</span>
            <span><strong className="block font-display text-base text-slate-100">{activity.durationSec ? formatDuration(activity.durationSec) : '—'}</strong>durée</span>
            <span><strong className="block font-display text-base text-slate-100">{activity.durationSec ? activity.trainingLoad : '—'}</strong>Charge</span>
          </div>
          {zones && (
            <div className="space-y-1">
              <div
                className="flex h-2 rounded-full overflow-hidden bg-slate-800"
                role="img"
                aria-label={`Temps par zone de FC : ${zones.map((z) => `${z.zone} ${z.min} min`).join(', ')}`}
              >
                {zones.map((z) => (
                  <span key={z.zone} style={{ width: `${z.pct}%`, background: z.color }} />
                ))}
              </div>
              <p className="text-sm text-slate-400">
                {activity.avgHr ? `FC moy ${activity.avgHr} bpm · ` : ''}
                {zones.filter((z) => z.min > 0).map((z) => `${z.zone} ${z.min} min`).join(' · ')}
              </p>
            </div>
          )}
          <LastAnalysisButton
            activity={activity}
            ctx={ctx}
            onOpen={() => onOpen(activity.id)}
          />
          {activity.points.length >= 2 && (
            <button
              type="button"
              onClick={() => onReplay(activity.id)}
              className="mt-1 w-full min-h-[48px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" /> Lancer le Replay 3D
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-slate-400">Aucune activité pour l’instant : importe ta première sortie, ou enregistre-la avec le bouton rouge.</p>
          <button type="button" onClick={onImport} className="min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold text-sm inline-flex items-center gap-1.5">
            <Upload className="w-4 h-4" aria-hidden="true" /> Importer une sortie (GPX, TCX, FIT)
          </button>
        </div>
      )}
    </div>
  );
}
