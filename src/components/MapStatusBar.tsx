import type { Chip, Tone } from '../lib/mapStatus';

const DOT: Record<Tone, string> = { ok: 'bg-emerald-400', warn: 'bg-amber-400', bad: 'bg-rose-500', info: 'bg-sky-400' };

/** Barre d'état des écrans carte : une ligne de pastilles (GPS, réseau, carte hors ligne, fond), lisible d'un coup d'œil. */
export function MapStatusBar({ chips, className = '' }: { chips: Chip[]; className?: string }) {
  if (!chips.length) return null;
  return (
    <div role="status" aria-live="polite" className={`flex flex-wrap gap-1.5 ${className}`}>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/90 border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-100 backdrop-blur">
          <span className={`w-2 h-2 rounded-full ${DOT[c.tone]}`} aria-hidden="true" />
          {c.text}
        </span>
      ))}
    </div>
  );
}
