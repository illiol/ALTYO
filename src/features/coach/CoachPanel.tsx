import { toIso } from '../../domain/planCalendar';
import { fullDate } from '../../lib/journal';
import { Bot, Check } from 'lucide-react';
import type { Readiness } from '../../domain/loadEngine';
import { useBlock } from '../../lib/theme';
import { Attente, Preuves } from '../templates';
import { CoachChat } from '../../components/CoachChat';
import { CoachMemoryPanel } from '../../components/CoachMemoryPanel';
import type { ChatInputs } from '../../lib/coachChat';
import type { CoachMemoryItem } from '../../lib/coachMemory';
import type { ActivityRecord, CoachRecommendation, CoachStyle, PlannedSession } from '../../types/altyo';

interface Props {
  facts: { activities: ActivityRecord[]; sessions: PlannedSession[]; readiness: Readiness | null };
  online: boolean;
  word: { rule: string; phrase: { situation: string }; fromGemini?: { text?: string; loading?: boolean; error?: string } | null };
  onRephrase: () => void;
  chatInputs: ChatInputs;
  canAI: boolean;
  focusTitle?: string;
  onClearFocus: () => void;
  memory: CoachMemoryItem[];
  onMemory: (items: CoachMemoryItem[]) => void;
  coachStyle: CoachStyle;
  onCoachStyle: (style: CoachStyle) => void;
  recommendations: CoachRecommendation[];
  explain: { id: string; error?: string } | null;
  onExplain: (rec: CoachRecommendation) => void;
  onDecide: (rec: CoachRecommendation, accept: boolean) => void;
}

/** Coach : mot du jour, discussion, mémoire, style et propositions d'ajustement (calculées par les règles, l'IA ne fait qu'expliquer). */
export function CoachPanel({ facts, online, word, onRephrase, chatInputs, canAI, focusTitle, onClearFocus, memory, onMemory, coachStyle, onCoachStyle, recommendations, explain, onExplain, onDecide }: Props) {
  const kind = useBlock('coach');
  return (
    <div className="space-y-4">
      {kind === 'preuves' && <Attente h={260}><Preuves {...facts} recs={recommendations} onDecide={onDecide} /></Attente>}
      {online && (
        <section aria-label="Le mot du jour" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
          <p className="text-xs uppercase tracking-wider text-slate-400">Le mot du jour</p>
          <p className="text-sm text-slate-200">{word.fromGemini?.text ?? word.rule}</p>
          {!word.fromGemini?.text && word.phrase.situation !== 'douleur' && (
            <button type="button" onClick={onRephrase} disabled={!!word.fromGemini?.loading} className="min-h-[44px] px-4 rounded-full border border-slate-600 text-sm font-semibold text-slate-200 disabled:opacity-50">
              {word.fromGemini?.loading ? 'Le coach réfléchit…' : 'Le reformuler avec Gemini'}
            </button>
          )}
          {word.fromGemini?.error && <p role="alert" className="text-xs text-rose-300">{word.fromGemini.error}</p>}
        </section>
      )}
      <CoachChat
        inputs={chatInputs}
        coachStyle={coachStyle}
        canAI={canAI}
        focusTitle={focusTitle}
        onClearFocus={onClearFocus}
      />
      <CoachMemoryPanel
        items={memory}
        onChange={onMemory}
      />
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-400" /> Style de coaching actif
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Adapte automatiquement le ton et les ajustements de charge après chaque sortie.
          </p>
        </div>
        <select
          value={coachStyle}
          onChange={(e) => onCoachStyle(e.target.value as CoachStyle)}
          className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
        >
          <option value="bienveillant">Bienveillant</option>
          <option value="encourageant">Encourageant</option>
          <option value="analytique">Analytique</option>
          <option value="exigeant">Exigeant</option>
          <option value="direct">Direct</option>
        </select>
      </div>

      {recommendations.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center text-xs text-slate-400">
          Importe ou saisis une séance pour déclencher l’analyse adaptative du Coach ALTYO.
        </div>
      ) : (
        <div className="space-y-3">
          {recommendations.map((rec) => (
            <div key={rec.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-400 capitalize">Coach {rec.style}</span>
                <span className="text-slate-500">{fullDate(toIso(new Date(rec.createdAt)))}</span>
              </div>
              {rec.situation && <p className="text-sm text-slate-400"><strong className="text-slate-300">Situation initiale :</strong> {rec.situation}</p>}
              <p className="text-sm font-medium text-slate-100"><span className="sr-only">Modification proposée : </span>{rec.summary}</p>
              <p className="text-sm text-slate-400"><strong className="text-slate-300">Justification :</strong> {rec.rationale}</p>
              {rec.consequences && <p className="text-sm text-slate-400"><strong className="text-slate-300">Conséquences :</strong> {rec.consequences}</p>}
              {rec.aiExplanation && (
                <div className="rounded-xl bg-slate-950 border border-sky-500/30 p-3 text-xs text-slate-300 space-y-1">
                  <p className="font-semibold text-sky-300">L’explication du coach Gemini</p>
                  <p className="whitespace-pre-line">{rec.aiExplanation}</p>
                  <p className="text-sm text-slate-500">Texte rédigé par IA. La modification elle-même est calculée par les règles d’ALTYO ci-dessus.</p>
                </div>
              )}
              {!rec.aiExplanation && online && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onExplain(rec)}
                    disabled={explain?.id === rec.id && !explain.error}
                    className="px-3 py-2 min-h-[44px] rounded-xl border border-sky-500/40 text-sky-300 text-xs font-semibold disabled:opacity-60"
                  >
                    {explain?.id === rec.id && !explain.error ? 'Explication en cours…' : 'Expliquer avec le coach Gemini'}
                  </button>
                  {explain?.id === rec.id && explain.error && <p className="text-sm text-rose-300" role="alert">{explain.error}</p>}
                </div>
              )}

              {rec.status === 'pending' && rec.proposedAction.type === 'keep_plan' ? <p className="text-sm text-slate-400">Rien à décider : ton plan continue tel quel.</p> : rec.status === 'pending' ? (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onDecide(rec, true)}
                    className="px-3.5 py-2 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-xs font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Accepter ({rec.proposedAction.label})
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecide(rec, false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                  >
                    Refuser
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Statut : {rec.status === 'accepted' ? 'Appliquée au planning' : 'Ignorée'}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
