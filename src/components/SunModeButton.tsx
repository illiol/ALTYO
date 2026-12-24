import { useState } from 'react';
import { Sun } from 'lucide-react';
import { getTheme, toggleSunMode } from '../lib/theme';

/** Bascule « plein soleil » (contraste maximal) accessible depuis la carte, le guidage et l'enregistrement. */
export function SunModeButton({ className = '' }: { className?: string }) {
  const [on, setOn] = useState(() => getTheme() === 'soleil');
  return (
    <button type="button" aria-pressed={on} aria-label={on ? 'Quitter le mode plein soleil' : 'Mode plein soleil : contraste maximal'} onClick={() => setOn(toggleSunMode() === 'soleil')}
      className={`min-h-[48px] min-w-[48px] rounded-full bg-[var(--bg-map-btn)] border border-white/20 text-white flex items-center justify-center ${on ? 'ring-2 ring-sky-500' : ''} ${className}`}>
      <Sun className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}
