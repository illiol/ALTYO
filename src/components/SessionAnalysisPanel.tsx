import type { HrRef } from '../domain/loadEngine';
import { useEffect, useMemo } from 'react';
import { Bot, RefreshCw } from 'lucide-react';
import type { ActivityRecord, PlannedSession } from '../types/altyo';
import { buildSessionFacts, factLines } from '../lib/sessionAnalysis';
import { analysisState, autoAnalysisEnabled, factsHash, runAnalysis, setAutoAnalysis, useAnalysisState, useAutoAnalysis } from '../lib/analysisStore';

export interface AnalysisContext {
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  maxHr?: HrRef;
  coachStyle: string;
  canAI: boolean; // compte en ligne requis (pas de démo, pas de compte local)
}

const useFacts = (a: ActivityRecord, c: AnalysisContext) =>
  useMemo(() => { const facts = buildSessionFacts(a, c.activities, c.sessions, c.maxHr); return { facts, hash: factsHash(facts) }; }, [a, c.activities, c.sessions, c.maxHr]);

/** Texte d'un point : « Interprétation : … » est affichée à part, en retrait, pour distinguer fait et interprétation. */
const Line = ({ text }: { text: string }) => {
  const i = text.indexOf('Interprétation :');
  return (
    <li className="leading-relaxed">
      {i < 0 ? text : text.slice(0, i)}
      {i >= 0 && <span className="block text-slate-400 italic">{text.slice(i)}</span>}
    </li>
  );
};

const H = ({ children }: { children: string }) => <h4 className="text-xs uppercase tracking-wider text-slate-400 mt-3 mb-1">{children}</h4>;

export function SessionAnalysisPanel({ activity, ctx, onAsk }: { activity: ActivityRecord; ctx: AnalysisContext; onAsk: () => void }) {
  const { facts, hash } = useFacts(activity, ctx);
  const state = useAnalysisState(activity.id, hash);
  const auto = useAutoAnalysis();
  const lines = factLines(facts);
  const run = () => void runAnalysis(activity.id, facts, ctx.coachStyle);
  const a = state.status === 'ready' || state.status === 'stale' ? state.analysis : null;

  return (
    <section aria-label="Analyse du coach" className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-4 text-xs space-y-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5"><Bot className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Analyse du coach</h3>
        {state.status === 'ready' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-medium">Analyse prête</span>}
      </div>

      <H>Faits mesurés</H>
      {lines.length > 0 ? <ul className="list-disc pl-4 space-y-0.5 text-slate-200">{lines.map((l) => <li key={l}>{l}</li>)}</ul> : <p className="text-slate-500">Aucune donnée exploitable sur cette sortie.</p>}
      {facts.missing.length > 0 && <p className="text-slate-500 pt-1">Indisponible pour cette sortie : {facts.missing.join(', ')}.</p>}

      {!ctx.canAI && !a && <p className="pt-3 text-slate-400">L’analyse rédigée par le coach demande un compte en ligne (pas le mode Démo ni un compte local).</p>}
      {ctx.canAI && state.status === 'idle' && (
        <button type="button" onClick={run} className="mt-3 w-full min-h-[44px] rounded-xl bg-gradient-to-r from-altyo-cyan to-altyo-blue text-slate-950 text-sm font-semibold">Générer l’analyse du coach</button>
      )}
      {ctx.canAI && state.status === 'running' && <p role="status" className="pt-3 text-slate-300">Analyse en cours…</p>}
      {ctx.canAI && state.status === 'error' && (
        <div className="pt-3 space-y-2" role="alert">
          <p className="text-amber-300">Analyse indisponible : {state.error}</p>
          <button type="button" onClick={run} className="min-h-[44px] px-4 rounded-xl border border-slate-600 text-slate-200 font-semibold">Réessayer</button>
        </div>
      )}

      {a && (
        <div className="pt-1">
          {state.status === 'stale' && <p className="text-amber-300 pt-2">Les données de la sortie ont changé depuis cette analyse.</p>}
          <H>Résumé</H>
          <p className="leading-relaxed text-slate-100">{a.resume}</p>
          {a.pointsForts.length > 0 && (<><H>Points forts</H><ul className="list-disc pl-4 space-y-1">{a.pointsForts.map((t) => <Line key={t} text={t} />)}</ul></>)}
          {a.axes.length > 0 && (<><H>À améliorer</H><ul className="list-disc pl-4 space-y-1">{a.axes.map((t) => <Line key={t} text={t} />)}</ul></>)}
          {a.recommandations.length > 0 && (<><H>Recommandations</H><ul className="list-disc pl-4 space-y-1">{a.recommandations.map((t) => <Line key={t} text={t} />)}</ul><p className="text-slate-500 pt-1">Suggestions : votre plan ne change que si vous le validez.</p></>)}
          {a.comparaison && (<><H>Comparaison</H><p className="leading-relaxed">{a.comparaison}</p></>)}
          <p className="text-slate-500 pt-3">Conseils indicatifs générés par IA à partir des seuls faits ci-dessus ; en cas de douleur, consultez un professionnel de santé.</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={onAsk} className="min-h-[44px] px-4 rounded-xl border border-emerald-500/50 text-emerald-300 font-semibold">Poser une question au coach</button>
            <button type="button" onClick={run} className="min-h-[44px] px-3 rounded-xl border border-slate-700 text-slate-300 flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Régénérer</button>
          </div>
        </div>
      )}

      {ctx.canAI && (
        <label className="flex items-center gap-2 pt-3 min-h-[44px] text-slate-300">
          <input type="checkbox" checked={auto} onChange={(e) => setAutoAnalysis(e.target.checked)} className="w-4 h-4 accent-[#00D2FF]" />
          Analyser automatiquement mes nouvelles sorties
        </label>
      )}
    </section>
  );
}

/** Déclenche l'analyse de la dernière sortie dès qu'elle est nouvelle (3 jours max, une seule à la fois, compte en ligne seulement). */
export function AutoAnalysis({ ctx }: { ctx: AnalysisContext }) {
  const latest = ctx.activities[0];
  useEffect(() => {
    if (!ctx.canAI || !latest || latest.source === 'demo' || !autoAnalysisEnabled()) return;
    if (Date.now() - Date.parse(latest.date) > 3 * 86400000) return;
    const facts = buildSessionFacts(latest, ctx.activities, ctx.sessions, ctx.maxHr);
    if (analysisState(latest.id, factsHash(facts)).status === 'idle') void runAnalysis(latest.id, facts, ctx.coachStyle);
    // une analyse par nouvelle sortie : on ne relance pas à chaque changement du plan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.id, ctx.canAI]);
  return null;
}




/** Bouton de l'Accueil : ouvre la fiche (où se trouve l'analyse) ou y mène. */
export function LastAnalysisButton({ activity, ctx, onOpen }: { activity: ActivityRecord; ctx: AnalysisContext; onOpen: () => void }) {
  const { hash } = useFacts(activity, ctx);
  const state = useAnalysisState(activity.id, hash);
  const ready = state.status === 'ready' || state.status === 'stale';
  return (
    <button type="button" onClick={onOpen} className="w-full min-h-[44px] rounded-xl border border-emerald-500/50 text-emerald-300 text-sm font-semibold">
      {ready ? 'Lire l’analyse du coach' : state.status === 'running' ? 'Analyse en cours…' : 'Voir l’analyse de la sortie'}
    </button>
  );
}
