import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Petite flèche au bord de l'écran tant que rien n'a défilé : il y a encore des fonctions sous la carte. */
export function ScrollCue() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const look = () => setShow(window.scrollY < 60 && document.documentElement.scrollHeight - window.innerHeight > 160);
    look();
    const size = new ResizeObserver(look);
    size.observe(document.body);
    window.addEventListener('scroll', look, { passive: true });
    return () => { size.disconnect(); window.removeEventListener('scroll', look); };
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label="Voir la suite, sous la carte"
      onClick={() => window.scrollBy({ top: window.innerHeight * 0.6, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
      className="fixed right-1 bottom-[calc(var(--safe-bottom)+64px)] [:root[data-template]_&]:bottom-[calc(var(--safe-bottom)+84px)] z-20 w-11 h-11 flex items-center justify-center">
      <span className="w-7 h-7 rounded-full bg-slate-900 border border-sky-500/60 text-sky-300 flex items-center justify-center motion-safe:animate-bounce"><ChevronDown className="w-4 h-4" aria-hidden="true" /></span>
    </button>
  );
}
