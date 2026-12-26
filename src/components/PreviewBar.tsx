import { useBack } from '../lib/backStack';
import { THEME_LABEL, setPreview, setTheme, useLook, type Look } from '../lib/theme';

/** Aperçu d'une apparence : reste affichée pendant que l'on parcourt les écrans, jusqu'à « Appliquer » ou « Annuler ». */
export function PreviewBar({ onApply }: { onApply: (look: Look) => void }) {
  const { preview, theme, blocks } = useLook();
  useBack(preview, () => setPreview(null));
  if (!preview) return null;
  return (
    <div role="region" aria-label="Aperçu de l’apparence" className="fixed inset-x-3 z-40 bottom-[calc(var(--safe-bottom)+88px)] max-w-md mx-auto rounded-2xl bg-slate-900 border border-sky-500 shadow-2xl p-3 flex flex-wrap items-center gap-2">
      <p role="status" className="flex-1 min-w-[120px] text-sm"><span className="block text-slate-400">Aperçu, pas encore enregistré</span><span className="font-bold">{THEME_LABEL[theme].split(' (')[0]}</span></p>
      <button type="button" onClick={() => setPreview(null)} className="min-h-[48px] px-4 rounded-xl border border-slate-600 text-sm font-semibold">Annuler</button>
      <button type="button" onClick={() => { setTheme(theme, blocks); onApply({ theme, blocks }); }} className="min-h-[48px] px-4 rounded-xl bg-sky-500 text-slate-950 text-sm font-bold">Appliquer</button>
    </div>
  );
}
