import type { AthleteProfile } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { formatNumber } from '../lib/format';

const ageOf = (birthYear?: number) => (birthYear && birthYear > 1900 ? new Date().getFullYear() - birthYear : null);

/** Résumé du profil : les repères qui servent aux zones et aux séances, et ce qu'il manque pour les activer. */
export function ProfileSummary({ profile }: { profile: AthleteProfile }) {
  const age = ageOf(profile.birthYear);
  const refs: { label: string; value?: number; unit: string; unlocks: string }[] = [
    { label: 'FC max', value: profile.maxHr, unit: 'bpm', unlocks: 'zones cardio et charge' },
    { label: 'VMA', value: profile.vmaKmh, unit: 'km/h', unlocks: 'allures cibles' },
    { label: 'FTP', value: profile.ftpWatts, unit: 'W', unlocks: 'puissances cibles vélo' }
  ];
  const missing = refs.filter((r) => !r.value);
  return (
    <section aria-label="Résumé du profil" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="w-12 h-12 rounded-full bg-sky-500 text-slate-950 font-display font-bold text-xl flex items-center justify-center">
          {(profile.fullName.trim()[0] || '?').toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="font-display font-bold text-lg">{profile.fullName.trim() || 'Nom non renseigné'}</div>
          <div className="text-xs text-slate-400">{getSportById(profile.primarySport).label}{age ? ` · ${age} ans` : ''}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {refs.map((r) => (
          <div key={r.label} className="rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
            <div className="text-xs text-slate-400">{r.label}</div>
            <div className={`font-display font-bold ${r.value ? 'text-base' : 'text-sm text-slate-500'}`}>{r.value ? `${formatNumber(r.value)} ${r.unit}` : 'à renseigner'}</div>
          </div>
        ))}
      </div>
      {missing.length > 0 && <p className="text-sm text-slate-400">À renseigner pour activer : {missing.map((m) => `${m.label} (${m.unlocks})`).join(', ')}.</p>}
    </section>
  );
}
