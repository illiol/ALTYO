import { Bot, Check, ChevronRight } from 'lucide-react';
import type { CoachRecommendation, CoachStyle } from '../../types/altyo';

interface Props {
  rec: CoachRecommendation;
  coachStyle: CoachStyle;
  onOpen: () => void;
  onDecide: (rec: CoachRecommendation, accept: boolean) => void;
}

/** Aujourd'hui : première proposition d'ajustement du coach en attente. */
export function PendingAdvice({ rec, coachStyle, onOpen, onDecide }: Props) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-amber-500/40 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
          <Bot className="w-4 h-4" />
          <span>Proposition d’ajustement du Coach ({coachStyle})</span>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="text-xs text-slate-400 hover:text-white flex items-center gap-0.5"
        >
          Tout voir <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-sm text-slate-200 leading-relaxed">{rec.summary}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onDecide(rec, true)}
          className="px-3.5 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-xs font-semibold flex items-center gap-1"
        >
          <Check className="w-3.5 h-3.5" /> Appliquer ({rec.proposedAction.label})
        </button>
        <button
          type="button"
          onClick={() => onDecide(rec, false)}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
        >
          Ignorer
        </button>
      </div>
    </div>
  );
}
