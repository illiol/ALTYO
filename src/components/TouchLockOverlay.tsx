import { useRef, useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { useBack, useModal } from '../lib/backStack';

const HOLD_MS = 1200;

/** Écran verrouillé (pluie, gants, poche) : affiche l'essentiel et ne se rouvre que par un appui long. */
export function TouchLockOverlay({ children, onUnlock }: { children: ReactNode; onUnlock: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const box = useModal();
  useBack(true, () => { /* écran verrouillé : Retour ne fait rien, seul l'appui long rouvre */ });
  const start = () => { setHolding(true); timer.current = window.setTimeout(() => { setHolding(false); onUnlock(); }, HOLD_MS); };
  const end = () => { window.clearTimeout(timer.current); setHolding(false); };
  return (
    <div ref={box} className="absolute inset-0 z-[110] bg-black/80 flex flex-col items-center justify-center gap-4 touch-none select-none text-white" role="dialog" aria-modal="true" aria-label="Écran verrouillé" onPointerDown={(e) => e.stopPropagation()}>
      <Lock className="w-10 h-10 text-slate-300" aria-hidden="true" />
      {children}
      <button type="button" onPointerDown={start} onPointerUp={end} onPointerLeave={end} onPointerCancel={end} onKeyDown={(e) => { if (e.key === 'Enter') onUnlock(); }}
        className="relative overflow-hidden min-h-[56px] px-6 rounded-2xl border border-slate-400 text-base font-semibold">
        <span className="relative z-10">Maintenir 1 s pour déverrouiller</span>
        <span className="absolute inset-y-0 left-0 bg-sky-500/50" style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${HOLD_MS}ms linear` : 'none' }} />
      </button>
    </div>
  );
}
