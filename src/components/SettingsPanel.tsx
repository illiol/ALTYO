import { pluriel } from '../lib/pluriel';
import { useEffect, useState, type ReactNode } from 'react';
import { Check, LogOut, Shield, Trash2 } from 'lucide-react';
import { TEMPLATES, THEME_LABEL, getTheme, setTheme, type ThemeChoice } from '../lib/theme';
import { TEMPLATE_IMAGE } from './TemplateHero';
import { clearAnalyses, setAutoAnalysis, useAutoAnalysis } from '../lib/analysisStore';
import { isCloudConfigured, supabase, supabaseHost } from '../lib/supabase';
import { canSyncCloud, useCloudState } from '../sync/cloudSync';
import { testGemini } from '../lib/cloudServices';
import type { AthleteProfile } from '../types/altyo';
import { formatNumber } from '../lib/format';
import { errorText } from '../lib/errorText';

const SWATCH: Record<ThemeChoice, string> = {
  tech: 'linear-gradient(135deg,#0B0F14 55%,#00D4FF 55%)',
  jour: 'linear-gradient(135deg,#F3F8FC 55%,#0068B8 55%)',
  balisage: 'linear-gradient(135deg,#FFFFFF 55%,#C8102E 55%)',
  meleze: 'linear-gradient(135deg,#16120E 55%,#E3A04A 55%)',
  etatmajor: 'linear-gradient(135deg,#F2EAD9 55%,#8A3B1E 55%)',
  sentier: `center/cover url(${TEMPLATE_IMAGE.sentier})`,
  courbes: `center/220% url(${TEMPLATE_IMAGE.courbes}), #8EA896`,
  crepuscule: `center/cover url(${TEMPLATE_IMAGE.crepuscule})`,
  maquette: `0 0/600% 400% url(${TEMPLATE_IMAGE.maquette}), #E4EAF1`,
  crete: `center/cover url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 96"><path fill="#0B100C" d="M0 0h160v96H0z"/><path fill="#8FAE4E" d="M0 82l14-16 12 9 16-31 13 17 15-29 11 14 7-10v60H0z"/><path fill="#243027" d="M88 36l12 24 18-37 14 24 12-13 16 30v32H88z"/><path fill="none" stroke="#C9F26B" stroke-width="2.5" d="M0 82l14-16 12 9 16-31 13 17 15-29 11 14 7-10"/><circle cx="88" cy="36" r="4" fill="#fff"/></svg>')}")`,
  soleil: 'linear-gradient(135deg,#FFFFFF 55%,#000000 55%)',
  auto: 'linear-gradient(135deg,#0B0F14 50%,#F3F8FC 50%)'
};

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
    ['Serveur en ligne', isCloudConfigured ? `configuré (${supabaseHost})` : 'absent de cette version d’ALTYO : comptes en ligne et coach IA indisponibles', isCloudConfigured],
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
  const [theme, setT] = useState<ThemeChoice>(getTheme());
  const auto = useAutoAnalysis();
  const cloud = useCloudState(profile.id);
  const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs';
  return (
    <div className="space-y-4">
      <section aria-label="Apparence" className={card}>
        <h2 className="text-base font-bold">Apparence</h2>
        <details>
          <summary className="cursor-pointer min-h-[48px] flex items-center gap-3">
            <span aria-hidden="true" className="w-9 h-9 rounded-lg border border-slate-700 shrink-0" style={{ background: SWATCH[theme] }} />
            <span className="flex-1 text-sm font-semibold">{THEME_LABEL[theme]}</span>
            <span className="text-sky-300 font-semibold">Changer</span>
          </summary>
        <div role="radiogroup" aria-label="Thème" className="space-y-3 pt-3">
          <h3 className="text-sm font-semibold">Templates</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TEMPLATES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => { setTheme(t); setT(t); }}
                className={`overflow-hidden rounded-xl border-2 text-left ${theme === t ? 'border-emerald-500' : 'border-slate-800'}`}>
                <span aria-hidden="true" className="block h-24" style={{ background: SWATCH[t] }} />
                <span className="flex items-center gap-2 px-3 min-h-[44px] text-sm font-semibold">{THEME_LABEL[t].split(' (')[0]}{theme === t && <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />}</span>
              </button>
            ))}
          </div>
          <h3 className="text-sm font-semibold">Couleurs seules</h3>
          <div className="grid gap-2">
          {(Object.keys(THEME_LABEL) as ThemeChoice[]).filter((t) => !(TEMPLATES as readonly string[]).includes(t)).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => { setTheme(t); setT(t); }}
              className={`flex items-center gap-3 min-h-[52px] px-3 rounded-xl border text-left ${theme === t ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/40'}`}>
              <span aria-hidden="true" className="w-9 h-9 rounded-lg border border-slate-700 shrink-0" style={{ background: SWATCH[t] }} />
              <span className="flex-1 text-sm font-semibold">{THEME_LABEL[t]}</span>
              {theme === t && <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
            </button>
          ))}
          </div>
        </div>
        <p className="text-slate-400 pt-3">Le thème est enregistré sur cet appareil. Un template change aussi l’image de tête, les titres et la barre du bas. Plein soleil se règle aussi en un geste depuis la carte.</p>
        </details>
      </section>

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
              : <p>Gardé en ligne : profil, sorties et séances prévues{extrasSaved ? ', courses, défis, programmes, parcours, points marqués et matériel.' : '.'}</p>}
            {!extrasSaved && <p role="status" className="text-amber-300">Courses, défis, programmes, parcours, points marqués et matériel : pas encore envoyés, ils ne sont que sur ce téléphone. Exporte ta sauvegarde pour ne pas les perdre.</p>}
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
