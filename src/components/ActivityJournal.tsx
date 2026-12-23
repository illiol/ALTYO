import React, { useMemo, useState } from 'react';
import { ChevronRight, Play } from 'lucide-react';
import type { ActivityRecord, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { filterJournal, groupByMonth, shortDate, thumbPath } from '../lib/journal';

const PAGE = 50;

/** Mini-tracé dessiné depuis la trace GPS (sans fond de carte, donc hors ligne) ; une icône vide sans trace. */
export const TrackThumb: React.FC<{ points: ActivityRecord['points']; w?: number; h?: number; className?: string }> = ({ points, w = 62, h = 40, className }) => {
  const d = useMemo(() => thumbPath(points, w, h), [points, w, h]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className ?? 'w-[62px] h-10 shrink-0 rounded-lg bg-slate-800/70'} role="img" aria-label={d ? 'Mini-tracé de la sortie' : 'Pas de trace GPS'}>
      {d && <path d={d} fill="none" stroke="rgb(var(--sky-500))" strokeWidth={w > 100 ? 3 : 2.2} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
};

/** Journal compact : recherche, filtre de sport, regroupement par mois avec totaux, une ligne par sortie. */
export const ActivityList: React.FC<{
  activities: ActivityRecord[]; onOpen: (id: string) => void; onReplay: (id: string) => void;
}> = ({ activities, onOpen, onReplay }) => {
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
        <input type="search" aria-label="Rechercher une sortie" placeholder="Rechercher une sortie" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} className={`${ctl} flex-1 min-w-[150px]`} />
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
            <h3 className="text-xs text-slate-400 pt-2">{g.label} · {g.items.length} sortie(s) · {String(g.km).replace('.', ',')} km · +{g.gainM} m</h3>
            {rows.map((a) => (
              <div
                key={a.id} role="button" tabIndex={0} onClick={() => onOpen(a.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(a.id); } }}
                className="flex items-center gap-3 p-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-slate-600 cursor-pointer min-h-[56px]"
              >
                <TrackThumb points={a.points} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm truncate">{a.title}</div>
                  <div className="text-slate-400 truncate">
                    {shortDate(a.date)} · {getSportById(a.sport).label} · {a.distanceKm ? `${String(a.distanceKm).replace('.', ',')} km` : 'distance indisponible'} · {a.elevationGainM ? `+${a.elevationGainM} m` : '+0 m'}
                  </div>
                </div>
                {a.points.length >= 2 && (
                  <button type="button" aria-label={`Replay 3D : ${a.title}`} onClick={(e) => { e.stopPropagation(); onReplay(a.id); }} className="px-2.5 py-2 min-h-[44px] rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-medium flex items-center gap-1">
                    <Play className="w-3 h-3" /> 3D
                  </button>
                )}
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              </div>
            ))}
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
