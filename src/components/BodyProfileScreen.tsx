import React, { useState } from 'react';
import { UserRound } from 'lucide-react';
import { parseBody, type BodyFields } from '../lib/bodyProfile';

interface Props {
  firstName: string;
  onDone: (fields: BodyFields | null) => void; // null : l'utilisateur passe
}

/** Quatre questions simples, toutes facultatives, posées une seule fois après le consentement. */
export const BodyProfileScreen: React.FC<Props> = ({ firstName, onDone }) => {
  const [v, setV] = useState({ birthYear: '', weightKg: '', heightCm: '', gender: '' });
  const [error, setError] = useState('');
  const field = 'w-full px-3 py-3 rounded-xl bg-slate-950 border border-slate-800 text-base';
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseBody(v);
    if (r.ok === false) return setError(r.error);
    onDone(r.value);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4">
      <form onSubmit={submit} className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 text-sm">
        <div className="flex items-center gap-2">
          <UserRound className="w-6 h-6 text-emerald-400" />
          <h1 className="text-lg font-bold">Faisons connaissance{firstName ? `, ${firstName}` : ''}</h1>
        </div>
        <p className="text-slate-400">
          Quatre questions pour adapter vos repères. Tout est facultatif, vous pouvez passer et compléter plus tard dans Profil › Mon Profil.
          Ces informations restent sur ce téléphone : elles ne sont envoyées ni au serveur ni à l’IA.
        </p>
        <label className="block space-y-1">
          <span className="text-slate-300">Année de naissance <span className="text-slate-500">(pour estimer votre fréquence cardiaque maximale)</span></span>
          <input inputMode="numeric" value={v.birthYear} onChange={set('birthYear')} placeholder="1985" className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-slate-300">Poids (kg)</span>
            <input inputMode="decimal" value={v.weightKg} onChange={set('weightKg')} placeholder="72" className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-300">Taille (cm)</span>
            <input inputMode="numeric" value={v.heightCm} onChange={set('heightCm')} placeholder="178" className={field} />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-slate-300">Genre</span>
          <select value={v.gender} onChange={set('gender')} className={field}>
            <option value="">Je préfère ne pas le dire</option>
            <option value="femme">Femme</option>
            <option value="homme">Homme</option>
            <option value="autre">Autre</option>
          </select>
        </label>
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="flex gap-3">
          <button type="submit" className="flex-1 px-4 py-3 rounded-xl bg-emerald-500 text-slate-950 font-semibold">Enregistrer</button>
          <button type="button" onClick={() => onDone(null)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300">Passer</button>
        </div>
      </form>
    </div>
  );
};
