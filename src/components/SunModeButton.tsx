import { useState } from 'react';
import { Sun } from 'lucide-react';
import { getTheme, toggleSunMode } from '../lib/theme';

/** Bascule « plein soleil » (contraste maximal) accessible depuis la carte, le guidage et l'enregistrement. */
export function SunModeButton({ className = '' }: { className?: string }) {
  const [on, setOn] = useState(() => getTheme() === 'soleil');
  return (
    <button type="button" aria-pressed={on} aria-label={on ? 'Quitter le mode plein soleil' : 'Mode plein soleil : contraste maximal'} onClick={() => setOn(toggleSunMode() === 'soleil')}
      className={`min-h-[48px] min-w-[48px] rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100 flex items-center justify-center backdrop-blur ${on ? 'ring-2 ring-emerald-400' : ''} ${className}`}>
      <Sun className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}
