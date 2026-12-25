import { Trash2 } from 'lucide-react';
import { fmtDateFr } from '../../lib/agenda';
import { sessionsToCome } from '../../lib/deleted';
import { pluriel } from '../../lib/pluriel';
import type { PlannedSession, TrainingProgram } from '../../types/altyo';

/** Plan › Programme : programmes enregistrés, avec leur suppression. */
export function ProgramList({ programs, sessions, today, onDelete }: { programs: TrainingProgram[]; sessions: PlannedSession[]; today: string; onDelete: (p: TrainingProgram) => void }) {
  if (!programs.length) return null;
  return (
    <section aria-label="Mes programmes" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-sm">
      <h2 className="text-base font-bold">Mes programmes</h2>
      <ul className="space-y-2">
        {programs.map((p) => {
          const n = sessionsToCome(sessions, today, [p.id]).length;
          return (
            <li key={p.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2">
              <div className="flex-1 min-w-0">
                <p className="font-semibold nom">{p.title}</p>
                <p className="text-sm text-slate-400">{p.goalDate ? `Objectif le ${fmtDateFr(p.goalDate)} · ` : ''}{n ? pluriel(`${n} séance(s) à venir`) : 'aucune séance à venir'}</p>
              </div>
              <button type="button" onClick={() => onDelete(p)} aria-label={`Supprimer le programme ${p.title}`} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-rose-400"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
