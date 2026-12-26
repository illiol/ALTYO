import { useBack } from '../lib/backStack';

/** Fin de sortie : un appui de trop (gants, pluie) n'arrête rien, il faut répondre. « Continuer » prend la place du bouton touché. */
export function FinishChoice({ onFinish, onContinue }: { onFinish: () => void; onContinue: () => void }) {
  useBack(true, onContinue);
  const b = 'min-h-[60px] px-2 rounded-xl text-base font-bold leading-tight';
  return (
    <div role="group" aria-label="Terminer la sortie ?" className="w-full space-y-2">
      <p role="status" className="text-sm text-slate-200">Terminer la sortie ? Rien n’est arrêté pour l’instant.</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={onFinish} className={`${b} border border-sky-500 text-sky-300`}>Terminer et enregistrer</button>
        <button type="button" onClick={onContinue} className={`${b} bg-emerald-500 text-slate-950`}>Continuer la sortie</button>
      </div>
    </div>
  );
}
