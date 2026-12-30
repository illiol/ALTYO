import { useMemo, useState } from 'react';
import { fmtDateFr } from '../lib/agenda';
import { proposeRecalibration, proposeVolume } from '../domain/planRecalibrate';
import { formatDuration } from '../lib/format';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

/** « Recaler mon plan » : visible seulement si des séances ont été manquées, ou si les sorties reçues ne font pas le volume prévu ; l'utilisateur valide ou refuse. */
export function PlanRecalibrate({ sessions, activities, fresh, today, onApply }: { sessions: PlannedSession[]; activities: ActivityRecord[]; fresh: boolean; today: string; onApply: (next: PlannedSession[]) => void }) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const rec = useMemo(() => { const r = proposeRecalibration(sessions, today); return r.mode === 'none' ? proposeVolume(sessions, activities, today, fresh) : r; }, [sessions, activities, today, fresh]);
  if (rec.mode === 'none' || dismissed) return null;
  const btn = 'px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold';
  return (
    <section aria-label="Recaler mon plan" className="rounded-2xl bg-slate-900 border border-slate-800 p-3 space-y-2 text-xs">
      <p className="text-sm text-slate-200">
        {rec.volume ? (
          <>D’après tes sorties, tu as fait {formatDuration(rec.volume.doneMin * 60)} ces 14 derniers jours pour {formatDuration(rec.volume.plannedMin * 60)} prévues.{' '}
            {rec.mode === 'less' ? 'Alléger les deux semaines à venir de 20 % évite de repartir trop fort.' : 'Ta forme est normale : le plan peut monter de 10 %, pas plus.'}</>
        ) : (
          <>{rec.missed.length > 1 ? `${rec.missed.length} séances prévues ces 7 derniers jours sont sans sortie reçue. Faites sans montre ? Dis-le sur l’accueil.` : '1 séance prévue ces 7 derniers jours est sans sortie reçue. Faite sans montre ? Dis-le sur l’accueil.'}
            {rec.mode === 'lighten' ? ' Sinon, le plus sain est de ne pas les rattraper et d’alléger la semaine qui vient.' : ' Sinon, on peut replacer sur les prochains jours libres.'}</>
        )}
      </p>
      {!open ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen(true)} className={`${btn} border border-sky-500/50 text-sky-300`}>Recaler mon plan</button>
          <button type="button" onClick={() => setDismissed(true)} className={`${btn} bg-slate-800 text-slate-300`}>Plus tard</button>
        </div>
      ) : (
        <div className="space-y-2">
          <ul className="space-y-1">
            {rec.changes.map((c) => (
              <li key={c.id} className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-200">
                <b className="nom">{c.title}</b>{' : '}
                {c.kind === 'move' && <>du {fmtDateFr(c.from)} au {fmtDateFr(c.to!)}</>}
                {c.kind === 'drop' && <>du {fmtDateFr(c.from)}, on l’oublie</>}
                {(c.kind === 'lighten' || c.kind === 'lengthen') && <>le {fmtDateFr(c.from)}, {c.minFrom} min → {c.minTo} min</>}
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
