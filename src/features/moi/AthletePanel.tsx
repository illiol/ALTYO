import { LogOut, Shield, Trash2 } from 'lucide-react';
import { GearPanel } from '../../components/GearPanel';
import { ProfileSummary } from '../../components/ProfileSummary';
import { SPORTS_CATALOG } from '../../data/sportsCatalog';
import type { HomeVersion } from '../../domain/homeSummary';
import { estimatedMaxHr } from '../../lib/bodyProfile';
import type { GearItem } from '../../lib/gear';
import type { ActivityRecord, AthleteProfile, SportId } from '../../types/altyo';

interface Props {
  profile: AthleteProfile;
  homeVersion: HomeVersion;
  gear: GearItem[];
  activities: ActivityRecord[];
  onProfile: (patch: Partial<AthleteProfile>) => void;
  onHomeVersion: (version: HomeVersion) => void;
  onGear: (gear: GearItem[]) => void;
  onSave: () => void;
  onPrivacy: () => void;
  onLogout: () => void;
  onDelete: () => void;
}

/** Moi › Profil : identité, sport, repères physiologiques, compte et matériel. */
export function AthletePanel({ profile, homeVersion, gear, activities, onProfile, onHomeVersion, onGear, onSave, onPrivacy, onLogout, onDelete }: Props) {
  return (
    <>
    <ProfileSummary profile={profile} />
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Paramètres physiologiques & préférences</h2>
        <button
          type="button"
          onClick={onSave}
          className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
        >
          Sauvegarder
        </button>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Identité</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1">
          <span className="text-slate-400">Nom affiché</span>
          <input
            type="text"
            value={profile.fullName}
            onChange={(e) => onProfile({ fullName: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Année de naissance</span>
          {/* defaultValue sur ces trois champs : seule une valeur plausible est gardée, sans effacer la saisie en cours */}
          <input inputMode="numeric" defaultValue={profile.birthYear ?? ''} placeholder="1985" onChange={(e) => { const n = Number(e.target.value); onProfile({ birthYear: Number.isInteger(n) && n > 1900 && n < new Date().getFullYear() - 9 ? n : undefined }); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
          {estimatedMaxHr(profile.birthYear) && <span className="text-xs text-slate-500">FC max indicative (220 − âge) : {estimatedMaxHr(profile.birthYear)} bpm. Saisis ta valeur mesurée si tu la connais.</span>}
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Genre</span>
          <select value={profile.gender ?? ''} onChange={(e) => { const g = e.target.value; onProfile({ gender: g === 'femme' || g === 'homme' || g === 'autre' ? g : undefined }); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <option value="">Non renseigné</option>
            <option value="femme">Femme</option>
            <option value="homme">Homme</option>
            <option value="autre">Autre</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Taille (cm)</span>
          <input inputMode="numeric" defaultValue={profile.heightCm ?? ''} placeholder="178" onChange={(e) => { const n = Number(e.target.value); onProfile({ heightCm: n >= 120 && n <= 230 ? Math.round(n) : undefined }); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Poids (kg)</span>
          <input inputMode="decimal" defaultValue={String(profile.weightKg ?? '').replace('.', ',')} placeholder="72" onChange={(e) => { const n = Number(e.target.value.replace(',', '.')); onProfile({ weightKg: n >= 30 && n <= 250 ? n : undefined }); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
        </label>
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Sport et accueil</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1">
          <span className="text-slate-400">Sport principal</span>
          <select
            value={profile.primarySport}
            onChange={(e) => onProfile({ primarySport: e.target.value as SportId })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          >
            {Object.values(SPORTS_CATALOG).map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">Accueil : phrase du jour</span>
          <select value={homeVersion} onChange={(e) => { onHomeVersion(e.target.value === 'coach' ? 'coach' : 'neutre'); }} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <option value="neutre">Sobre</option>
            <option value="coach">Avec le ton de mon coach</option>
          </select>
        </label>
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Repères physiologiques</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1">
          <span className="text-slate-400">FC Max (bpm)</span>
          <input
            type="number"
            value={profile.maxHr || ''}
            placeholder="188"
            onChange={(e) => onProfile({ maxHr: Number(e.target.value) || undefined })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">FC Repos (bpm)</span>
          <input
            type="number"
            value={profile.restingHr || ''}
            placeholder="50"
            onChange={(e) => onProfile({ restingHr: Number(e.target.value) || undefined })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">VMA (km/h)</span>
          <input
            type="number"
            step="0.1"
            value={profile.vmaKmh || ''}
            placeholder="16.5"
            onChange={(e) => onProfile({ vmaKmh: Number(e.target.value) || undefined })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-400">FTP Cyclisme (Watts)</span>
          <input
            type="number"
            value={profile.ftpWatts || ''}
            placeholder="260"
            onChange={(e) => onProfile({ ftpWatts: Number(e.target.value) || undefined })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        </div>
      </fieldset>

      <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrivacy}
          className="text-slate-400 hover:text-white flex items-center gap-1.5"
        >
          <Shield className="w-4 h-4 text-emerald-400" /> Politique de confidentialité & RGPD
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold flex items-center gap-1.5"
        >
          <LogOut className="w-4 h-4" /> Changer de compte / Déconnexion
        </button>
        {!profile.isDemo && (
          <button
            type="button"
            onClick={onDelete}
            className="px-4 py-2 rounded-xl text-rose-400 underline flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" /> Supprimer mon compte et mes données
          </button>
        )}
      </div>
    </div>
    <GearPanel
      gear={gear}
      activities={activities}
      onChange={onGear}
    />
    </>
  );
}
