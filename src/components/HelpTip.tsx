import { useState, type ReactNode } from 'react';

/** Bouton « ? » qui déplie une explication courte. La zone de toucher fait 44 px ; l'explication se lit aussi au lecteur d'écran. */
export function HelpTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-block align-middle">
      <button type="button" aria-label={`Expliquer : ${label}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="w-11 h-11 -my-3 inline-flex items-center justify-center">
        <span className="w-6 h-6 rounded-full border border-slate-600 text-[11px] text-slate-300 flex items-center justify-center">?</span>
      </button>
      {open && <span role="note" className="block text-[11px] text-slate-400 leading-relaxed font-normal pt-1">{children}</span>}
    </span>
  );
}
