import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { daysUntil } from '../../components/ObjectiveCard';
import { ValidateSession, type SessionFelt } from '../../components/ValidateSession';
import { getSportById } from '../../data/sportsCatalog';
import { fmtDateFr } from '../../lib/agenda';
import { currentTemplate } from '../../lib/theme';
import type { PlannedSession, SessionFeedback, TrainingProgram } from '../../types/altyo';

interface Props {
  session: PlannedSession | null;
  program?: TrainingProgram;
  today: string;
  detail: (session: PlannedSession) => ReactNode;
  missingRef: ReactNode; // lien vers le calcul du repère manquant (VMA)
  onValidate: (id: string, feedback?: SessionFeedback, felt?: SessionFelt) => void;
  onAgenda: () => void;
  onCreate: () => void;
}

/** Aujourd'hui › Ma prochaine séance : un seul bouton plein, « Créer mon programme » tant qu'il n'y a pas de programme, « Valider » ensuite. */
export function NextSessionCard({ session, program, today, detail, missingRef, onValidate, onAgenda, onCreate }: Props) {
  const left = program?.goalDate ? daysUntil(program.goalDate, today) : null;
  const create = (
    <button type="button" onClick={onCreate}
      className="min-h-[48px] px-5 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold flex items-center gap-1.5">
      <Sparkles className="w-4 h-4" aria-hidden="true" /> Créer mon programme
    </button>
  );
  return (
    <section aria-label="Ma prochaine séance" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-slate-400">Ma prochaine séance</p>
        {left != null && left >= 0 && <span className="px-2.5 py-0.5 rounded-full bg-sky-500/[0.14] border border-sky-500 text-sky-400 text-xs font-semibold" aria-label={`Objectif dans ${left} jours`}>{left > 0 ? `J-${left}` : 'Jour J'}</span>}
      </div>
      {session ? (
        <>
          <div>
            <h2 className="text-xl font-bold leading-tight nom">{session.title}</h2>
            <p className="text-sm text-slate-400 mt-1">{session.date === today ? 'Aujourd’hui' : fmtDateFr(session.date)} · {getSportById(session.sport).label} · {session.targetDurationMin} min · {session.intensityZone}</p>
          </div>
          {detail(session)}
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold leading-tight">Aucune séance prévue</h2>
          <p className="text-sm text-slate-300">Crée un plan à ton niveau, ou importe une sortie GPS pour démarrer.</p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {session && <ValidateSession done={false} secondary={!program || !!currentTemplate()} onValidate={(fb, felt) => onValidate(session.id, fb, felt)} />}
        {!program && create}
        {!session && missingRef}
        {session && <button type="button" onClick={onAgenda} className="min-h-[44px] px-4 rounded-xl border border-slate-600 hover:bg-slate-800 text-slate-200 text-sm font-semibold">Voir l’agenda</button>}
      </div>
    </section>
  );
}
