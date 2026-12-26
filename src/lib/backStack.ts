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

/**
 * À poser sur chaque fenêtre qui couvre l'écran : tant qu'elle est ouverte, le reste de la page est inerte (TalkBack, clavier et doigt ne
 * l'atteignent plus). Le curseur de lecture entre dans la fenêtre, puis revient où il était. Testé par src/tests/backStack.test.tsx.
 */
export function useModal<T extends HTMLElement = HTMLDivElement>(active = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const from = document.activeElement as HTMLElement | null;
    const hidden: Element[] = [];
    for (let n: Element = el; n.parentElement && n !== document.body; n = n.parentElement) {
      n.removeAttribute('inert'); // ouverte par-dessus une autre fenêtre : la dernière reste utilisable
      for (const other of n.parentElement.children) if (other !== n && !other.hasAttribute('inert')) { other.setAttribute('inert', ''); hidden.push(other); }
    }
    if (!el.contains(from)) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
    return () => { hidden.forEach((x) => x.removeAttribute('inert')); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, [active]);
  return ref;
}

/** Ferme ce qui est au-dessus ; false si rien n'est ouvert. */
export function goBack(): boolean {
  const top = stack[stack.length - 1];
  top?.();
  return !!top;
}

if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) goBack(); });
