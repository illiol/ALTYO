import { pluriel } from '../lib/pluriel';
import { useEffect, useState, type ReactNode } from 'react';
import { LogOut, Shield, Trash2 } from 'lucide-react';
import { AppearancePanel } from './AppearancePanel';
import { clearAnalyses, setAutoAnalysis, useAutoAnalysis } from '../lib/analysisStore';
import { supabase } from '../lib/supabase';
import { canSyncCloud, useCloudState } from '../sync/cloudSync';
import { testGemini } from '../lib/cloudServices';
import type { AthleteProfile } from '../types/altyo';
import { formatNumber } from '../lib/format';
import { errorText } from '../lib/errorText';

/** Ce qui empêche la connexion Google ou le coach IA, en clair : à lire avant de chercher plus loin. */
function Diagnostic({ profile, card }: { profile: AthleteProfile; card: string }) {
  const [session, setSession] = useState<'…' | 'active' | 'absente'>('…');
  const [test, setTest] = useState<{ busy?: boolean; ok?: string; error?: string }>({});
  const online = canSyncCloud(profile);
  useEffect(() => {
    if (!supabase || !online) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session ? 'active' : 'absente')).catch(() => setSession('absente'));
  }, [online]);
  const rows: [string, string, boolean][] = [
    ['Version', __VERSION__, true],
    ['Compte', profile.isDemo ? 'démo' : online ? 'en ligne' : 'local, sur ce téléphone uniquement : connexion Google et coach IA indisponibles', online],
    ...(online ? [['Session', session === 'absente' ? 'absente : reconnecte-toi' : session, session !== 'absente'] as [string, string, boolean]] : [])
  ];
  const run = async () => {
    setTest({ busy: true });
    try { const { ms } = await testGemini(); setTest({ ok: `Coach IA opérationnel (réponse en ${formatNumber(ms / 1000, 1, 1)} s)` }); }
    catch (e: any) { setTest({ error: errorText(e) }); }
  };
  return (
    <details className={card}>
      <summary className="cursor-pointer text-base font-bold">Diagnostic</summary>
      <dl className="space-y-2">
        {rows.map(([k, v, ok]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-32 shrink-0 text-slate-400">{k}</dt>
            <dd className={ok ? 'text-emerald-300' : 'text-amber-300'}>{v}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={run} disabled={!online || test.busy}
        className="min-h-[44px] px-4 rounded-xl border border-sky-500/40 text-sky-300 font-semibold disabled:opacity-40">
        {test.busy ? 'Test en cours…' : 'Tester le coach IA'}
      </button>
      {test.ok && <p role="status" className="text-emerald-300">{test.ok}</p>}
      {test.error && <p role="alert" className="text-rose-300">{test.error}</p>}
      <p className="text-slate-400">Le test envoie une seule question minimale à Gemini, sans aucune donnée personnelle.</p>
    </details>
  );
}

interface Props {
  profile: AthleteProfile;
  extrasSaved: boolean; // objectifs, programmes, parcours, points et matériel reçus par le compte en ligne
  reminder: ReactNode;
  onPrivacy: () => void;
  onLogout: () => void;
  onDelete: () => void;
}

/** Moi › Paramètres : apparence, rappel, coach IA, compte et diagnostic. */
export function SettingsPanel({ profile, extrasSaved, reminder, onPrivacy, onLogout, onDelete }: Props) {
  const auto = useAutoAnalysis();
  const cloud = useCloudState(profile.id);
  const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs';
  return (
    <div className="space-y-4">
      <AppearancePanel />

      {reminder}

      <section aria-label="Coach IA" className={card}>
        <h2 className="text-base font-bold">Coach IA</h2>
        <label className="flex items-center gap-2 min-h-[44px] text-slate-200">
          <input type="checkbox" checked={auto} onChange={(e) => setAutoAnalysis(e.target.checked)} className="w-4 h-4 accent-sky-500" />
          Analyser automatiquement mes nouvelles sorties
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (window.confirm('Effacer les analyses de séances gardées sur cet appareil ? Elles pourront être régénérées.')) clearAnalyses(); }}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-200">Effacer les analyses gardées</button>
        </div>
        <p className="text-slate-400">Elles restent sur cet appareil ; tes activités et ton plan ne sont pas touchés.</p>
      </section>

      <section aria-label="Compte" className={card}>
        <h2 className="text-base font-bold">Compte</h2>
        <p className="text-slate-300">{profile.isDemo ? 'Mode Démo : rien n’est enregistré.' : <>{canSyncCloud(profile) ? 'Compte en ligne' : 'Compte local, sur ce téléphone uniquement'} : <span className="break-all">{profile.email}</span></>}</p>
        {canSyncCloud(profile) && (
          <div className="space-y-1 text-slate-300">
            {cloud.pending > 0 || cloud.problem
              ? <p role="status" className="text-amber-300">{cloud.pending > 0 ? pluriel(`${cloud.pending} sortie(s) ou séance(s) pas encore envoyée(s) : elles ne sont que sur ce téléphone.`) : 'Dernier échange avec le compte en ligne en échec.'} {cloud.problem} Nouvel essai à la prochaine ouverture ; en attendant, exporte ta sauvegarde.</p>
              : <p>Gardé en ligne : profil, sorties et séances prévues{extrasSaved ? ', réglages, courses, défis, programmes, parcours, points marqués et matériel.' : '.'}</p>}
            {!extrasSaved && <p role="status" className="text-amber-300">Réglages, courses, défis, programmes, parcours, points marqués et matériel : pas encore envoyés, ils ne sont que sur ce téléphone. Exporte ta sauvegarde pour ne pas les perdre.</p>}
            <p className="text-slate-400">Reste sur ce téléphone : journal bien-être, avis et douleurs notés sur les séances, mémoire du coach, cartes hors ligne. Seule la sauvegarde exportée garde les trois premiers.</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onLogout} className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-200 font-semibold flex items-center gap-2"><LogOut className="w-4 h-4" aria-hidden="true" /> Changer de compte / Déconnexion</button>
          <button type="button" onClick={onPrivacy} className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-200 flex items-center gap-2"><Shield className="w-4 h-4" aria-hidden="true" /> Politique de confidentialité</button>
        </div>
      </section>

      <Diagnostic profile={profile} card={card} />

      {!profile.isDemo && (
        <button type="button" onClick={onDelete} className="min-h-[44px] px-4 text-xs text-rose-400 underline flex items-center gap-2"><Trash2 className="w-4 h-4" aria-hidden="true" /> Supprimer mon compte et mes données</button>
      )}
    </div>
  );
}
