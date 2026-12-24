import type { ActivityRecord, PlannedSession } from '../types/altyo';

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type DayState = 'done' | 'planned' | 'none';

/** État de chaque jour de la semaine en cours (lundi → dimanche), calculé sur les données réelles. */
export function weekStates(sessions: PlannedSession[], activities: ActivityRecord[], now = new Date()) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const today = iso(now);
  return DAYS.map((_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const day = iso(d);
    const done = activities.some((a) => a.date.slice(0, 10) === day) || sessions.some((s) => s.date === day && s.status === 'completed');
    const planned = sessions.some((s) => s.date === day && s.status === 'planned');
    const state: DayState = done ? 'done' : planned ? 'planned' : 'none';
    return { day, num: d.getDate(), state, isToday: day === today };
  });
}

const LABEL: Record<DayState, string> = { done: 'séance réalisée', planned: 'séance prévue', none: 'rien de prévu' };

export function WeekStrip({ sessions, activities, onOpen }: { sessions: PlannedSession[]; activities: ActivityRecord[]; onOpen: () => void }) {
  const days = weekStates(sessions, activities);
  return (
    <button type="button" onClick={onOpen} aria-label="Cette semaine, ouvrir l’agenda" className="w-full flex justify-between px-1 text-left tabular-nums">
      {days.map((d, i) => (
        <span key={d.day} className="flex flex-col items-center gap-1 text-xs text-slate-400">
          {DAYS[i]}
          <span
            role="img"
            aria-label={`${DAY_NAMES[i]} ${d.num} : ${LABEL[d.state]}${d.isToday ? ', aujourd’hui' : ''}`}
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
              d.state === 'done'
                ? 'bg-emerald-500 text-slate-950'
                : d.state === 'planned'
                  ? 'border-[1.5px] border-emerald-500 text-emerald-400'
                  : 'border border-dashed border-slate-700 text-slate-500'
            } ${d.isToday ? 'ring-2 ring-emerald-500/40 ring-offset-2 ring-offset-slate-950' : ''}`}
          >
            {d.state === 'done' ? '✓' : d.num}
          </span>
        </span>
      ))}
    </button>
  );
}
