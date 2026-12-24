import { useEffect, useRef } from 'react';

// Pile de ce qui est ouvert (fenêtre, panneau, fiche) : le bouton Retour d'Android et la touche Échap ferment le dessus de la pile.
// Testé par src/tests/backStack.test.tsx.
const stack: (() => void)[] = [];

/** Tant que `active`, Retour et Échap appellent `close`. */
export function useBack(active: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!active) return;
    const f = () => latest.current();
    stack.push(f);
    return () => { stack.splice(stack.indexOf(f), 1); };
  }, [active]);
}

/** Ferme ce qui est au-dessus ; false si rien n'est ouvert. */
export function goBack(): boolean {
  const top = stack[stack.length - 1];
  top?.();
  return !!top;
}

if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) goBack(); });
