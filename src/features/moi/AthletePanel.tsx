import type { ReactNode } from 'react';
import { GearPanel } from '../../components/GearPanel';
import { ProfileSummary } from '../../components/ProfileSummary';
import { SPORTS_CATALOG } from '../../data/sportsCatalog';
import type { HomeVersion } from '../../domain/homeSummary';
import { estimatedMaxHr, refPatch, type RefField } from '../../lib/profileRefs';
import type { HrRef } from '../../domain/loadEngine';
import { useBlock } from '../../lib/theme';
import { Attente, Dossard } from '../templates';
import { RefInput } from './RefInput';
import type { GearItem } from '../../lib/gear';
import type { ActivityRecord, AthleteProfile, SportId } from '../../types/altyo';

interface Props {
  profile: AthleteProfile;
  homeVersion: HomeVersion;
  gear: GearItem[];
  activities: ActivityRecord[];
  hrRef?: HrRef;
  race?: { title: string; deadline: string };
  onProfile: (patch: Partial<AthleteProfile>) => void;
  onHomeVersion: (version: HomeVersion) => void;
  onGear: (gear: GearItem[]) => void;
  synced: boolean | null; // null : compte local, rien à envoyer
}

/** Moi › Profil : identité, sport, repères physiologiques et matériel. */
export function AthletePanel({ profile, homeVersion, gear, activities, hrRef, race, onProfile, onHomeVersion, onGear, synced }: Props) {
  const ref = (field: RefField, hint?: ReactNode) => (
    <RefInput field={field} hint={hint} value={field === 'weeklyHoursTarget' && !profile.weeklyHoursSet ? undefined : profile[field]} onChange={(v) => onProfile(refPatch(field, v))} />
  );
  const kind = useBlock('profil');
  const estimated = estimatedMaxHr(profile.birthYear);
  const unused = profile.weightKg || profile.heightCm || profile.gender;
  return (
    <>
    {kind === 'dossard' ? <Attente h={420}><Dossard profile={profile} hrRef={hrRef} race={race} track={activities.find((a) => a.points.length > 1)?.points} /></Attente> : <ProfileSummary profile={profile} />}
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs">
      <div>
        <h2 className="text-base font-bold">Mes repères</h2>
        <p role="status" className="text-slate-400">
          {synced === null ? 'Enregistré automatiquement sur ce téléphone.' : synced ? 'Enregistré automatiquement, sur ce téléphone et dans ton compte.' : 'Enregistré sur ce téléphone. Envoi à ton compte dès que possible.'}
        </p>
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
        {ref('birthYear')}
        </div>
        {unused && (
          <p className="text-slate-400">
            Ton poids, ta taille ou ton genre, saisis auparavant, ne servent à aucun calcul : ALTYO ne les demande plus.{' '}
            <button type="button" onClick={() => { if (window.confirm('Effacer de ce téléphone le poids, la taille et le genre déjà saisis ?')) onProfile({ weightKg: undefined, heightCm: undefined, gender: undefined }); }} className="min-h-[44px] text-sky-300 underline">Les effacer</button>
          </p>
        )}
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
        {ref('weeklyHoursTarget', 'Facultatif. L’accueil compare ta semaine à cet objectif ; sans valeur, il n’affiche aucun objectif.')}
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-xs uppercase tracking-wider text-slate-400 mb-1">Repères physiologiques</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ref('maxHr', estimated && `Estimation d’après ton âge (220 − âge) : ${estimated} bpm. Préfère ta valeur mesurée.`)}
        {ref('restingHr')}
        {ref('vmaKmh', 'Tu peux la calculer dans Plan › Séances types.')}
        {ref('ftpWatts')}
        </div>
      </fieldset>
    </div>
    <GearPanel
      gear={gear}
      activities={activities}
      onChange={onGear}
    />
    </>
  );
}
