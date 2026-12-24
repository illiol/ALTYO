import type { ReactNode } from 'react';

/** Rangée d'onglets fine (38 px à l'œil, 48 px sous le doigt), sur deux rangées si le texte agrandi du téléphone ne tient plus : fond translucide, bordure et texte cyan sur l'onglet actif. */
export function SegmentedTabs<T extends string | number>({ tabs, value, onChange, label, className = '' }: {
  tabs: readonly { id: T; label: ReactNode }[]; value: T; onChange: (id: NoInfer<T>) => void; label: string; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap min-h-[38px] p-[3px] gap-x-0.5 gap-y-3 rounded-xl bg-slate-900 border border-slate-800 ${className}`}>
      {tabs.map((t) => (
        <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => onChange(t.id)}
          className={`seg-tab flex-1 px-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap flex items-center justify-center transition ${
            value === t.id ? 'bg-sky-500/[0.14] border-sky-500 text-sky-400' : 'border-transparent text-slate-400 hover:text-slate-100'
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
