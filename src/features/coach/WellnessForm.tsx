import { useState, type FormEvent } from 'react';
import { HelpTip } from '../../components/HelpTip';
import { GLOSSARY } from '../../domain/formeVerdict';
import { localDay } from '../../domain/weeklySummary';
import type { WellnessEntry } from '../../types/altyo';
import { formatNumber } from '../../lib/format';

/** Saisie du journal bien-être. L'état vit dans App : la saisie en cours survit au changement d'onglet. */
export function useWellnessForm() {
  const [fatigueScore, setFatigueScore] = useState(3);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sleepQuality, setSleepQuality] = useState(4);
  const [soreness, setSoreness] = useState(2);
  const [hydrationLiters, setHydrationLiters] = useState(2.2);
  const [stressLevel, setStressLevel] = useState(2);
  const [wellnessNotes, setWellnessNotes] = useState('');
  const [restingHrInput, setRestingHrInput] = useState('');
  const [hrvInput, setHrvInput] = useState('');
  return { fatigueScore, setFatigueScore, sleepHours, setSleepHours, sleepQuality, setSleepQuality, soreness, setSoreness, hydrationLiters, setHydrationLiters, stressLevel, setStressLevel, wellnessNotes, setWellnessNotes, restingHrInput, setRestingHrInput, hrvInput, setHrvInput };
}

/** Coach › Bien-être : ressenti complet du jour. */
export function WellnessForm({ form, onSave }: { form: ReturnType<typeof useWellnessForm>; onSave: (entry: WellnessEntry) => void }) {
  const { fatigueScore, setFatigueScore, sleepHours, setSleepHours, sleepQuality, setSleepQuality, soreness, setSoreness, hydrationLiters, setHydrationLiters, stressLevel, setStressLevel, wellnessNotes, setWellnessNotes, restingHrInput, setRestingHrInput, hrvInput, setHrvInput } = form;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      date: localDay(), // jour local : en UTC, une saisie après minuit remplaçait celle de la veille
      fatigueScore,
      sleepHours,
      sleepQuality,
      soreness,
      hydrationLiters,
      stressLevel,
      notes: wellnessNotes,
      // Facultatives : un champ vide reste absent (jamais 0) ; les valeurs aberrantes sont écartées par le moteur
      ...(Number(restingHrInput) > 0 ? { restingHr: Number(restingHrInput) } : {}),
      ...(Number(hrvInput) > 0 ? { hrvMs: Number(hrvInput) } : {})
    });
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={submit}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs"
      >
        <h2 className="text-base font-bold">Journal bien-être & récupération du jour</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1">
            <span>Fatigue ressentie : {fatigueScore}/10</span>
            <input
              type="range"
              min={1}
              max={10}
              value={fatigueScore}
              onChange={(e) => setFatigueScore(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="space-y-1">
            <span>Sommeil : {formatNumber(sleepHours)} h</span>
            <input
              type="range"
              min={3}
              max={12}
              step={0.5}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="space-y-1">
            <span>Qualité sommeil : {sleepQuality}/5</span>
            <input
              type="range"
              min={1}
              max={5}
              value={sleepQuality}
              onChange={(e) => setSleepQuality(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="space-y-1">
            <span>Courbatures : {soreness}/5</span>
            <input
              type="range"
              min={1}
              max={5}
              value={soreness}
              onChange={(e) => setSoreness(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="space-y-1">
            <span>Hydratation : {formatNumber(hydrationLiters)} L</span>
            <input
              type="range"
              min={0.5}
              max={5}
              step={0.25}
              value={hydrationLiters}
              onChange={(e) => setHydrationLiters(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="space-y-1">
            <span>Stress : {stressLevel}/5</span>
            <input
              type="range"
              min={1}
              max={5}
              value={stressLevel}
              onChange={(e) => setStressLevel(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <label className="space-y-1">
            <span>FC de repos (bpm, facultatif)<HelpTip label={GLOSSARY.restingHr[0]}>{GLOSSARY.restingHr[1]}</HelpTip></span>
            <input
              type="number"
              inputMode="numeric"
              min={25}
              max={120}
              value={restingHrInput}
              onChange={(e) => setRestingHrInput(e.target.value)}
              placeholder="Ex : 48"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            />
          </label>
          <label className="space-y-1">
            <span>HRV (ms, facultatif)<HelpTip label={GLOSSARY.hrv[0]}>{GLOSSARY.hrv[1]}</HelpTip></span>
            <input
              type="number"
              inputMode="numeric"
              min={5}
              max={300}
              value={hrvInput}
              onChange={(e) => setHrvInput(e.target.value)}
              placeholder="Ex : 62"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span>Notes / sensations</span>
          <input
            type="text"
            value={wellnessNotes}
            onChange={(e) => setWellnessNotes(e.target.value)}
            placeholder="Ex: Jambes légères après sortie en montagne..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>

        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
        >
          Enregistrer mon état du jour
        </button>
      </form>
    </div>
  );
}
