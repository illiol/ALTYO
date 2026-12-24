import { pluriel } from '../lib/pluriel';
import { fmtDateFr } from '../lib/agenda';
import { projectForm, type FormHistory, type FormPoint } from '../domain/loadEngine';
import { tsbVerdict, TONE_TEXT } from '../domain/formeVerdict';
import type { PlannedSession } from '../types/altyo';
import { HelpTip } from './HelpTip';

const W = 400, H = 120, PAD = 8;

/** Forme de fond (bleu) et fatigue récente (orange) ; la partie projetée est en pointillés. */
export function FormeChart({ past, future = [], label }: { past: FormPoint[]; future?: FormPoint[]; label: string }) {
  const all = [...past, ...future];
  if (all.length < 2) return null;
  const max = Math.max(20, ...all.map((p) => Math.max(p.ctl, p.atl))) * 1.1;
  const x = (i: number) => PAD + (i / (all.length - 1)) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - (v / max) * (H - 2 * PAD);
  const line = (key: 'ctl' | 'atl', from: number, to: number) => all.slice(from, to).map((p, i) => `${x(from + i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const split = past.length; // index du premier point projeté
  const todayX = x(split - 1);
  return (
    <div className="space-y-1">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full h-28 rounded-xl bg-slate-950 border border-slate-800">
        <polyline points={line('ctl', 0, split)} fill="none" stroke="rgb(var(--sky-400))" strokeWidth="2" strokeLinejoin="round" />
        <polyline points={line('atl', 0, split)} fill="none" stroke="rgb(var(--amber-400))" strokeWidth="2" strokeLinejoin="round" />
        {future.length > 0 && (
          <>
            <line x1={todayX} y1={PAD} x2={todayX} y2={H - PAD} stroke="rgb(var(--slate-500))" strokeWidth="1" strokeDasharray="2 3" />
            <polyline points={line('ctl', split - 1, all.length)} fill="none" stroke="rgb(var(--sky-400))" strokeWidth="2" strokeDasharray="5 4" />
            <polyline points={line('atl', split - 1, all.length)} fill="none" stroke="rgb(var(--amber-400))" strokeWidth="2" strokeDasharray="5 4" />
          </>
        )}
      </svg>
      <div className="flex justify-between text-xs text-slate-500"><span>{fmtDateFr(all[0].date)}</span>{future.length > 0 && <span>aujourd’hui · pointillés = estimation</span>}<span>{fmtDateFr(all[all.length - 1].date)}</span></div>
      <ul className="flex gap-4 text-xs text-slate-300">
        <li className="flex items-center gap-1"><span className="inline-block w-3 h-1.5 rounded bg-sky-400" aria-hidden="true" />Forme de fond</li>
        <li className="flex items-center gap-1"><span className="inline-block w-3 h-1.5 rounded bg-amber-400" aria-hidden="true" />Fatigue récente</li>
      </ul>
    </div>
  );
}

const frSigned = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Forme › Charge : l'évolution sur 8 semaines. */
export function FormeCurve({ history }: { history: FormHistory | null }) {
  if (!history) {
    return (
      <section aria-label="Évolution de ma forme" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
        <h3 className="text-sm font-semibold">Évolution de ma forme</h3>
        <p className="text-sm text-slate-400">Indisponible : aucune séance récente avec une charge calculable.</p>
      </section>
    );
  }
  const pts = history.points;
  const now = pts[pts.length - 1];
  const ref = pts[pts.length - 29]; // 4 semaines plus tôt
  const enough = history.historyDays >= 56 && ref && ref.ctl > 0;
  const pct = enough ? Math.round(((now.ctl - ref.ctl) / ref.ctl) * 100) : 0;
  return (
    <section aria-label="Évolution de ma forme" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
      <h3 className="text-sm font-semibold">
        Évolution de ma forme (8 semaines)
        <HelpTip label="l’évolution de ma forme">
          Deux courbes jour par jour. La forme de fond (bleu) monte lentement quand tu t’entraînes régulièrement. La fatigue récente (orange) réagit en quelques jours : elle dépasse la forme après une grosse semaine, puis retombe sous elle quand tu te reposes.
        </HelpTip>
      </h3>
      <FormeChart past={pts} label={`Forme de fond ${now.ctl} et fatigue récente ${now.atl} aujourd’hui, sur ${pts.length} jours`} />
      {enough ? (
        <p className="text-sm text-slate-300">
          {pct >= 5 ? `Ta forme de fond a progressé de ${pct} % en 4 semaines.` : pct <= -5 ? `Ta forme de fond a baissé de ${Math.abs(pct)} % en 4 semaines.` : 'Ta forme de fond est stable depuis 4 semaines.'}
        </p>
      ) : (
        <p className="text-sm text-amber-300">Historique de {history.historyDays} jours : il faut environ 8 semaines pour juger une tendance. La courbe se précise avec le temps.</p>
      )}
    </section>
  );
}

/** Plan › Agenda : la fraîcheur estimée le jour de l'objectif, d'après les séances prévues. */
export function PlanForecast({ history, sessions, goalDate }: { history: FormHistory | null; sessions: PlannedSession[]; goalDate?: string }) {
  if (!history || !goalDate) return null;
  const today = history.points[history.points.length - 1].date;
  const future = projectForm(history, sessions, today, goalDate);
  if (!future.length) return null;
  const end = future[future.length - 1];
  const short = history.historyDays < 28;
  const v = short ? null : tsbVerdict(end.tsb);
  const hasPlan = sessions.some((s) => s.status === 'planned' && s.date > today && s.date <= goalDate);
  return (
    <section aria-label="Serai-je frais le jour J ?" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
      <h3 className="text-sm font-semibold">
        Serai-je frais le jour J ?
        <HelpTip label="la prévision du jour J">
          On prolonge tes courbes jusqu’à la date de l’objectif en supposant que tu fais toutes les séances prévues telles qu’elles sont planifiées. La charge de chaque séance est estimée d’après sa durée et sa zone visées : c’est une estimation, pas une mesure. Si tu sautes des séances, tu seras plus frais ; si tu en ajoutes, moins.
        </HelpTip>
      </h3>
      <FormeChart
        past={history.points.slice(-28)}
        future={future}
        label={`Prévision jusqu’au ${fmtDateFr(goalDate)} : forme de fond ${end.ctl}, fatigue récente ${end.atl}, fraîcheur ${frSigned(end.tsb)}`}
      />
      {v ? (
        <p className="text-sm text-slate-300">
          Le {fmtDateFr(goalDate)} (dans {future.length} jour{future.length > 1 ? 's' : ''}), fraîcheur estimée <strong className={TONE_TEXT[v.tone]}>{frSigned(end.tsb)} : {v.label.toLowerCase()}</strong>.{' '}
          {v.tone === 'warn' || v.tone === 'bad' ? 'Tu arriverais fatigué : l’affûtage prévu ne suffit peut-être pas.' : 'Tu arriverais reposé.'}
        </p>
      ) : (
        <p className="text-sm text-amber-300">Trop tôt pour estimer : {pluriel(`${history.historyDays} jour(s)`)} d’historique, il en faut environ 28 pour que la fraîcheur soit fiable.</p>
      )}
      {!hasPlan && <p className="text-sm text-slate-400">Aucune séance prévue d’ici là : la projection suppose un repos complet.</p>}
    </section>
  );
}
