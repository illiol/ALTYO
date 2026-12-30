import { missedChoice } from '../../domain/dayChoice';
import { dayDiff } from '../../domain/planShape';
import type { PlannedSession } from '../../types/altyo';

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' });
/** « demain », « lundi »… : toujours dans les 7 jours, avant ou après. */
const dayName = (iso: string, today: string) => ({ [-1]: 'hier', 0: 'aujourd’hui', 1: 'demain' } as Record<number, string>)[dayDiff(today, iso)] ?? weekday(iso);
const cap = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;

/**
 * Aujourd'hui : une séance passée n'a reçu aucune sortie. Faite sans montre : elle compte et le plan continue. Pas faite : le plan s'adapte,
 * chaque bouton dit comment. Rien ne change sans une réponse.
 */
export function MissedCard({ sessions, today, onDone, onApply }: { sessions: PlannedSession[]; today: string; onDone: (s: PlannedSession) => void; onApply: (next: PlannedSession[], message: string) => void }) {
  const m = missedChoice(sessions, today);
  if (!m) return null;
  const btn = 'min-h-[48px] px-3 rounded-xl border text-sm font-semibold';
  const { keep } = m, many = m.count > 1;
  return (
    <section aria-label="Séance sans sortie reçue" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <div className="space-y-1">
        <h2 className="text-base font-bold leading-snug">{many ? `${m.count} séances sans sortie reçue : tu les as faites ?` : `${cap(dayName(m.session.date, today))}, « ${m.session.title} » : tu l’as faite ?`}</h2>
        <p className="text-sm text-slate-300">{many
          ? 'Touche celles que tu as faites sans montre : elles compteront. Pour les autres, mieux vaut ne pas rattraper et alléger un peu la semaine qui vient.'
          : `Aucune sortie reçue pour cette séance. ${keep ? 'Faite sans montre, elle compte et le plan continue.' : 'Tes prochains jours sont déjà pris : si elle n’est pas faite, on l’oublie.'}`}</p>
      </div>
      {many ? (
        <ul className="space-y-2">
          {m.missed.map((s) => (
            <li key={s.id} className="flex items-center gap-3">
              <span className="flex-1 min-w-0 text-sm text-slate-200">{cap(dayName(s.date, today))}, « {s.title} »</span>
              <button type="button" onClick={() => onDone(s)} aria-label={`J’ai fait « ${s.title} » sans montre`} className={`${btn} shrink-0 border-sky-500 text-sky-300`}>Faite</button>
            </li>
          ))}
        </ul>
      ) : <button type="button" onClick={() => onDone(m.session)} className={`${btn} w-full border-sky-500 text-sky-300`}>Oui, sans montre</button>}
      <div className="flex gap-2">
        {keep && <button type="button" onClick={() => onApply(keep, many ? 'C’est noté : semaine allégée.' : `Séance replacée : ${dayName(m.to!, today)}.`)} className={`${btn} flex-1 border-slate-600 text-slate-100`}>
          {many ? 'Non, alléger ma semaine' : `Non, la replacer ${dayName(m.to!, today)}`}
        </button>}
        <button type="button" onClick={() => onApply(m.forget, 'C’est noté, on continue.')} className={`${btn} flex-1 border-slate-700 text-slate-200`}>{many ? 'Non, garder le plan' : 'Non, l’oublier'}</button>
      </div>
    </section>
  );
}
