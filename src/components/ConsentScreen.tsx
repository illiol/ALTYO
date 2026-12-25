import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface Props {
  fullName: string;
  onAccept: () => void;
  onRefuse: () => void;
}

/** Consentement explicite (RGPD art. 9) demandé avant tout traitement des données de santé et de localisation. */
export const ConsentScreen: React.FC<Props> = ({ fullName, onAccept, onRefuse }) => {
  const [agreed, setAgreed] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-xl space-y-4 text-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          <h1 className="text-lg font-bold">Tes données, ton accord</h1>
        </div>
        <p className="text-slate-300">Bonjour {fullName}. Pour suivre ton entraînement, ALTYO utilise :</p>
        <ul className="list-disc pl-5 space-y-1 text-slate-300">
          <li>tes traces GPS (lieux de tes sorties) ;</li>
          <li>des données de santé : fréquence cardiaque, calories, état de forme et sommeil ;</li>
          <li>ton profil sportif (année de naissance si tu la donnes) et tes séances.</li>
        </ul>
        <p className="text-slate-400">
          Ces données restent sur ton téléphone, et sur le serveur ALTYO seulement si tu utilises un compte en ligne. Elles
          ne sont ni vendues ni utilisées pour de la publicité. Tu peux les exporter ou tout supprimer à tout moment depuis
          Moi › Paramètres.
        </p>
        <p className="text-slate-400">
          Coach IA, seulement si tu l’utilises : un résumé de tes séances, tes messages et la mémoire du coach partent vers Google
          Gemini, sans ton nom, ton e-mail ni tes traces GPS.
        </p>
        <button type="button" onClick={() => setShowPolicy((v) => !v)} className="text-emerald-400 underline">
          {showPolicy ? 'Masquer la politique de confidentialité' : 'Lire la politique de confidentialité complète'}
        </button>
        {showPolicy && (
          <iframe src="confidentialite.html" title="Politique de confidentialité" className="w-full h-80 rounded-xl bg-white" />
        )}
        <label className="flex items-start gap-2 text-slate-200">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
          <span>
            J’accepte qu’ALTYO traite mes données de santé et de localisation pour le suivi de mon entraînement, comme décrit
            dans la politique de confidentialité.
          </span>
        </label>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" onClick={onRefuse} className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300">
            Refuser
          </button>
          <button
            type="button"
            onClick={onAccept}
            disabled={!agreed}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold disabled:opacity-40"
          >
            Accepter et continuer
          </button>
        </div>
        <p className="text-sm text-slate-500">Sans ton accord, ALTYO ne peut pas fonctionner ; le Mode Démo reste disponible.</p>
      </div>
    </div>
  );
};
