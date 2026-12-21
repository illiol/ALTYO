import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { SessionFeedback } from '../types/altyo';
import { FEEDBACK_LABEL } from '../lib/feedbackAdjust';

const ORDER: SessionFeedback[] = ['easy', 'ok', 'hard', 'failed'];

/** « Valider la séance » puis l'avis en une touche ; l'avis sert à proposer d'ajuster les prochaines séances. */
export function ValidateSession({ done, feedback, onValidate, className = '' }: {
  done: boolean; feedback?: SessionFeedback; onValidate: (fb?: SessionFeedback) => void; className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (done) {
    return (
      <button type="button" onClick={() => onValidate()} className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 ${className}`}>
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Séance faite{feedback ? ` · ${FEEDBACK_LABEL[feedback]}` : ''} (toucher pour annuler)
      </button>
    );
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`min-h-[44px] px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 ${className}`}>
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Valider la séance
      </button>
    );
  }
  return (
    <div role="group" aria-label="Comment s’est passée la séance ?" className={`space-y-2 ${className}`}>
      <p className="text-sm font-semibold text-slate-200">Comment s’est passée la séance ?</p>
      <div className="grid grid-cols-2 gap-2">
        {ORDER.map((f) => (
          <button key={f} type="button" onClick={() => { setAsking(false); onValidate(f); }}
            className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 text-xs font-semibold text-slate-100 hover:border-emerald-400">
            {FEEDBACK_LABEL[f]}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => { setAsking(false); onValidate(); }} className="w-full min-h-[36px] text-xs text-slate-400 underline underline-offset-2">
        Valider sans donner d’avis
      </button>
    </div>
  );
}
