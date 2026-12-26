import { missedChoice } from '../../domain/dayChoice';
import { dayDiff } from '../../domain/planShape';
import type { PlannedSession } from '../../types/altyo';

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' });
/** « demain », « lundi »… : toujours dans les 7 jours, avant ou après. */
const dayName = (iso: string, today: string) => ({ [-1]: 'hier', 0: 'aujourd’hui', 1: 'demain' } as Record<number, string>)[dayDiff(today, iso)] ?? weekday(iso);

/** Aujourd'hui : une séance n'a pas pu se faire. On part de la suite, sans reproche ; rien ne change sans une réponse. */
export function MissedCard({ sessions, today, onApply }: { sessions: PlannedSession[]; today: string; onApply: (next: PlannedSession[], message: string) => void }) {
  const m = missedChoice(sessions, today);
  if (!m) return null;
  const btn = 'flex-1 min-h-[48px] px-2 rounded-xl border text-sm font-semibold';
  const day = dayName(m.session.date, today);
  const { keep } = m;
  return (
    <section aria-label="Séance à replacer" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="space-y-1">
        <h2 className="text-base font-bold leading-snug">{m.count > 1 ? `${m.count} séances n’ont pas pu se faire ces 7 derniers jours.` : `${day[0].toUpperCase()}${day.slice(1)}, « ${m.session.title} » n’a pas pu se faire.`}</h2>
        <p className="text-sm text-slate-300">Ça arrive dans tous les plans. {m.count > 1 ? 'Le mieux est de ne pas les rattraper, et d’alléger un peu la semaine qui vient.' : keep ? 'On la garde ou on l’oublie ?' : 'Tes prochains jours sont déjà pris : on l’oublie ?'}</p>
      </div>
      <div className="flex gap-2">
        {keep && <button type="button" onClick={() => onApply(keep, m.count > 1 ? 'C’est noté : semaine allégée.' : `Séance replacée : ${dayName(m.to!, today)}.`)} className={`${btn} border-sky-500 text-sky-300`}>
          {m.count > 1 ? 'Alléger ma semaine' : `La garder, ${dayName(m.to!, today)}`}
        </button>}
        <button type="button" onClick={() => onApply(m.forget, 'C’est noté, on continue.')} className={`${btn} border-slate-700 text-slate-200`}>{m.count > 1 ? 'Garder le plan' : 'L’oublier'}</button>
      </div>
    </section>
  );
}
