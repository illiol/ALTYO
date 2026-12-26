import { useState } from 'react';
import { toIso } from '../../domain/planCalendar';
import { useBack, useModal } from '../../lib/backStack';
import { hasNoDate, withDate } from '../../lib/gpxParser';
import { activityTitle, fullDate, kmText } from '../../lib/journal';
import type { ActivityRecord } from '../../types/altyo';

const field = 'min-h-[44px] px-3 rounded-xl bg-slate-950 border border-slate-600 text-sm text-slate-100';

/** Import d'un fichier sans date ni heures : on demande le jour, on ne le suppose pas. `onRoute` renvoie une erreur à afficher, ou rien. */
export function UndatedImport({ activity: a, twinDate, left, onSave, onRoute, onSkip }: {
  activity: ActivityRecord; twinDate?: string; left: number; onSave: (dated: ActivityRecord) => void; onRoute: () => string | undefined; onSkip: () => void;
}) {
  const [day, setDay] = useState('');
  const [error, setError] = useState('');
  useBack(true, onSkip);
  const box = useModal();
  return (
    <div ref={box} className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form role="dialog" aria-modal="true" aria-labelledby="undated-title" onSubmit={(e) => { e.preventDefault(); if (day) onSave(withDate(a, day)); }}
        className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 text-sm">
        <h2 id="undated-title" className="text-base font-bold">Quel jour as-tu fait cette sortie ?</h2>
        <p className="text-slate-300 nom">« {activityTitle(a)} » ({kmText(a.distanceKm) ?? 'sans distance'}) : son fichier ne contient ni date ni heures.</p>
        {twinDate && <p className="text-amber-300">La même trace est déjà dans ton journal, au {fullDate(twinDate)}.</p>}
        <label className="block space-y-1"><span className="text-slate-300">Date de la sortie</span>
          <input type="date" required max={toIso()} value={day} onChange={(e) => setDay(e.target.value)} className={`${field} w-full`} />
        </label>
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="grid gap-2">
          <button type="submit" disabled={!day} className="min-h-[48px] rounded-xl bg-sky-500 text-slate-950 font-semibold disabled:opacity-40">Ajouter à mon journal</button>
          <button type="button" onClick={() => setError(onRoute() ?? '')} className="min-h-[44px] rounded-xl border border-slate-600 text-slate-200 font-semibold">C’est un parcours à suivre</button>
          <button type="button" onClick={onSkip} className="min-h-[44px] text-slate-400 underline underline-offset-2">Ne pas importer</button>
        </div>
        {left > 0 && <p className="text-slate-400">{left > 1 ? `Encore ${left} fichiers sans date après celui-ci.` : 'Encore un fichier sans date après celui-ci.'}</p>}
      </form>
    </div>
  );
}

/** Journal : sorties datées du jour de leur import par une ancienne version. Rien ne change sans l'accord de l'utilisateur. */
export function UndatedOutings({ activities, onFix }: { activities: ActivityRecord[]; onFix: (fixed: ActivityRecord[]) => void }) {
  const [days, setDays] = useState<Record<string, string>>({});
  const list = activities.filter(hasNoDate);
  if (!list.length) return null;
  const many = list.length > 1, changed = list.some((a) => days[a.id] && days[a.id] !== a.date.slice(0, 10));
  return (
    <section aria-label="Dates à vérifier" className="rounded-2xl bg-slate-900 border border-amber-500/40 p-4 space-y-3 text-sm">
      <h2 className="font-semibold text-amber-300">{many ? `${list.length} sorties sont datées du jour de leur import` : 'Une sortie est datée du jour de son import'}</h2>
      <p className="text-slate-300">{many ? 'Leurs fichiers ne contenaient' : 'Son fichier ne contenait'} pas de date. Corrige-la si besoin : elle compte dans ta semaine et tes défis.</p>
      <ul className="space-y-2 max-h-72 overflow-y-auto overscroll-contain">
        {list.map((a) => (
          <li key={a.id}><label className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
            <span className="nom">{activityTitle(a)} · {kmText(a.distanceKm) ?? 'sans distance'}</span>
            <input type="date" max={toIso()} value={days[a.id] ?? a.date.slice(0, 10)} onChange={(e) => setDays((d) => ({ ...d, [a.id]: e.target.value }))} className={field} />
          </label></li>
        ))}
      </ul>
      {/* l'empreinte reste : c'est elle qui relie la sortie à sa copie en ligne */}
      <button type="button" onClick={() => onFix(list.map((a) => ({ ...a, date: days[a.id] || a.date, dateGiven: true })))} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 font-semibold">
        {changed ? 'Enregistrer ces dates' : many ? 'Ces dates sont bonnes' : 'Cette date est bonne'}
      </button>
    </section>
  );
}
