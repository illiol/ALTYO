import { Bot } from 'lucide-react';
import type { HomeVersion } from '../../domain/homeSummary';
import { trendPct, weeksSoFar } from '../../domain/weeklySummary';
import type { ActivityRecord } from '../../types/altyo';
import { formatDuration, formatNumber } from '../../lib/format';

interface Props {
  word: { target: number; version: HomeVersion; phrase: { text: string }; pct: number; advice: string | null; fromGemini: { text?: string } | null };
  activities: ActivityRecord[];
  today: string;
  pending: number; // propositions du coach à valider
  onCoach: () => void;
}

/** Aujourd'hui › Ta semaine : phrase selon la charge (sobre, ou avec le ton du coach : réglage du Profil) et chiffres depuis lundi, comme le plan et Progrès. */
export function WeekCard({ word, activities, today, pending, onCoach }: Props) {
  const { target, version, phrase, pct, advice, fromGemini } = word;
  const { cur, prev } = weeksSoFar(activities, today);
  const stats: [string, string, number, number][] = [
    ['Séances', String(cur.sessions), cur.sessions, prev.sessions],
    ['Distance', `${formatNumber(cur.km, 1)} km`, cur.km, prev.km],
    ['Dénivelé +', `${formatNumber(cur.gainM, 0)} m`, cur.gainM, prev.gainM]
  ];
  const noBase = stats.every(([, , , pr]) => trendPct(1, pr) == null);
  return (
    <section aria-label="Ta semaine" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <p className="text-xs uppercase tracking-wider text-slate-400">{version === 'coach' ? 'Ton coach te dit' : 'Ta semaine'}</p>
      {fromGemini?.text ? (
        <p className="text-lg font-semibold leading-snug">{fromGemini.text}<span className="block mt-1 text-xs font-normal text-slate-500">Reformulé par le coach Gemini à partir des règles d’ALTYO</span></p>
      ) : (
        <>
          <p className="text-lg font-semibold leading-snug">{phrase.text}</p>
          {advice && <p className="text-sm text-sky-200 leading-snug">{advice}</p>}
        </>
      )}
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-400">
          <span>Depuis lundi</span>
          <span>{formatDuration(cur.hours * 3600)}{target > 0 ? ` sur ${formatDuration(target * 3600)} visées` : ' de sport'}</span>
        </div>
        {target > 0 && (
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Objectif d’heures de la semaine">
            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-xs">
        {stats.map(([label, value, c, pr]) => {
          const t = trendPct(c, pr);
          return (
            <div key={label}>
              <dt className="text-slate-400">{label}</dt>
              <dd className="text-xl font-bold tabular-nums">{value}</dd>
              {!noBase && <dd className={`tabular-nums ${t == null || t === 0 ? 'text-slate-400' : t > 0 ? 'text-altyo-ok' : 'text-amber-300'}`}>
                {t == null ? 'rien à comparer' : `${t > 0 ? '▲' : t < 0 ? '▼' : '='} ${Math.abs(t)} %`}
                <span className="sr-only"> par rapport à la semaine dernière au même jour</span>
              </dd>}
            </div>
          );
        })}
      </dl>
      <button type="button" onClick={onCoach}
        className="min-h-[44px] px-4 rounded-full border border-slate-600 text-sm font-semibold text-slate-200 hover:bg-slate-800 inline-flex items-center gap-2">
        <Bot className="w-4 h-4 text-sky-400" aria-hidden="true" /> Demander au coach Gemini
        {pending > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs">{pending} à valider</span>}
      </button>
      <p className="text-sm text-slate-500">{noBase ? 'Tendances : aucune sortie la semaine dernière à la même date, donc rien à comparer.' : 'Tendances : comparées à la semaine dernière, du lundi au même jour.'}</p>
    </section>
  );
}
