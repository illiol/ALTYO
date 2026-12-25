import { fullDate } from '../lib/journal';
import { pluriel } from '../lib/pluriel';
import { useState } from 'react';
import {
  MEMORY_KIND_LABEL, MEMORY_MAX_CHARS, MEMORY_MAX_ITEMS, addMemory, memoryForAi, removeMemory, updateMemory,
  type CoachMemoryItem, type MemoryKind
} from '../lib/coachMemory';

export function CoachMemoryPanel({ items, onChange }: { items: CoachMemoryItem[]; onChange: (items: CoachMemoryItem[]) => void }) {
  const [kind, setKind] = useState<MemoryKind>('preference');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const apply = (r: { items: CoachMemoryItem[]; error?: string }) => {
    setError(r.error ?? '');
    if (!r.error) onChange(r.items);
    return !r.error;
  };
  const activeCount = memoryForAi(items).length;

  return (
    <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
      <summary className="cursor-pointer text-sm font-bold flex items-center justify-between gap-2">
        <span>Mémoire du coach</span>
        <span className="text-xs font-normal text-slate-400">{pluriel(`${activeCount} active(s)`)} sur {items.length}</span>
      </summary>
      <p className="text-slate-400">
        Préférences, contraintes, blessures ou consignes que le coach IA doit connaître. Tu gardes la main : chaque élément se modifie, se désactive ou se supprime.
        Elle reste sur cet appareil (et dans ta sauvegarde JSON) et ne modifie jamais ton plan.
      </p>
      <p className="text-amber-300">
        {activeCount === 0
          ? 'Aucun élément actif : rien n’est ajouté à tes demandes au Coach Gemini.'
          : `${pluriel(`${activeCount} élément(s) actif(s)`)} : envoi au Coach Gemini à chaque demande (blessures et douleurs comprises). Désactive ce que tu ne veux pas partager.`}
      </p>
      <ul className="space-y-2">
        {items.map((m) => (
          <li key={m.id} className={`rounded-xl border p-2 space-y-1 ${m.active ? 'border-slate-700 bg-slate-950' : 'border-slate-800 bg-slate-950/50 opacity-70'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <select value={m.kind} aria-label="Type" onChange={(e) => apply(updateMemory(items, m.id, { kind: e.target.value as MemoryKind }))} className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1">
                {(Object.keys(MEMORY_KIND_LABEL) as MemoryKind[]).map((k) => <option key={k} value={k}>{MEMORY_KIND_LABEL[k]}</option>)}
              </select>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={m.active} onChange={(e) => apply(updateMemory(items, m.id, { active: e.target.checked }))} /> Actif
              </label>
              <span className="text-slate-500">ajouté le {fullDate(m.createdAt)}{m.updatedAt !== m.createdAt ? `, modifié le ${fullDate(m.updatedAt)}` : ''}</span>
              <button type="button" onClick={() => { if (window.confirm(`Supprimer « ${m.text} » de la mémoire du coach ?`)) onChange(removeMemory(items, m.id)); }} className="ml-auto text-slate-500 hover:text-rose-400">Supprimer</button>
            </div>
            <input
              defaultValue={m.text}
              maxLength={MEMORY_MAX_CHARS}
              aria-label="Texte de l’élément"
              onBlur={(e) => { if (e.target.value !== m.text && !apply(updateMemory(items, m.id, { text: e.target.value }))) e.target.value = m.text; }}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-slate-100"
            />
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => { e.preventDefault(); if (apply(addMemory(items, kind, text))) setText(''); }}
      >
        <select value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)} aria-label="Type du nouvel élément" className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1">
          {(Object.keys(MEMORY_KIND_LABEL) as MemoryKind[]).map((k) => <option key={k} value={k}>{MEMORY_KIND_LABEL[k]}</option>)}
        </select>
        <input value={text} maxLength={MEMORY_MAX_CHARS} onChange={(e) => setText(e.target.value)} placeholder="Ex. : pas de séance le jeudi" aria-label="Nouvel élément" className="flex-1 min-w-[10rem] rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
        <button type="submit" disabled={!text.trim()} className="px-3 py-1 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold disabled:opacity-40">Ajouter</button>
      </form>
      <p className="text-slate-500">{items.length} / {MEMORY_MAX_ITEMS} éléments.</p>
      {error && <p className="text-rose-400">{error}</p>}
    </details>
  );
}
