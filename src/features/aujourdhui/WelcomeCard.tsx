import { ChevronRight, Flag, HeartPulse, RotateCcw, Upload } from 'lucide-react';

export type Aim = 'course' | 'forme' | 'reprise';
const AIMS: [Aim, string, string, typeof Flag][] = [
  ['course', 'Une course', 'Distance, dénivelé et date : ton programme remonte depuis le jour J.', Flag],
  ['forme', 'Rester en forme', 'Quelques séances par semaine, sur tes créneaux.', HeartPulse],
  ['reprise', 'Reprendre en douceur', 'Après une coupure : on repart bas, on monte lentement.', RotateCcw]
];

/** Aujourd'hui, compte neuf : une question et un premier pas, au lieu de compteurs à zéro. */
export function WelcomeCard({ firstName, onAim, onImport, onLater }: { firstName: string; onAim: (aim: Aim) => void; onImport: () => void; onLater: () => void }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm text-slate-400">Bienvenue {firstName}</p>
        <h1 className="text-2xl font-bold leading-tight">Que prépares-tu ?</h1>
      </div>
      {AIMS.map(([id, title, text, Icon]) => (
        <button key={id} type="button" onClick={() => onAim(id)} className="w-full min-h-[64px] rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center gap-3.5 text-left">
          <Icon className="w-6 h-6 shrink-0 text-sky-300" aria-hidden="true" />
          <span className="flex-1 min-w-0"><span className="block text-base font-bold">{title}</span><span className="block text-sm text-slate-400">{text}</span></span>
          <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
      ))}
      <section aria-label="Importer mon historique" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div>
          <h2 className="text-base font-semibold">Tu as déjà des sorties ?</h2>
          <p className="text-sm text-slate-400">Importe tes fichiers GPX, TCX ou FIT : ton programme partira de ton vrai niveau.</p>
        </div>
        <button type="button" onClick={onImport} className="w-full min-h-[48px] rounded-xl border border-slate-700 text-sm font-semibold text-slate-200 flex items-center justify-center gap-2"><Upload className="w-4 h-4" aria-hidden="true" /> Importer mon historique</button>
      </section>
      <button type="button" onClick={onLater} className="w-full min-h-[48px] text-sm text-slate-300 underline underline-offset-4">Plus tard, je regarde d’abord</button>
    </div>
  );
}
