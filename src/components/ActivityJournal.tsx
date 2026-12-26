import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { activityTitle, filterJournal, groupByMonth, kmText, shortDate, thumbPath } from '../lib/journal';
import { Attente, Cretes, Galerie } from '../features/templates';
import { useBlock } from '../lib/theme';
import { SportIconBadge } from './SportIconBadge';
import { formatNumber } from '../lib/format';

const PAGE = 50;

/** Mini-tracé dessiné depuis la trace GPS (sans fond de carte, donc hors ligne) ; une icône vide sans trace. */
export const TrackThumb: React.FC<{ points: ActivityRecord['points']; w?: number; h?: number; className?: string }> = ({ points, w = 62, h = 40, className }) => {
  const d = useMemo(() => thumbPath(points, w, h), [points, w, h]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className ?? 'w-[62px] h-10 shrink-0 rounded-lg bg-slate-800/70'} role="img" aria-label={d ? 'Mini-tracé de la sortie' : 'Pas de trace GPS'}>
      {d && <path d={d} fill="none" stroke="rgb(var(--trace, var(--sky-500)))" strokeWidth={w > 100 ? 3 : 2.2} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
};

/** Journal compact : recherche, filtre de sport, regroupement par mois avec totaux, une ligne par sortie. */
export const ActivityList: React.FC<{
  activities: ActivityRecord[]; onOpen: (id: string) => void; onReplay: (id: string) => void;
}> = ({ activities, onOpen, onReplay }) => {
  const kind = useBlock('historique');
  const [q, setQ] = useState('');
  const [sport, setSport] = useState<SportId | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const sports = useMemo(() => [...new Set(activities.map((a) => a.sport))], [activities]);
  const groups = useMemo(() => groupByMonth(filterJournal(activities, { q, sport })), [activities, q, sport]);
  const total = groups.reduce((t, g) => t + g.items.length, 0);
  let shown = 0;
  const ctl = 'px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs';

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label="Rechercher une sortie" placeholder="Rechercher..." value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} className={`${ctl} flex-1 min-w-[120px]`} />
        <select aria-label="Sport" value={sport} onChange={(e) => { setSport(e.target.value as SportId | 'all'); setLimit(PAGE); }} className={ctl}>
          <option value="all">Tous les sports</option>
          {sports.map((s) => <option key={s} value={s}>{getSportById(s).label}</option>)}
        </select>
      </div>
      {total === 0 && <p className="text-slate-400 py-3">Aucune sortie ne correspond.</p>}
      {groups.map((g) => {
        if (shown >= limit) return null;
        const rows = g.items.slice(0, limit - shown);
        shown += rows.length;
        return (
          <section key={g.key} aria-label={g.label} className="space-y-1.5">
            <h3 className="text-xs text-slate-400 pt-2 tabular-nums">{g.label} · {g.items.length} sortie{g.items.length > 1 ? 's' : ''} · {formatNumber(g.km)} km{g.gainM > 0 && ` · +${formatNumber(g.gainM)} m`}</h3>
            {kind === 'galerie' ? <Attente h={400}><Galerie rows={rows} onOpen={onOpen} onReplay={onReplay} /></Attente> : kind === 'cretes' ? <Attente h={400}><Cretes rows={rows} onOpen={onOpen} onReplay={onReplay} /></Attente> : rows.map((a) => {
              const facts = [shortDate(a.date), kmText(a.distanceKm), a.elevationGainM ? `+${formatNumber(a.elevationGainM, 0)} m` : null].filter(Boolean).join(' · ');
              return (
              <div
                key={a.id} role="button" tabIndex={0} aria-label={`${activityTitle(a)}, ${facts}`} onClick={() => onOpen(a.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(a.id); } }}
                className="flex items-center gap-3 p-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-slate-600 cursor-pointer min-h-[56px]"
              >
                {a.points.length >= 2 ? (
                  <button type="button" aria-label={`Replay 3D : ${activityTitle(a)}, ${shortDate(a.date)}`} onClick={(e) => { e.stopPropagation(); onReplay(a.id); }} className="relative shrink-0 min-h-[48px] flex items-center">
                    <TrackThumb points={a.points} w={56} h={44} className="w-14 h-11 rounded-xl bg-slate-800" />
                    <span aria-hidden="true" className="absolute right-0.5 bottom-0.5 px-1 rounded-md bg-slate-950/85 text-xs font-semibold leading-4 text-sky-400">3D</span>
                  </button>
                ) : <SportIconBadge sport={a.sport} />}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm leading-snug nom">{activityTitle(a)}</div>
                  <div className="text-slate-400 tabular-nums">{facts}</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              </div>
              );
            })}
          </section>
        );
      })}
      {shown < total && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="w-full py-2.5 min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-300">
          Afficher {Math.min(PAGE, total - shown)} de plus ({total - shown} restantes)
        </button>
      )}
    </div>
  );
};
