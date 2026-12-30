import { Play, Sparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { ValidateSession, type SessionFelt } from '../../components/ValidateSession';
import { getSportById } from '../../data/sportsCatalog';
import type { Advice } from '../../domain/coachAdvice';
import { canGoEasy, easyVersion, originalVersion } from '../../domain/dayChoice';
import { bringText, fuelFor } from '../../domain/nutrition';
import { ZONE_COLOR } from '../../domain/planCalendar';
import { EFFORT, type Step } from '../../domain/sessionSteps';
import { fmtDateFr } from '../../lib/agenda';
import type { PickedRoute } from '../../lib/routePick';
import type { PlannedSession, SessionFeedback } from '../../types/altyo';
import { RouteOfDay } from './RouteOfDay';

/** Conseils qui demandent de lever le pied : ils passent avant la séance, et le bouton ne pousse plus à la faire. */
const CAREFUL: Advice['kind'][] = ['douleur', 'surcharge', 'reprise', 'denivele', 'prudence'];

interface Props {
  today?: PlannedSession; // prévue aujourd'hui
  other: PlannedSession | null; // la même séance dans un autre sport pratiqué
  done: boolean; // une séance déjà validée aujourd'hui
  next?: PlannedSession; // la suivante, un autre jour
  hasProgram: boolean;
  hero: boolean; // la grande image du thème montre déjà le titre et le bouton
  advice: Advice; // règles seules, hors ligne, jamais envoyé à l'IA (il peut citer une douleur)
  steps: (session: PlannedSession) => Step[] | null;
  detail: (session: PlannedSession) => ReactNode;
  missingRef: ReactNode; // lien vers le calcul du repère manquant (VMA)
  routes: (session: PlannedSession) => PickedRoute[]; // parcours à toi qui collent à la séance
  routesKey: unknown[]; // ce dont dépend le choix : recalculé seulement quand ça change
  onGuide: (route: PickedRoute, session: PlannedSession) => void;
  onOpenRoute: (route: PickedRoute) => void;
  onStart: () => void;
  onSwap: (session: PlannedSession) => void;
  onAdd: (session: NonNullable<Advice['session']>, conseil: string) => void;
  onValidate: (id: string, feedback?: SessionFeedback, felt?: SessionFelt) => void;
  onAgenda: () => void;
  onCreate: () => void;
}

const ghost = 'flex-1 min-h-[48px] px-3 rounded-xl border border-slate-700 text-sm font-semibold text-slate-200';

/** Aujourd'hui, première carte : quoi faire aujourd'hui, un grand bouton, une version facile, et le détail au toucher. */
export function NextSessionCard({ today: s, other, done, next, hasProgram, hero, advice, steps, detail, missingRef, routes, routesKey, onGuide, onOpenRoute, onStart, onSwap, onAdd, onValidate, onAgenda, onCreate }: Props) {
  const [more, setMore] = useState(false);
  const careful = CAREFUL.includes(advice.kind), bar = s ? steps(s) : null;
  const title = s ? s.title : done ? 'C’est fait pour aujourd’hui' : next || hasProgram ? 'Pas de séance aujourd’hui' : 'Aucune séance prévue';
  const bring = s && !careful ? bringText(fuelFor(s)) : null;
  const picked = useMemo(() => (s && !careful ? routes(s) : []), [s, careful, ...routesKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const outside = !!s && ['running', 'trail', 'hiking', 'road_cycling', 'gravel', 'mtb'].includes(s.sport);
  const showAdvice = careful || (!s && !done && advice.kind !== 'sync');
  const explain = !!s || !done || careful; // séance faite : plus rien à justifier
  return (
    <section aria-label={s ? 'Ta séance du jour' : 'Aujourd’hui'} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      {!(hero && s) && (
        <div>
          {s && <p className="text-sm text-slate-400">Ta séance du jour</p>}
          <h2 className="text-xl font-bold leading-tight nom">{title}</h2>
          {s && <p className="text-sm text-slate-300 mt-1">{s.targetDurationMin} min · {getSportById(s.sport).label.split(' & ')[0]} · {EFFORT[s.intensityZone]}{s.startTime ? ` · ${s.startTime}` : ''}</p>}
        </div>
      )}
      {showAdvice && <p className={`text-sm font-medium leading-snug ${careful ? 'text-amber-300' : 'text-slate-300'}`}>{advice.conseil}{advice.kind === 'douleur' && ` ${advice.alternative}`}</p>}
      {bar && s && (
        <ol aria-label="Déroulé en bref" className="flex gap-1 text-xs text-slate-400">
          {bar.map((b, i) => (
            <li key={i} className="min-w-0 space-y-1.5" style={{ flex: `${b.min} 1 ${bar.length > 3 ? 0 : 52}px` }}>
              <span aria-hidden="true" className="block h-2 rounded-full" style={{ background: ZONE_COLOR[b.zone] }} />
              <span className={bar.length > 3 ? 'sr-only' : 'block leading-snug'}>{b.min} min<br />{b.label}</span>
            </li>
          ))}
        </ol>
      )}
      {bring && <p className="text-sm text-slate-300"><span className="text-slate-400">À emporter : </span>{bring}</p>}
      {s && picked.length > 0 && <RouteOfDay key={s.id} routes={picked} targetMin={s.targetDurationMin} onGuide={(r) => onGuide(r, s)} onOpen={onOpenRoute} />}
      {s && !hero && (
        <button type="button" onClick={onStart} className={`w-full min-h-[56px] rounded-xl text-base font-bold flex items-center justify-center gap-2.5 ${careful || picked.length ? 'border border-sky-500/50 text-sky-300' : 'bg-sky-500 text-slate-950'}`}>
          <Play className="w-4 h-4 fill-current" aria-hidden="true" /> {careful ? 'Enregistrer une sortie' : picked.length ? 'Démarrer sans parcours' : 'Démarrer'}
        </button>
      )}
      {!s && !hasProgram && !next && (
        <button type="button" onClick={onCreate} className="w-full min-h-[52px] rounded-xl bg-sky-500 text-slate-950 text-base font-bold flex items-center justify-center gap-2"><Sparkles className="w-4 h-4" aria-hidden="true" /> Créer mon programme</button>
      )}
      <div className="flex flex-wrap gap-2">
        {s && canGoEasy(s) && <button type="button" onClick={() => onSwap(easyVersion(s))} className={ghost}>30 min faciles</button>}
        {other && !careful && <button type="button" onClick={() => onSwap(other)} className={ghost}>{['running', 'trail'].includes(other.sport) ? 'Plutôt à pied' : 'Plutôt à vélo'}</button>}
        {s?.replaced && <button type="button" onClick={() => onSwap(originalVersion(s))} className={ghost}>Reprendre la séance prévue</button>}
        {!s && !done && advice.session && <button type="button" onClick={() => onAdd(advice.session!, advice.conseil)} className={ghost}>Ajouter {advice.session.durationMin} min, {EFFORT[advice.session.zone]}</button>}
        {explain && <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className={ghost}>{more ? 'Masquer le détail' : s ? 'Voir le détail' : 'Pourquoi ?'}</button>}
        {!s && missingRef}
      </div>
      {more && explain && (
        <div className="space-y-3 border-t border-slate-800 pt-3">
          {s && outside && !careful && !picked.length && <p className="text-sm text-slate-300">Aucun de tes parcours proches ne colle à cette séance. Importe ou trace-en un dans Carte › Parcours : il te sera proposé ici.</p>}
          {s && detail(s)}
          {s && <ValidateSession done={false} secondary onValidate={(fb, felt) => onValidate(s.id, fb, felt)} />}
          <div className="text-sm text-slate-300 space-y-1">
            <p className="font-semibold text-slate-200">Le conseil du jour</p>
            {!showAdvice && <p>{advice.conseil}</p>}
            <ul className="list-disc pl-5 space-y-1">{advice.pourquoi.map((p) => <li key={p}>{p}</li>)}</ul>
            <p><span className="font-semibold text-slate-200">Autrement : </span>{advice.alternative}</p>
          </div>
        </div>
      )}
      {!s && next && <button type="button" onClick={onAgenda} className="w-full min-h-[48px] border-t border-slate-800 pt-2 text-left text-sm text-slate-300">Prochaine séance : <span className="font-semibold text-slate-100 nom">{next.title}</span>, {fmtDateFr(next.date)}, {next.targetDurationMin} min</button>}
    </section>
  );
}
