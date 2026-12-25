import React, { useState } from 'react';
import { UserRound } from 'lucide-react';
import { parseRef, refPatch, type RefField } from '../lib/profileRefs';
import type { AthleteProfile } from '../types/altyo';

interface Props {
  firstName: string;
  notice?: string;
  onRestore: (files: FileList | null) => void; // sauvegarde ALTYO : retrouve réglages et sorties
  onDone: (fields: Partial<AthleteProfile> | null) => void; // null : l'utilisateur passe
}

const QUESTIONS = [
  { field: 'birthYear', label: 'Année de naissance', why: 'pour estimer ta fréquence cardiaque maximale' },
  { field: 'weeklyHoursTarget', label: 'Heures d’entraînement visées par semaine', why: 'pour suivre ta semaine sur l’accueil' }
] as const;

/** Deux questions facultatives, posées une seule fois après le consentement. */
export const BodyProfileScreen: React.FC<Props> = ({ firstName, notice, onRestore, onDone }) => {
  const [v, setV] = useState<Partial<Record<RefField, string>>>({});
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = QUESTIONS.map((q) => ({ field: q.field, ...parseRef(q.field, v[q.field] ?? '') }));
    const bad = parsed.find((r) => r.error);
    if (bad) return setError(bad.error!);
    onDone(Object.assign({}, ...parsed.filter((r) => r.value !== undefined).map((r) => refPatch(r.field, r.value))));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4">
      <form onSubmit={submit} className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 text-sm">
        <div className="flex items-center gap-2">
          <UserRound className="w-6 h-6 text-emerald-400" />
          <h1 className="text-lg font-bold">Faisons connaissance{firstName ? `, ${firstName}` : ''}</h1>
        </div>
        <p className="text-slate-400">Deux questions facultatives. Tu peux passer et compléter plus tard dans Moi › Profil.</p>
        {QUESTIONS.map((q) => (
          <label key={q.field} className="block space-y-1">
            <span className="text-slate-300">{q.label} <span className="text-slate-500">({q.why})</span></span>
            <input inputMode={q.field === 'birthYear' ? 'numeric' : 'decimal'} value={v[q.field] ?? ''} onChange={(e) => setV((p) => ({ ...p, [q.field]: e.target.value }))}
              className="w-full px-3 py-3 rounded-xl bg-slate-950 border border-slate-800 text-base" />
          </label>
        ))}
        {notice && <p role="status" className="text-amber-300">{notice}</p>}
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <div className="flex gap-3">
          <button type="submit" className="flex-1 px-4 py-3 rounded-xl bg-emerald-500 text-slate-950 font-semibold">Enregistrer</button>
          <button type="button" onClick={() => onDone(null)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300">Passer</button>
        </div>
        <label className="flex items-center justify-center min-h-[44px] text-sky-300 underline underline-offset-2 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-sky-400">
          J’ai une sauvegarde ALTYO : tout retrouver
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { onRestore(e.target.files); e.target.value = ''; }} />
        </label>
      </form>
    </div>
  );
};
