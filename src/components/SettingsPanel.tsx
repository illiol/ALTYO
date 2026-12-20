import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { THEME_LABEL, getTheme, setTheme, type ThemeChoice } from '../lib/theme';
import { clearAnalyses, setAutoAnalysis, useAutoAnalysis } from '../lib/analysisStore';
import { clearChat, useChat } from '../lib/coachChat';
import { isCloudConfigured, supabase, supabaseHost } from '../lib/supabase';
import { canSyncCloud } from '../lib/cloudSync';
import { testGemini } from '../lib/cloudServices';
import type { AthleteProfile } from '../types/altyo';

const SWATCH: Record<ThemeChoice, string> = {
  tech: 'linear-gradient(135deg,#0B1120 55%,#00D2FF 55%)',
  clair: 'linear-gradient(135deg,#F1F5FA 55%,#0072FF 55%)',
  foret: 'linear-gradient(135deg,#0A1A12 55%,#B6E04A 55%)',
  glacier: 'linear-gradient(135deg,#F3F8FC 55%,#1E88D6 55%)',
  nuitrouge: 'linear-gradient(135deg,#000000 55%,#E03A2F 55%)',
  papier: 'linear-gradient(135deg,#F2E9D8 55%,#C4572B 55%)',
  soleil: 'linear-gradient(135deg,#FFFFFF 55%,#000000 55%)',
  auto: 'linear-gradient(135deg,#0B1120 50%,#F1F5FA 50%)'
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
    ['Serveur en ligne', isCloudConfigured ? `configuré (${supabaseHost})` : 'non configuré : version compilée sans VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY', isCloudConfigured],
    ['Compte', profile.isDemo ? 'démo' : online ? 'en ligne' : 'local, sur ce téléphone uniquement : connexion Google et coach IA indisponibles', online],
    ...(online ? [['Session', session === 'absente' ? 'absente : reconnectez-vous' : session, session !== 'absente'] as [string, string, boolean]] : [])
  ];
  const run = async () => {
    setTest({ busy: true });
    try { const { ms } = await testGemini(); setTest({ ok: `Coach IA opérationnel (réponse en ${(ms / 1000).toFixed(1).replace('.', ',')} s)` }); }
    catch (e: any) { setTest({ error: e?.message ?? String(e) }); }
  };
  return (
    <section aria-label="Diagnostic" className={card}>
      <h2 className="text-base font-bold">Diagnostic</h2>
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
    </section>
  );
}

export function SettingsPanel({ profile }: { profile: AthleteProfile }) {
  const [theme, setT] = useState<ThemeChoice>(getTheme());
  const auto = useAutoAnalysis();
  const { messages } = useChat();
  const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs';
  return (
    <div className="space-y-4">
      <section aria-label="Apparence" className={card}>
        <h2 className="text-base font-bold">Apparence</h2>
        <div role="radiogroup" aria-label="Thème" className="grid gap-2">
          {(Object.keys(THEME_LABEL) as ThemeChoice[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => { setTheme(t); setT(t); }}
              className={`flex items-center gap-3 min-h-[52px] px-3 rounded-xl border text-left ${theme === t ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/40'}`}>
              <span aria-hidden="true" className="w-9 h-9 rounded-lg border border-slate-700 shrink-0" style={{ background: SWATCH[t] }} />
              <span className="flex-1 text-sm font-semibold">{THEME_LABEL[t]}</span>
              {theme === t && <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <p className="text-slate-400">Le thème est enregistré sur cet appareil. Six ambiances au choix, ou celle du téléphone.</p>
      </section>

      <section aria-label="Coach IA" className={card}>
        <h2 className="text-base font-bold">Coach IA</h2>
        <label className="flex items-center gap-2 min-h-[44px] text-slate-200">
          <input type="checkbox" checked={auto} onChange={(e) => setAutoAnalysis(e.target.checked)} className="w-4 h-4 accent-[#00D2FF]" />
          Analyser automatiquement mes nouvelles sorties
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!messages.length} onClick={() => { if (window.confirm('Effacer la conversation avec le coach de cet appareil ?')) clearChat(); }}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-200 disabled:opacity-40">Effacer la conversation ({messages.length})</button>
          <button type="button" onClick={() => { if (window.confirm('Effacer les analyses de séances gardées sur cet appareil ? Elles pourront être régénérées.')) clearAnalyses(); }}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-200">Effacer les analyses gardées</button>
        </div>
        <p className="text-slate-400">Ces données restent sur cet appareil ; vos activités et votre plan ne sont pas touchés.</p>
      </section>

      <Diagnostic profile={profile} card={card} />
    </div>
  );
}
