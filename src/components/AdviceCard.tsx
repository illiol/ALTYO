import React, { useState } from 'react';
import { Lightbulb, Mountain } from 'lucide-react';
import type { Advice } from '../domain/coachAdvice';

/** Conseil du jour (lot 3) : le conseil, pourquoi (chiffres), une alternative, les conditions en montagne, et trois actions. */
export function AdviceCard({ advice, planned, onAdd, onSkip }: {
  advice: Advice; planned: boolean; onAdd: () => void; onSkip: () => void;
}) {
  const [why, setWhy] = useState(false);
  return (
    <section aria-label="Conseil du jour" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <p className="text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5"><Lightbulb className="w-3.5 h-3.5" aria-hidden="true" /> Conseil du jour</p>
      <p className="text-base font-semibold leading-snug">{advice.conseil}</p>
      {why && (
        <ul id="conseil-pourquoi" className="text-sm text-slate-300 space-y-1 list-disc pl-5">
          {advice.pourquoi.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      <p className="text-sm text-slate-300"><span className="font-semibold text-slate-200">Autrement : </span>{advice.alternative}</p>
      {advice.conditions && (
        <p className="text-sm text-amber-300 flex gap-2"><Mountain className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />{advice.conditions}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {advice.session && (
          planned
            ? <span className="min-h-[44px] px-3 rounded-xl border border-emerald-500/40 text-sm text-emerald-300 flex items-center">Ajouté au plan</span>
            : <button type="button" onClick={onAdd} className="min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-sm font-semibold">
                Ajouter au plan ({advice.session.durationMin} min, {advice.session.zone})
              </button>
        )}
        <button type="button" onClick={onSkip} className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">Pas aujourd’hui</button>
        <button type="button" onClick={() => setWhy((w) => !w)} aria-expanded={why} aria-controls="conseil-pourquoi" className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">
          {why ? 'Masquer pourquoi' : 'Pourquoi ?'}
        </button>
      </div>
    </section>
  );
}
