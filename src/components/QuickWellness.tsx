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

/** Une seule touche sur l'accueil ; mêmes valeurs que « Frais », « Normal » et « Fatigué ». */
const ONE_TAP = [['En forme', 3], ['Moyen', 5], ['Fatigué', 7]] as const;

/** Ressenti du jour, sur l'accueil, tant que rien n'a été saisi : une touche, ou trois questions avec « Préciser ». */
export function QuickWellness({ onSave, onMore }: { onSave: (q: Partial<Quick>) => void; onMore: () => void }) {
  const [precise, setPrecise] = useState(false);
  const [picked, setPicked] = useState<Partial<Quick>>({});
  const complete = QUESTIONS.every(([k]) => picked[k] != null);
  if (!precise) {
    return (
      <section aria-label="Comment tu te sens ?" className="rounded-2xl bg-slate-900 border border-slate-800 px-4 pb-4 pt-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Comment tu te sens ?</h2>
          <button type="button" onClick={() => setPrecise(true)} className="px-2 -mr-2 min-h-[44px] text-sm text-slate-400 underline underline-offset-4">Préciser</button>
        </div>
        <div className="flex gap-2">
          {ONE_TAP.map(([text, value]) => <button key={text} type="button" onClick={() => onSave({ fatigueScore: value })} className="flex-1 min-h-[48px] px-1 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">{text}</button>)}
        </div>
      </section>
    );
  }
  return (
    <section aria-label="Comment te sens-tu aujourd’hui ?" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">Comment te sens-tu aujourd’hui ?</h2>
        <button type="button" onClick={onMore} className="text-xs text-slate-400 hover:text-white underline underline-offset-2">Journal complet</button>
      </div>
      {QUESTIONS.map(([key, label]) => (
        <fieldset key={key} className="space-y-1.5">
          <legend className="text-xs text-slate-400">{label}</legend>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {QUICK_CHOICES[key].map(([text, value]) => (
              <button
                key={text}
                type="button"
                aria-pressed={picked[key] === value}
                onClick={() => setPicked((p) => ({ ...p, [key]: value }))}
                className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold leading-tight transition ${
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
