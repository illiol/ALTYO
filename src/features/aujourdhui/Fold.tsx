import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';

/** Aujourd'hui : une ligne avec son chiffre clé, le détail au toucher. Le contenu n'est calculé qu'une fois ouvert. */
export function Fold({ id, title, value, children }: { id?: string; title: ReactNode; value?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details id={id} onToggle={(e) => setOpen(e.currentTarget.open)} className="group scroll-mt-24">
      <summary className="min-h-[52px] flex items-center gap-2 cursor-pointer list-none text-sm">
        <span className="font-semibold min-w-0">{title}</span>
        <span className="ml-auto shrink-0 max-w-[62%] text-right text-slate-400 tabular-nums">{value}</span>
        <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 transition motion-reduce:transition-none group-open:rotate-90" aria-hidden="true" />
      </summary>
      {open && <div className="pli pb-4 space-y-4">{children}</div>}
    </details>
  );
}
