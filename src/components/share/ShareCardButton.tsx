import { lazy, Suspense, useState } from 'react';
import { Share2 } from 'lucide-react';
import type { ShareSource } from '../../lib/shareCard';
import type { PointOfInterest } from '../../lib/mapLayers';

const Modal = lazy(() => import('./ShareCardModal'));

/** Bouton « Partager la carte 3D » : le module (carte + export) ne se charge qu'au premier toucher. */
export function ShareCardButton({ source, pois, className }: { source: ShareSource | null; pois: PointOfInterest[]; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={!source} onClick={() => setOpen(true)} className={className ?? 'inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-slate-800 border border-slate-600 text-slate-100 text-xs font-semibold disabled:opacity-40'}>
        <Share2 className="w-4 h-4" aria-hidden="true" /> Partager la carte 3D
      </button>
      {open && source && <Suspense fallback={null}><Modal source={source} pois={pois} onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
