import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SPORTS_CATALOG, getSportById } from '../../data/sportsCatalog';
import { toIso } from '../../domain/planCalendar';
import type { ActivityRecord, PlannedSession, SportId } from '../../types/altyo';
import { useModal } from '../../lib/backStack';
import { estimatedLoad } from '../../lib/gpxParser';

/** Saisie d’une séance manuelle. L'état vit dans App : la saisie en cours survit au changement d'onglet. */
export function useManualForm() {
  const [manualTitle, setManualTitle] = useState('');
  const [manualSport, setManualSport] = useState<SportId>('running');
  const [manualDate, setManualDate] = useState(() => toIso());
  const [manualDurationMin, setManualDurationMin] = useState(45);
  // Vides : une valeur proposée finirait enregistrée comme une vraie mesure
  const [manualDistanceKm, setManualDistanceKm] = useState('');
  const [manualElevGain, setManualElevGain] = useState('');
  const [manualAvgHr, setManualAvgHr] = useState('');
  const [manualRpe, setManualRpe] = useState('');
  /** Séance prévue faite sans montre : la saisie part d'elle et la valide. */
  const [planned, setPlanned] = useState<PlannedSession | null>(null);
  const clear = () => { setManualTitle(''); setManualDistanceKm(''); setManualElevGain(''); setManualAvgHr(''); setManualRpe(''); setPlanned(null); };
  const fillFrom = (s: PlannedSession) => { clear(); setPlanned(s); setManualTitle(s.title); setManualSport(s.sport); setManualDate(s.date); setManualDurationMin(s.targetDurationMin); };
  return { manualRpe, setManualRpe, planned, clear, fillFrom, manualTitle, setManualTitle, manualSport, setManualSport, manualDate, setManualDate, manualDurationMin, setManualDurationMin, manualDistanceKm, setManualDistanceKm, manualElevGain, setManualElevGain, manualAvgHr, setManualAvgHr };
}

interface Props {
  form: ReturnType<typeof useManualForm>;
  userId: string;
  onAdd: (activity: ActivityRecord, planned: PlannedSession | null) => void;
  onClose: () => void;
}

/** Journal : ajouter une séance sans fichier ni montre. */
export function ManualActivityDialog({ form, userId, onAdd, onClose }: Props) {
  const box = useModal();
  const { manualRpe, setManualRpe, planned, clear, manualTitle, setManualTitle, manualSport, setManualSport, manualDate, setManualDate, manualDurationMin, setManualDurationMin, manualDistanceKm, setManualDistanceKm, manualElevGain, setManualElevGain, manualAvgHr, setManualAvgHr } = form;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const durationSec = Math.max(60, manualDurationMin * 60);
    const distanceKm = Number(manualDistanceKm) || 0;
    const gainM = Number(manualElevGain) || 0;
    const avgSpeedKmh = Math.round((distanceKm / (durationSec / 3600)) * 10) / 10;
    const trainingLoad = estimatedLoad(durationSec, gainM);
    const newAct: ActivityRecord = {
      id: `act_manual_${Date.now()}`,
      userId,
      title: manualTitle.trim() || `Séance ${getSportById(manualSport).label}`,
      sport: manualSport,
      date: manualDate,
      durationSec,
      distanceKm,
      elevationGainM: gainM,
      elevationLossM: 0, // pas demandé : affiché « indisponible » (knownLoss)
      maxEleM: 0,
      minEleM: 0,
      avgSpeedKmh,
      avgHr: Number(manualAvgHr) || undefined,
      trainingLoad,
      rpe: Number(manualRpe) || undefined,
      source: 'manual',
      hash: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      points: [],
      splits: []
    };
    onAdd(newAct, planned);
    clear();
  };

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="manual-title" className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between">
          <h3 id="manual-title" className="text-base font-bold">{planned ? 'Séance faite sans montre' : 'Ajouter une séance manuelle'}</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-11 h-11 -mr-2 flex items-center justify-center">
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        {planned && <p className="text-sm text-slate-300">Corrige la durée si elle a changé. L’effort ressenti suffit pour compter cette séance dans ta charge.</p>}

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-slate-400">Titre</span>
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Ex: Footing endurance ou Renforcement"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-400">Sport</span>
              <select
                value={manualSport}
                onChange={(e) => setManualSport(e.target.value as SportId)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              >
                {Object.values(SPORTS_CATALOG).map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Date</span>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Durée (minutes)</span>
              <input
                type="number"
                min={5}
                value={manualDurationMin}
                onChange={(e) => setManualDurationMin(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Effort ressenti (1 à 10)</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                value={manualRpe}
                onChange={(e) => setManualRpe(e.target.value)}
                placeholder="Facultatif"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Distance (km)</span>
              <input
                type="number"
                step="0.1"
                min={0}
                value={manualDistanceKm}
                onChange={(e) => setManualDistanceKm(e.target.value)}
                placeholder="Facultatif"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Dénivelé + (m)</span>
              <input
                type="number"
                min={0}
                value={manualElevGain}
                onChange={(e) => setManualElevGain(e.target.value)}
                placeholder="Facultatif"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">FC Moyenne (bpm)</span>
              <input
                type="number"
                min={60}
                max={220}
                value={manualAvgHr}
                onChange={(e) => setManualAvgHr(e.target.value)}
                placeholder="Facultatif"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
          >
            Annuler
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
