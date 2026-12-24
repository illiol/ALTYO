import { useMemo, useState } from 'react';
import { fmtDateFr } from '../lib/agenda';
import { proposeRecalibration } from '../domain/planRecalibrate';
import type { PlannedSession } from '../types/altyo';

/** « Recaler mon plan » : visible seulement s'il y a eu des séances manquées ces 7 derniers jours ; l'utilisateur valide ou refuse. */
export function PlanRecalibrate({ sessions, today, onApply }: { sessions: PlannedSession[]; today: string; onApply: (next: PlannedSession[]) => void }) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const rec = useMemo(() => proposeRecalibration(sessions, today), [sessions, today]);
  if (rec.mode === 'none' || dismissed) return null;
  const btn = 'px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold';
  return (
    <section aria-label="Recaler mon plan" className="rounded-2xl bg-amber-500/10 border border-amber-500/40 p-3 space-y-2 text-xs">
      <p className="text-amber-200">
        {rec.missed.length > 1 ? `${rec.missed.length} séances prévues ces 7 derniers jours n’ont pas été faites.` : '1 séance prévue ces 7 derniers jours n’a pas été faite.'}
        {rec.mode === 'lighten' ? ' Le plus sain est de ne pas les rattraper et d’alléger la semaine qui vient.' : ' On peut les replacer sur les prochains jours libres.'}
      </p>
      {!open ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen(true)} className={`${btn} bg-amber-400 text-slate-950`}>Recaler mon plan</button>
          <button type="button" onClick={() => setDismissed(true)} className={`${btn} bg-slate-800 text-slate-300`}>Plus tard</button>
        </div>
      ) : (
        <div className="space-y-2">
          <ul className="space-y-1">
            {rec.changes.map((c) => (
              <li key={c.id} className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-200">
                <b className="nom">{c.title}</b>{' : '}
                {c.kind === 'move' && <>du {fmtDateFr(c.from)} au {fmtDateFr(c.to!)}</>}
                {c.kind === 'drop' && <>du {fmtDateFr(c.from)}, abandonnée (marquée non faite)</>}
                {c.kind === 'lighten' && <>le {fmtDateFr(c.from)}, {c.minFrom} min → {c.minTo} min</>}
              </li>
            ))}
          </ul>
          <p className="text-slate-400">Rien ne change avant ton accord. Les séances déjà faites ne sont pas touchées.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { onApply(rec.next); setOpen(false); }} className={`${btn} border border-sky-500/50 text-sky-300 hover:bg-sky-500/10`}>Appliquer</button>
            <button type="button" onClick={() => { setOpen(false); setDismissed(true); }} className={`${btn} bg-slate-800 text-slate-300`}>Refuser</button>
          </div>
        </div>
      )}
    </section>
  );
}
