import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThresholdCalculators } from '../../components/ThresholdCalculators';
import { SPORTS_CATALOG, getSportById } from '../../data/sportsCatalog';
import type { AthleteProfile, PlannedSession, SportId } from '../../types/altyo';

interface Props {
  profile: AthleteProfile;
  sessions: PlannedSession[];
  sport: SportId | 'all';
  onSport: (sport: SportId | 'all') => void;
  onProfile: (patch: Partial<AthleteProfile>) => void;
  onPlan: (session: PlannedSession) => void;
  detail: (session: PlannedSession) => ReactNode;
}

/** Plan › Séances types : filtre par sport, calculs VMA/FTP, ajout au planning de demain. */
export function SessionLibrary({ profile, sessions, sport, onSport, onProfile, onPlan, detail }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-bold">Bibliothèque de séances structurées</h2>
        <select
          value={sport}
          onChange={(e) => onSport(e.target.value as SportId | 'all')}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
        >
          <option value="all">Tous les sports (12)</option>
          {Object.values(SPORTS_CATALOG).map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.label}
            </option>
          ))}
        </select>
      </div>

      <ThresholdCalculators profile={profile} onSave={onProfile} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {sessions.map((tpl) => (
          <div
            key={tpl.id}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between space-y-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                  {getSportById(tpl.sport).label}
                </span>
                <span className="text-slate-400">
                  {tpl.targetDurationMin} min • {tpl.intensityZone}
                </span>
              </div>
              <h3 className="font-semibold text-sm">{tpl.title}</h3>
              {detail(tpl)}
              {tpl.exercises && tpl.exercises.length > 0 && (
                <ul className="text-xs text-slate-300 list-disc pl-4 pt-1 space-y-0.5">
                  {tpl.exercises.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => onPlan(tpl)}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-semibold transition flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Planifier pour demain
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
