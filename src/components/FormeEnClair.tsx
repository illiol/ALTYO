import { pluriel } from '../lib/pluriel';
import { useState } from 'react';
import type { LoadSummary } from '../domain/loadEngine';
import { GLOSSARY, TONE_TEXT, acwrVerdict, tsbVerdict } from '../domain/formeVerdict';
import { fmtMetric } from './ReadinessCard';

type Key = keyof typeof GLOSSARY;

/** Accueil et Journal › Statistiques : CTL, ATL, TSB et ACWR en mots simples, avec un verdict et un « ? » qui explique chaque terme. */
export function FormeEnClair({ metrics }: { metrics: LoadSummary }) {
  const [open, setOpen] = useState<Key | null>(null);
  // Avec moins de 28 jours d'historique la forme part de zéro : la fraîcheur paraît très négative sans que ce soit réel, donc pas de verdict
  const short = metrics.tsb != null && metrics.historyDays < 28;
  const av = acwrVerdict(metrics.acwr);
  const fresh = short ? null : tsbVerdict(metrics.tsb);
  // Une charge qui monte trop vite passe devant une fraîcheur correcte : même message que l'accueil
  const tv = fresh && (fresh.tone === 'ok' || fresh.tone === 'info') && (av?.tone === 'warn' || av?.tone === 'bad')
    ? { label: 'Charge en hausse', tone: av.tone, advice: 'Tu as fait nettement plus que d’habitude ces 7 derniers jours : lève un peu le pied.' } : fresh;
  const scale = Math.max(50, metrics.ctl ?? 0, metrics.atl ?? 0); // forme et fatigue sur la même échelle : on les compare d'un coup d'œil

  const row = (k: Key, label: string, value: string, tone: string, bar?: { v: number | null; cls: string }, hint?: string) => (
    <div key={k} className="py-2 border-t border-slate-800 first:border-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-300">{label}</span>
        <span className="flex items-center gap-1">
          <strong className={`font-display text-lg ${tone}`}>{value}</strong>
          <button
            type="button"
            aria-label={`Expliquer : ${GLOSSARY[k][0]}`}
            aria-expanded={open === k}
            onClick={() => setOpen(open === k ? null : k)}
            className="w-12 h-12 flex items-center justify-center"
          >
            <span className="w-6 h-6 rounded-full border border-slate-600 text-xs text-slate-300 flex items-center justify-center">?</span>
          </button>
        </span>
      </div>
      {bar && bar.v != null && (
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden" aria-hidden="true"><div className={`h-full ${bar.cls}`} style={{ width: `${Math.min(100, (bar.v / scale) * 100)}%` }} /></div>
      )}
      {hint && <p className={`text-sm mt-1 ${tone}`}>{hint}</p>}
      {open === k && <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{GLOSSARY[k][1]}</p>}
    </div>
  );

  return (
    <section aria-label="Ma forme du moment" className="rounded-2xl bg-slate-900 p-4 space-y-2">
      <div>
        <span className="text-xs text-slate-400">Ma forme du moment</span>
        {tv ? (
          <>
            <p className={`font-display text-2xl font-bold ${TONE_TEXT[tv.tone]}`}>{tv.label}</p>
            <p className="text-sm text-slate-300 leading-relaxed">{tv.advice}</p>
          </>
        ) : short ? (
          <>
            <p className="font-display text-xl font-bold text-slate-200">Trop tôt pour juger</p>
            <p className="text-sm text-slate-300 leading-relaxed">Il faut environ 4 semaines de séances pour que la forme et la fraîcheur soient fiables : {pluriel(`${metrics.historyDays} jour(s)`)} d’historique pour l’instant. Les chiffres s’afficheront ici à ce moment-là.</p>
          </>
        ) : (
          <p className="text-sm text-slate-300 pt-1">Indisponible : aucune séance récente avec une charge calculable.</p>
        )}
      </div>
      {!short && <div>
        {row('ctl', 'Forme de fond', fmtMetric(metrics.ctl), 'text-slate-100', { v: metrics.ctl, cls: 'bg-sky-400' })}
        {row('atl', 'Fatigue récente', fmtMetric(metrics.atl), 'text-slate-100', { v: metrics.atl, cls: 'bg-amber-400' })}
        {row('tsb', 'Fraîcheur', fmtMetric(metrics.tsb, true), tv ? TONE_TEXT[tv.tone] : 'text-slate-400')}
        {row('acwr', 'Montée de charge', fmtMetric(metrics.acwr), av ? TONE_TEXT[av.tone] : 'text-slate-400', undefined,
          av ? av.label : 'Indisponible (28 jours avec FC requis)')}
      </div>}
    </section>
  );
}
