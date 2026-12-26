import React, { useEffect, useRef, useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';
import { useBack, useModal } from '../lib/backStack';

// Panneau glissant depuis le bas (lot 4) : replié, à mi-hauteur ou plein écran. On le tire par la poignée ; une simple touche
// sur la poignée passe à la position suivante ; Échap ou la croix le ferment. Au-dessus de la barre du bas sauf en plein écran.
export type SheetSnap = 'replie' | 'moitie' | 'plein';
const ORDER: SheetSnap[] = ['replie', 'moitie', 'plein'];
export const snapHeight = (s: SheetSnap, vh: number) => (s === 'replie' ? 190 : s === 'moitie' ? Math.round(vh * 0.5) : vh);

/** Position la plus proche de la hauteur atteinte après un glissé (dy > 0 : vers le bas). */
export function snapAfterDrag(from: SheetSnap, dy: number, vh: number): SheetSnap {
  const h = snapHeight(from, vh) - dy;
  return ORDER.reduce((b, s) => (Math.abs(snapHeight(s, vh) - h) < Math.abs(snapHeight(b, vh) - h) ? s : b), from);
}

export function BottomSheet({ title, onClose, initial = 'moitie', children }: { title: string; onClose: () => void; initial?: SheetSnap; children: React.ReactNode }) {
  const [snap, setSnap] = useState<SheetSnap>(initial);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  useBack(true, onClose);
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  // Hauteur réelle de la barre du bas (elle inclut la zone de sécurité du téléphone) : le panneau se pose juste dessus
  const [navPx, setNavPx] = useState(64);
  useEffect(() => { const n = document.querySelector<HTMLElement>('[data-bottom-nav]'); if (n) setNavPx(n.offsetHeight); }, []);
  const full = snap === 'plein';
  const box = useModal<HTMLElement>(full); // à mi-hauteur, la carte derrière reste utilisable
  useEffect(() => { setSnap(initial); }, [title, initial]);

  const down = (e: PointerEvent<HTMLButtonElement>) => { start.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent<HTMLButtonElement>) => { if (start.current !== null) setDrag(e.clientY - start.current); };
  const up = () => {
    if (start.current === null) return;
    const dy = drag; start.current = null; setDrag(0);
    if (Math.abs(dy) < 6) setSnap(ORDER[(ORDER.indexOf(snap) + 1) % ORDER.length]); // simple touche : position suivante
    else if (snap === 'replie' && dy > 60) onClose(); // tiré vers le bas depuis la position repliée
    else setSnap(snapAfterDrag(snap, dy, vh - (full ? 0 : navPx)));
  };
  const height = Math.max(120, snapHeight(snap, vh - (full ? 0 : navPx)) - drag);

  return (
    <section ref={box} role="dialog" aria-modal={full} aria-label={title}
      className={`fixed inset-x-0 z-[60] bg-slate-900 border-t border-slate-700 shadow-2xl flex flex-col ${full ? 'top-0 bottom-0' : 'rounded-t-3xl'}`}
      style={full ? undefined : { bottom: navPx, height, transition: drag ? 'none' : 'height 0.2s ease' }}>
      <div className="flex items-center gap-2 px-3 pt-1">
        <button type="button" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          aria-label={snap === 'plein' ? 'Réduire le panneau' : 'Agrandir le panneau'}
          className="flex-1 min-h-[44px] flex items-center justify-center touch-none">
          <span aria-hidden="true" className="block w-12 h-1.5 rounded-full bg-slate-600" />
        </button>
        <button type="button" onClick={onClose} aria-label="Fermer le panneau" className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  );
}
