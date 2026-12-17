import { useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { buildChatContext, clearChat, retryChat, sendChat, useChat, type ChatInputs } from '../lib/coachChat';

const SUGGESTIONS = ['Comment adapter ma semaine ?', 'Suis-je assez récupéré ?', 'Que faire à ma prochaine séance ?'];

interface Props { inputs: ChatInputs; coachStyle: string; canAI: boolean; focusTitle?: string; onClearFocus: () => void }

export function CoachChat({ inputs, coachStyle, canAI, focusTitle, onClearFocus }: Props) {
  const { messages, pending, error } = useChat();
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const ctx = buildChatContext(inputs);
  const send = (t: string) => { if (!t.trim()) return; setDraft(''); void sendChat(t, ctx, coachStyle).then(() => endRef.current?.scrollIntoView?.({ block: 'nearest' })); };
  const awaitingRetry = !pending && messages.length > 0 && messages[messages.length - 1].role === 'user';

  return (
    <section aria-label="Conversation avec le coach" className="rounded-2xl bg-slate-900 border border-sky-500/30 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold flex items-center gap-2"><Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" /> Coach IA Gemini</h2>
        {messages.length > 0 && <button type="button" onClick={() => { if (window.confirm('Effacer la conversation de cet appareil ?')) clearChat(); }} className="text-[11px] text-slate-400 underline min-h-[44px] px-2">Effacer</button>}
      </div>

      {focusTitle && (
        <div className="flex items-center gap-2 text-[11px] rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5">
          <span className="text-slate-300 truncate">À propos de : « {focusTitle} »</span>
          <button type="button" onClick={onClearFocus} aria-label="Parler de la dernière sortie à la place" className="ml-auto min-w-[28px] min-h-[28px] flex items-center justify-center text-slate-400"><X className="w-3.5 h-3.5" aria-hidden="true" /></button>
        </div>
      )}

      {messages.length === 0 && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">Posez une question sur vos séances, votre fatigue ou votre planning. Le coach s’appuie sur vos données réelles.</p>
          <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((q) => <button key={q} type="button" disabled={!canAI || pending} onClick={() => send(q)} className="px-3 min-h-[44px] rounded-full border border-slate-700 text-xs text-slate-200 disabled:opacity-50">{q}</button>)}</div>
        </div>
      )}

      <div className="space-y-2 max-h-[55vh] overflow-y-auto" role="log" aria-live="polite" aria-label="Messages">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap leading-relaxed ${m.role === 'user' ? 'bg-sky-500/20 border border-sky-500/30' : 'bg-slate-950 border border-slate-800'}`}>
              <span className="sr-only">{m.role === 'user' ? 'Vous : ' : 'Coach : '}</span>{m.text}
            </div>
          </div>
        ))}
        {pending && <p role="status" className="text-xs text-slate-400">Le coach rédige sa réponse…</p>}
        <div ref={endRef} />
      </div>

      {!canAI && <p className="text-xs text-slate-400">La conversation avec le coach demande un compte en ligne (pas le mode Démo ni un compte local).</p>}
      {error && (
        <div role="alert" className="text-xs space-y-2">
          <p className="text-amber-300">Réponse indisponible : {error}</p>
          {awaitingRetry && <button type="button" onClick={() => void retryChat(ctx, coachStyle)} className="min-h-[44px] px-4 rounded-xl border border-slate-600 text-slate-200 font-semibold">Réessayer</button>}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); send(draft); }} className="flex gap-2 items-end">
        <label htmlFor="coach-chat-input" className="sr-only">Votre message au coach</label>
        <textarea id="coach-chat-input" value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={1000} disabled={!canAI}
          placeholder="Ex. : mollet douloureux depuis 2 jours, pas dispo jeudi…" className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm disabled:opacity-50" />
        <button type="submit" disabled={!canAI || pending || !draft.trim()} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold disabled:opacity-50">Envoyer</button>
      </form>
      <p className="text-[11px] text-slate-500">Conseils indicatifs générés par IA : en cas de douleur, consultez un professionnel de santé. Le coach ne modifie jamais votre plan : seules les recommandations que vous acceptez ci-dessous s’appliquent.</p>
    </section>
  );
}
