import { CheckCircle2, Download, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { PlanForecast } from '../../components/FormeCharts';
import { ObjectiveCard } from '../../components/ObjectiveCard';
import { PlanCalendar } from '../../components/PlanCalendar';
import { PlanRecalibrate } from '../../components/PlanRecalibrate';
import type { SessionFelt } from '../../components/ValidateSession';
import { getSportById } from '../../data/sportsCatalog';
import type { FormHistory } from '../../domain/loadEngine';
import { fmtDateFr, phaseLabel, splitAgenda } from '../../lib/agenda';
import { pluriel } from '../../lib/pluriel';
import type { ActivityRecord, PlannedSession, SessionFeedback, TrainingProgram } from '../../types/altyo';
import { useBlock } from '../../lib/theme';
import { Attente, Semaine } from '../templates';
import { hasOldTrailLong } from '../../domain/planShape';
type Toggle = (id: string, feedback?: SessionFeedback, felt?: SessionFelt) => void;
type Detail = (session: PlannedSession) => ReactNode;

function PlannedCard({ s, detail, onToggle, onDelete }: { s: PlannedSession; detail: Detail; onToggle: Toggle; onDelete: (s: PlannedSession) => void }) {
  return (
    <div
      className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-emerald-400">{fmtDateFr(s.date)}{s.startTime ? ` à ${s.startTime}` : ''}</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {getSportById(s.sport).label}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300">
            {s.intensityZone}
          </span>
          <span className="text-slate-500">{phaseLabel(s.phase)}</span>
        </div>
        <h3 className="font-semibold text-sm nom">{s.title}</h3>
        {detail(s)}
        {s.exercises && s.exercises.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer text-xs text-emerald-300 min-h-[44px] flex items-center">Exercices ({s.exercises.length})</summary>
            <ul className="text-xs text-slate-300 list-disc pl-4 space-y-0.5">{s.exercises.map((ex, i) => <li key={i}>{ex}</li>)}</ul>
          </details>
        )}
        <button type="button" onClick={() => onDelete(s)} className="min-h-[44px] text-xs text-slate-400 underline underline-offset-2 hover:text-rose-400">Supprimer cette séance</button>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
        <div className="text-right text-xs">
          <div className="font-semibold">{s.targetDurationMin} min</div>
          <div className="text-slate-500">Charge {s.targetLoad}</div>
        </div>
        <button
          type="button"
          onClick={() => onToggle(s.id)}
          className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            s.status === 'completed'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          {s.status === 'completed' ? 'Fait' : 'Valider'}
        </button>
      </div>
    </div>
  );
}

interface Props {
  program?: TrainingProgram;
  sessions: PlannedSession[];
  activities: ActivityRecord[];
  fresh: boolean; // état de forme connu et normal
  today: string;
  history: FormHistory | null;
  target: number; // objectif d'heures par semaine, 0 s'il n'est pas choisi
  theme: string;
  detail: Detail;
  onExport: () => void;
  onCreate: () => void;
  onRecalibrate: (sessions: PlannedSession[]) => void;
  onToggle: Toggle;
  onDelete: (s: PlannedSession) => void;
}

/** Plan › Agenda : objectif, recalage, calendrier et séances passées. */
export function AgendaPanel({ program, sessions, activities, fresh, today, history, target, theme, detail, onExport, onCreate, onRecalibrate, onToggle, onDelete }: Props) {
  const agenda = splitAgenda(sessions, today), kind = useBlock('semaine');
  return (
    <div className="space-y-3">
      {kind !== 'classique' && (sessions.length > 0 || activities.length > 0) && <Attente h={520}><Semaine kind={kind} theme={theme} sessions={sessions} activities={activities} today={today} target={target} detail={detail} /></Attente>}
      {program?.goalDate && <ObjectiveCard program={program} today={today} />}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Séances planifiées ({sessions.length})</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExport}
            className="px-3 py-1.5 min-h-[44px] rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Agenda (.ics)
          </button>
          <button
            type="button"
            onClick={onCreate}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" /> Nouveau programme
          </button>
        </div>
      </div>
      {hasOldTrailLong(sessions, today) && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/40 p-3 space-y-2 text-sm text-amber-200">
          <p>Ce programme date d’une ancienne version d’ALTYO : ses séances de côtes en Z4 y tiennent la place de la sortie longue. Refais-le pour avoir de vraies sorties longues faciles. Tes séances passées restent.</p>
          <button type="button" onClick={onCreate} className="min-h-[44px] font-semibold underline underline-offset-2">Refaire mon programme</button>
        </div>
      )}
      <PlanRecalibrate sessions={sessions} activities={activities} fresh={fresh} today={today} onApply={onRecalibrate} />

      {sessions.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
          <p className="text-sm text-slate-400">
            Ton agenda d’entraînement est vierge. Génère un plan sur-mesure ou pioche dans les séances types.
          </p>
          <button
            type="button"
            onClick={onCreate}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs"
          >
            Créer mon programme
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <PlanForecast history={history} sessions={sessions} goalDate={program?.goalDate} />
          <PlanCalendar
            sessions={sessions}
            today={today}
            goalDate={program?.goalDate}
            sportLabel={(sp) => getSportById(sp).label}
            detail={detail}
            onToggle={onToggle}
            onDelete={onDelete}
            onNewProgram={onCreate}
          />
          {agenda.past.length > 0 && (
            <details className="pt-1">
              <summary className="cursor-pointer text-xs text-slate-400 py-2 min-h-[44px] flex items-center">
                Séances passées ({agenda.past.length}{agenda.missed ? pluriel(`, dont ${agenda.missed} non validée(s)`) : ''})
              </summary>
              <div className="space-y-2.5 pt-2">{agenda.past.map((s) => <PlannedCard key={s.id} s={s} detail={detail} onToggle={onToggle} onDelete={onDelete} />)}</div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
