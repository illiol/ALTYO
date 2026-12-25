import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { WellnessEntry } from '../types/altyo';

type Quick = Required<Pick<WellnessEntry, 'fatigueScore' | 'sleepHours' | 'soreness'>>;

// Chaque choix enregistre une valeur sur l'échelle du journal complet (fatigue /10, sommeil en h, courbatures /5),
// placée du bon côté des seuils de l'état de forme (fatigue 6 et 8, sommeil 6 h et 4 h, courbatures 4 et 5).
export const QUICK_CHOICES = {
  fatigueScore: [['Très frais', 2], ['Frais', 3], ['Normal', 5], ['Fatigué', 7], ['Épuisé', 9]],
  sleepHours: [['< 4 h', 3.5], ['4 à 6 h', 5], ['6 à 7 h', 6.5], ['7 à 8 h', 7.5], ['8 h et +', 8.5]],
  soreness: [['Aucune', 1], ['Légères', 2], ['Moyennes', 3], ['Fortes', 4], ['Très fortes', 5]]
} as const;

const QUESTIONS: [keyof Quick, string][] = [['fatigueScore', 'Forme'], ['sleepHours', 'Sommeil cette nuit'], ['soreness', 'Courbatures']];

/** Journal du jour en trois touches, sur l'accueil, tant que rien n'a été saisi aujourd'hui. */
export function QuickWellness({ onSave, onMore }: { onSave: (q: Quick) => void; onMore: () => void }) {
  const [picked, setPicked] = useState<Partial<Quick>>({});
  const complete = QUESTIONS.every(([k]) => picked[k] != null);
  return (
    <section aria-label="Comment te sens-tu aujourd’hui ?" className="rounded-3xl bg-slate-900 border border-sky-500/30 p-4 space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">Comment te sens-tu aujourd’hui ?</h2>
        <button type="button" onClick={onMore} className="text-xs text-slate-400 hover:text-white underline underline-offset-2">Journal complet</button>
      </div>
      {QUESTIONS.map(([key, label]) => (
        <fieldset key={key} className="space-y-1.5">
          <legend className="text-xs text-slate-400">{label}</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_CHOICES[key].map(([text, value]) => (
              <button
                key={text}
                type="button"
                aria-pressed={picked[key] === value}
                onClick={() => setPicked((p) => ({ ...p, [key]: value }))}
                className={`min-h-[44px] px-1 rounded-xl border text-xs font-semibold leading-tight transition ${
                  picked[key] === value ? 'bg-sky-500/[0.14] text-sky-400 border-sky-500' : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        disabled={!complete}
        onClick={() => complete && onSave(picked as Quick)}
        className="w-full min-h-[48px] rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
      >
        <Check className="w-4 h-4" aria-hidden="true" /> Enregistrer
      </button>
    </section>
  );
}
