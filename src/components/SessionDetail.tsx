import React from 'react';
import type { PlannedSession } from '../types/altyo';
import { currentText, sessionSteps, templateOf } from '../domain/sessionSteps';
import type { HrRef } from '../domain/loadEngine';
import { sessionTips } from '../domain/sessionTips';
import { ExerciseList, type StrengthLog } from './ExerciseList';
import { FuelAdvice } from './FuelAdvice';
import { ZONE_COLOR, ZONE_TEXT } from '../domain/planCalendar';
import { Attente, Seance } from '../features/templates';
import { useBlock } from '../lib/theme';
import type { Refs } from '../lib/performance';

/** Texte du modèle sans ses chiffres fixes : seules les notes ajoutées au plan (jalon, ajustement) restent quand le déroulé est calculé. */
export function extraNote(s: Pick<PlannedSession, 'sport' | 'sessionType' | 'description'>): string {
  const tpl = templateOf(s);
  return tpl ? currentText(s.description).slice(tpl.description.length).trim() : s.description;
}

/** Déroulé de la séance (échauffement, corps, retour au calme) avec la cible de chaque bloc ; sinon la description et les exercices. Puis quoi manger et boire. */
export function SessionDetail({ session, refs, refLink, log }: { session: PlannedSession; refs: Refs & { maxHr?: HrRef }; refLink?: React.ReactNode; log?: StrengthLog }) {
  const steps = sessionSteps(session, refs), kind = useBlock('seance');
  const tips = templateOf(session) ? sessionTips(session.sport, session.sessionType) : null;
  if (!steps) return <div className="space-y-2"><p className="text-sm text-slate-400">{session.description}</p><ExerciseList exercises={session.exercises} session={session} log={log} /><FuelAdvice session={session} /></div>;
  const note = extraNote(session);
  return (
    <div className="space-y-1.5">
      {kind !== 'classique' ? <Attente h={150}><Seance kind={kind} steps={steps} /></Attente> : <div className="flex h-2 rounded-full overflow-hidden bg-slate-800" aria-hidden="true">
        {steps.map((st, i) => <span key={i} style={{ width: `${(st.min / session.targetDurationMin) * 100}%`, background: ZONE_COLOR[st.zone] }} />)}
      </div>}
      <ol className="space-y-1 text-xs" aria-label="Déroulé de la séance">
        {steps.map((st, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 w-12 font-semibold text-slate-200 tabular-nums">{st.min} min</span>
            <span className="min-w-0">
              <span className="text-slate-100">{st.label}</span> <span className="inline-block px-1 rounded font-semibold" style={{ background: ZONE_COLOR[st.zone], color: ZONE_TEXT[st.zone] }}>{st.zone}</span>
              <span className="block text-slate-400">{st.target}{st.detail ? ` · ${st.detail}` : ''}</span>
            </span>
          </li>
        ))}
      </ol>
      {refLink}
      {note && <p className="text-sm text-slate-400">{note}</p>}
      {tips && (
        <details className="text-xs">
          <summary className="cursor-pointer min-h-[48px] flex items-center text-sky-300">Consignes techniques</summary>
          <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
            {tips.warmup?.map((t, i) => <li key={`w${i}`}><span className="text-slate-400">Échauffement : </span>{t}</li>)}
            {tips.focus.map((t, i) => <li key={`f${i}`}>{t}</li>)}
          </ul>
        </details>
      )}
      <FuelAdvice session={session} />
    </div>
  );
}
