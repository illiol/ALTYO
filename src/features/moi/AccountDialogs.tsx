import { X } from 'lucide-react';
import { useModal } from '../../lib/backStack';

interface DeleteProps {
  online: boolean; // compte en ligne : le serveur est effacé aussi
  confirm: string;
  onConfirm: (text: string) => void;
  status: string;
  onOpenBackup: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Suppression du compte (RGPD : droit à l'effacement). */
export function DeleteAccountDialog({ online, confirm, onConfirm, status, onOpenBackup, onDelete, onClose }: DeleteProps) {
  const box = useModal();
  return (
    <div ref={box} className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-rose-500/40 p-5 space-y-3 text-sm text-slate-300">
        <h3 id="delete-title" className="text-base font-bold text-white">Supprimer mon compte et mes données</h3>
        <p>Seront effacés définitivement, sans retour possible :</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>sur ce téléphone : profil, séances, traces GPS, plans, courses, défis, bien-être, enregistrement en cours ;</li>
          {online && <li>sur le serveur ALTYO : ton compte en ligne et toutes ses données ; l’accès Strava est révoqué ;</li>}
        </ul>
        <p className="text-slate-400">
          Pense à{' '}
          <button type="button" onClick={onOpenBackup} className="underline underline-offset-2 text-slate-200">
            exporter une sauvegarde JSON
          </button>{' '}avant. Les données que tes montres ont écrites dans
          Santé Connect ne sont pas touchées ; l’autorisation se retire dans Santé Connect › Autorisations des applis › ALTYO.
        </p>
        <label className="block">
          Tape <strong>SUPPRIMER</strong> pour confirmer
          <input
            type="text"
            value={confirm}
            onChange={(e) => onConfirm(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700"
          />
        </label>
        {status && <p role="status" className="text-amber-300">{status}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={confirm.trim() !== 'SUPPRIMER'}
            className="px-4 py-2 rounded-xl bg-rose-500 text-white font-semibold disabled:opacity-40"
          >
            Supprimer définitivement
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyDialog({ onClose }: { onClose: () => void }) {
  const box = useModal();
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="privacy-title" className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-3 text-xs text-slate-300">
        <div className="flex items-center justify-between">
          <h3 id="privacy-title" className="text-base font-bold text-white">Politique de confidentialité ALTYO</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-11 h-11 -mr-2 flex items-center justify-center">
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>
        <p>
          Tes données GPS, physiologiques et de planification restent strictement isolées par compte utilisateur.
          En mode hors-ligne, tout est stocké localement sur ton appareil et exportable à tout moment au format JSON.
        </p>
        <p>
          Aucune donnée de santé ou de localisation n’est revendue ni partagée avec des tiers publicitaires.
        </p>
        <iframe src="confidentialite.html" title="Politique de confidentialité" className="w-full h-80 rounded-xl bg-white" />
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
