import { useState, type ReactNode } from 'react';

/** Bouton « ? » qui déplie une explication courte. La zone de toucher fait 48 px ; l'explication se lit aussi au lecteur d'écran. */
export function HelpTip({ label, children, className = 'inline-block align-middle' }: { label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={className}>
      <button type="button" aria-label={`Expliquer : ${label}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="w-12 h-12 -my-3 inline-flex items-center justify-center">
        <span className="w-6 h-6 rounded-full border border-slate-600 text-xs text-slate-300 flex items-center justify-center">?</span>
      </button>
      {open && <span role="note" className="block col-span-2 text-xs text-slate-400 leading-relaxed font-normal pt-1">{children}</span>}
    </span>
  );
}
