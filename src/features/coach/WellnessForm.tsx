import { useState, type FormEvent } from 'react';
import { HelpTip } from '../../components/HelpTip';
import { GLOSSARY } from '../../domain/formeVerdict';
import { toIso } from '../../domain/planCalendar';
import { useBlock } from '../../lib/theme';
import { Attente, Couloir, Curseurs } from '../templates';
import type { PhysioReading } from '../../domain/loadEngine';
import { chip } from '../../lib/chip';
import type { WellnessEntry } from '../../types/altyo';

type Draft = Partial<Omit<WellnessEntry, 'date'>>;

/** Saisie du journal bien-être : seulement les champs touchés. L'état vit dans App, il survit au changement d'onglet. */
export const useWellnessForm = () => useState<Draft>({});

const SCALES: { key: 'fatigueScore' | 'sleepQuality' | 'soreness' | 'stressLevel'; label: string; hint: string; max: number }[] = [
  { key: 'fatigueScore', label: 'Fatigue ressentie', hint: '1 frais · 10 épuisé', max: 10 },
  { key: 'sleepQuality', label: 'Qualité du sommeil', hint: '1 mauvaise · 5 très bonne', max: 5 },
  { key: 'soreness', label: 'Courbatures', hint: '1 aucune · 5 très fortes', max: 5 },
  { key: 'stressLevel', label: 'Stress', hint: '1 aucun · 5 très fort', max: 5 }
];
const NUMBERS: { key: 'sleepHours' | 'hydrationLiters' | 'restingHr' | 'hrvMs'; label: string; ex: string; min: number; max: number; step: number | 'any'; help?: readonly string[] }[] = [
  { key: 'sleepHours', label: 'Sommeil (h)', ex: '7,5', min: 0, max: 16, step: 'any' },
  { key: 'hydrationLiters', label: 'Hydratation (L)', ex: '2', min: 0, max: 10, step: 'any' },
  { key: 'restingHr', label: 'FC repos (bpm)', ex: '48', min: 25, max: 120, step: 1, help: GLOSSARY.restingHr },
  { key: 'hrvMs', label: 'HRV (ms)', ex: '62', min: 5, max: 300, step: 1, help: GLOSSARY.hrv }
];

/** Coach › Bien-être : ressenti complet du jour. `saved` : ce qui est déjà noté aujourd'hui, repris et modifiable. */
export function WellnessForm({ form: [draft, setDraft], saved, readings = [], onSave }: { form: ReturnType<typeof useWellnessForm>; saved?: WellnessEntry; readings?: PhysioReading[]; onSave: (entry: WellnessEntry) => void }) {
  const kind = useBlock('bienetre');
  const { date: _, ...before } = saved ?? { date: '' };
  const v: Draft = { ...before, ...draft };
  const set = (patch: Draft) => setDraft((d) => ({ ...d, ...patch }));
  const filled = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== '')) as Draft; // un champ vide reste absent : jamais de valeur supposée

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!Object.keys(filled).length) return;
    onSave({ date: toIso(), ...filled }); // jour local : en UTC, une saisie après minuit remplaçait celle de la veille
    setDraft({});
  };
  const field = 'w-full min-h-[44px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm';

  return (
    <div className="space-y-6">
    {kind === 'couloir' && <Attente h={320}><Couloir readings={readings} /></Attente>}
    <form onSubmit={submit} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-5 text-xs">
      <div>
        <h2 className="text-base font-bold">Journal bien-être et récupération du jour</h2>
        <p className="text-sm text-slate-400">Remplis ce que tu veux : un champ laissé vide n’est pas enregistré.</p>
      </div>
      {kind === 'curseurs' ? <Attente h={280}><Curseurs scales={SCALES} value={v} onChange={set} /></Attente> : SCALES.map(({ key, label, hint, max }) => (
        <fieldset key={key} className="space-y-1.5">
          <legend className="text-sm font-semibold text-slate-200">{label} <span className="font-normal text-slate-400">({hint})</span></legend>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: max }, (_x, k) => k + 1).map((n) => (
              <button key={n} type="button" aria-pressed={v[key] === n} onClick={() => set({ [key]: v[key] === n ? undefined : n })} className={chip(v[key] === n)}>{n}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="grid grid-cols-2 gap-3 items-end">
        {NUMBERS.map(({ key, label, ex, min, max, step, help }) => (
          <label key={key} className="space-y-1">
            <span className="text-slate-300">{label}{help && <HelpTip label={help[0]}>{help[1]}</HelpTip>}</span>
            <input type="number" inputMode="decimal" min={min} max={max} step={step} value={v[key] ?? ''} placeholder={`Ex : ${ex}`} className={field}
              onChange={(e) => set({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </label>
        ))}
      </div>
      <label className="block space-y-1">
        <span className="text-slate-300">Notes et sensations</span>
        <input type="text" value={v.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Ex : jambes légères après une sortie en montagne" className={field} />
      </label>
      <button type="submit" disabled={!Object.keys(filled).length} className="min-h-[48px] px-5 rounded-xl bg-emerald-500 text-slate-950 text-sm font-semibold disabled:opacity-40">
        Enregistrer mon état du jour
      </button>
    </form>
    </div>
  );
}
