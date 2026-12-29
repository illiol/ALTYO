import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThresholdCalculators } from '../../components/ThresholdCalculators';
import { SPORTS_CATALOG, getSportById } from '../../data/sportsCatalog';
import { EFFORT } from '../../domain/sessionSteps';
import type { AthleteProfile, PlannedSession, SportId } from '../../types/altyo';
import { ExerciseGuide } from '../../components/ExerciseList';
import { FuelGuide } from '../../components/FuelAdvice';
import { Fold } from '../aujourdhui/Fold';

interface Props {
  profile: AthleteProfile;
  sessions: PlannedSession[];
  sport: SportId | 'all';
  onSport: (sport: SportId | 'all') => void;
  onProfile: (patch: Partial<AthleteProfile>) => void;
  onPlan: (session: PlannedSession) => void;
  detail: (session: PlannedSession) => ReactNode;
}

/** Plan › Séances types : ton sport d'abord, une ligne par séance, le détail et « Planifier pour demain » au toucher. */
export function SessionLibrary({ profile, sessions, sport, onSport, onProfile, onPlan, detail }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-bold">Séances types</h2>
        <select
          value={sport}
          onChange={(e) => onSport(e.target.value as SportId | 'all')}
          aria-label="Sport"
          className="px-3 min-h-[48px] rounded-xl bg-slate-900 border border-slate-800 text-sm"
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
      <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4 divide-y divide-slate-800">
        {sessions.map((tpl) => (
          <Fold key={tpl.id} title={<>{tpl.title}<span className="block font-normal text-slate-400">{sport === 'all' && `${getSportById(tpl.sport).label} · `}{tpl.targetDurationMin} min · {EFFORT[tpl.intensityZone]}</span></>}>
            {detail(tpl)}
            <button type="button" onClick={() => onPlan(tpl)} className="w-full min-h-[48px] rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-sm font-semibold transition flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" aria-hidden="true" /> Planifier pour demain
            </button>
          </Fold>
        ))}
      </div>
      <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4 divide-y divide-slate-800">
        <Fold title="Tous les exercices de renforcement"><ExerciseGuide /></Fold>
        <Fold title="Manger et boire : les repères"><FuelGuide /></Fold>
      </div>
    </div>
  );
}
