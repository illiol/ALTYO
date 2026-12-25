import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { SessionFeedback } from '../types/altyo';
import { FEEDBACK_LABEL } from '../domain/feedbackAdjust';
import { chip } from '../lib/chip';

const ORDER: SessionFeedback[] = ['easy', 'ok', 'hard', 'failed'];
export interface SessionFelt { rpe?: number; pain?: boolean }

/**
 * « Valider la séance » puis, au choix : effort ressenti de 1 à 10, douleur oui/non, et l'avis en une touche.
 * L'avis ajuste les prochaines séances ; le ressenti et la douleur nourrissent le conseil du jour (lot 3).
 */
export function ValidateSession({ done, feedback, rpe, onValidate, secondary = false, className = '' }: {
  done: boolean; feedback?: SessionFeedback; rpe?: number; onValidate: (fb?: SessionFeedback, felt?: SessionFelt) => void; secondary?: boolean; className?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [felt, setFelt] = useState<SessionFelt>({});
  const send = (fb?: SessionFeedback) => { setAsking(false); onValidate(fb, felt); setFelt({}); };
  if (done && !asking) {
    return (
      <div className={`space-y-1 ${className}`}>
      <button type="button" onClick={() => onValidate()} className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 w-full`}>
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Séance faite{feedback ? ` · ${FEEDBACK_LABEL[feedback]}` : ''}{rpe ? ` · effort ${rpe}/10` : ''} (toucher pour annuler)
      </button>
      {!feedback && !rpe && <button type="button" onClick={() => setAsking(true)} className="w-full min-h-[44px] text-xs text-sky-300 underline underline-offset-2">Dire comment elle s’est passée</button>}
      </div>
    );
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`min-h-[44px] px-5 rounded-xl ${secondary ? 'border border-sky-500/50 text-sky-300 hover:bg-sky-500/10' : 'bg-sky-500 text-slate-950'} text-sm font-semibold flex items-center justify-center gap-1.5 ${className}`}>
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Valider la séance
      </button>
    );
  }
  return (
    <div role="group" aria-label="Comment s’est passée la séance ?" className={`space-y-3 ${className}`}>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-semibold text-slate-200">Effort ressenti <span className="font-normal text-slate-400">(1 très facile · 10 maximal)</span></legend>
        <div className="grid grid-cols-5 gap-1.5">
          {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
            <button key={n} type="button" aria-pressed={felt.rpe === n} onClick={() => setFelt((f) => ({ ...f, rpe: f.rpe === n ? undefined : n }))} className={chip(felt.rpe === n)}>{n}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-semibold text-slate-200">Une douleur pendant ou après ?</legend>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={felt.pain === true} onClick={() => setFelt((f) => ({ ...f, pain: f.pain === true ? undefined : true }))} className={chip(felt.pain === true)}>Oui</button>
          <button type="button" aria-pressed={felt.pain === false} onClick={() => setFelt((f) => ({ ...f, pain: f.pain === false ? undefined : false }))} className={chip(felt.pain === false)}>Non</button>
        </div>
      </fieldset>
      <p className="text-sm font-semibold text-slate-200">La séance était…</p>
      <div className="grid grid-cols-2 gap-2">
        {ORDER.map((f) => (
          <button key={f} type="button" onClick={() => send(f)}
            className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 text-xs font-semibold text-slate-100 hover:border-emerald-400">
            {FEEDBACK_LABEL[f]}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => (done && felt.rpe === undefined && felt.pain === undefined ? setAsking(false) : send())} className="w-full min-h-[44px] text-xs text-slate-400 underline underline-offset-2">
        {done ? 'Fermer' : 'Valider sans donner d’avis'}
      </button>
    </div>
  );
}
