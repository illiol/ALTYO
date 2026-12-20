import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { fmtDateFr, phaseLabel } from '../lib/agenda';
import { planBOf } from '../lib/planB';
import {
  addDays, addMonths, fmtHours, groupByDate, isoWeekNumber, monthGrid, monthLabel, rangeStats, weekDays, yearMonths,
  ZONE_COLOR, type CalView
} from '../lib/planCalendar';
import type { PlannedSession, SportId } from '../types/altyo';

interface Props {
  sessions: PlannedSession[];
  today: string; // AAAA-MM-JJ
  goalDate?: string;
  sportLabel: (sport: SportId) => string;
  targetLine: (sport: SportId, zone: PlannedSession['intensityZone']) => React.ReactNode;
  onToggle: (id: string) => void;
  onNewProgram: () => void;
}

const VIEWS: { id: CalView; label: string }[] = [{ id: 'semaine', label: 'Semaine' }, { id: 'mois', label: 'Mois' }, { id: 'annee', label: 'Année' }];
const STORE_KEY = 'altyo.planCalView';
const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function readView(): CalView {
  try {
    const v = localStorage.getItem(STORE_KEY);
    return v === 'semaine' || v === 'mois' || v === 'annee' ? v : 'mois';
  } catch { return 'mois'; }
}

const ZoneChip: React.FC<{ zone: PlannedSession['intensityZone']; done?: boolean }> = ({ zone, done }) => (
  <span className="inline-block px-1.5 rounded-md text-[11px] font-semibold text-slate-950" style={{ background: ZONE_COLOR[zone] }}>
    {zone}{done ? ' ✓' : ''}
  </span>
);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Onglet Plan › Agenda : séance du jour, séances à venir, puis calendrier semaine / mois / année. */
export const PlanCalendar: React.FC<Props> = ({ sessions, today, goalDate, sportLabel, targetLine, onToggle, onNewProgram }) => {
  const [view, setViewState] = useState<CalView>(readView);
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState<string | null>(null);

  const real = useMemo(() => sessions.filter((s) => s.status !== 'rest'), [sessions]);
  const byDate = useMemo(() => groupByDate(real), [real]);
  const upcoming = useMemo(() => real.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '')), [real, today]);

  const setView = (v: CalView) => {
    setViewState(v);
    try { localStorage.setItem(STORE_KEY, v); } catch { /* stockage indisponible : le choix vaut pour cette ouverture */ }
  };
  const step = (dir: 1 | -1) => setAnchor((a) => (view === 'semaine' ? addDays(a, 7 * dir) : addMonths(a, (view === 'mois' ? 1 : 12) * dir)));

  const focusDate = selected ?? upcoming[0]?.date ?? null;
  const focus = focusDate ? byDate[focusDate] ?? [] : [];
  const focusTitle = selected === null ? 'Ma prochaine séance' : selected === today ? 'Séance du jour' : `Séance du ${fmtDateFr(selected)}`;
  const next = upcoming.filter((s) => s.date !== focusDate).slice(0, 3);

  const pick = (date: string) => setSelected(date);

  const dayButton = (date: string, content: React.ReactNode, label: string) => {
    const list = byDate[date] ?? [];
    return (
      <button
        key={date}
        type="button"
        onClick={() => pick(date)}
        aria-label={`${label} : ${list.length ? `${list.length} séance(s)` : 'aucune séance'}`}
        aria-pressed={selected === date}
        className={`min-h-[44px] rounded-lg py-1 text-xs flex flex-col items-center justify-start gap-0.5 transition ${
          selected === date ? 'bg-emerald-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
        } ${date === today && selected !== date ? 'ring-1 ring-emerald-500' : ''}`}
      >
        {content}
      </button>
    );
  };

  const days = weekDays(anchor);
  const weekStats = rangeStats(real, days[0], days[6]);
  const monthFirst = addMonths(anchor, 0);
  const grid = monthGrid(anchor);
  const monthStats = rangeStats(real, monthFirst, addDays(addMonths(monthFirst, 1), -1));
  const months = yearMonths(anchor, real);
  const maxMin = Math.max(1, ...months.map((m) => m.plannedMin));
  const goalFuture = goalDate && goalDate >= today ? goalDate : null;

  const navTitle =
    view === 'semaine' ? `Semaine ${isoWeekNumber(anchor)} · ${fmtDateFr(days[0])} au ${fmtDateFr(days[6])}`
    : view === 'mois' ? monthLabel(anchor)
    : `${monthLabel(months[0].start)} à ${monthLabel(months[11].start)}`;
  const subtitle =
    view === 'semaine' ? weekStats : view === 'mois' ? monthStats : null;

  return (
    <div className="space-y-4">
      {/* 1. Ma prochaine séance */}
      <section aria-label={focusTitle} className="space-y-2">
        <h3 className="text-[11px] uppercase tracking-wide text-emerald-400 border-b border-slate-800 pb-1">{focusTitle}</h3>
        {focus.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs text-slate-400 space-y-2">
            <p>{selected ? 'Aucune séance prévue ce jour.' : 'Aucune séance à venir.'}</p>
            {selected && upcoming.length > 0 && (
              <button type="button" onClick={() => setSelected(null)} className="px-3 py-2 min-h-[44px] rounded-xl bg-slate-800 text-slate-200 font-semibold">
                Voir ma prochaine séance
              </button>
            )}
          </div>
        ) : (
          focus.map((s) => {
            const target = targetLine(s.sport, s.intensityZone);
            const done = s.status === 'completed';
            return (
              <div key={s.id} className="rounded-2xl bg-slate-900 border border-emerald-500/60 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">
                    {s.date === today ? 'Aujourd’hui' : cap(fmtDateFr(s.date))}
                    {s.startTime ? ` · ${s.startTime}` : ''} · {sportLabel(s.sport)}
                  </span>
                  <ZoneChip zone={s.intensityZone} />
                </div>
                <h4 className="font-semibold text-sm">{s.title}</h4>
                <p className="text-xs text-slate-400">{s.description}</p>
                {typeof target === "string" ? <p className="text-xs text-emerald-300">{target}</p> : target}
                {!done && (
                  <details className="text-xs text-slate-400">
                    <summary className="cursor-pointer min-h-[32px] flex items-center text-amber-300">Plan B : version de {planBOf(s).durationMin} min</summary>
                    <p className="pt-1">{planBOf(s).text}</p>
                  </details>
                )}
                {s.exercises && s.exercises.length > 0 && (
                  <ul aria-label="Exercices" className="text-xs text-slate-300 list-disc pl-4 space-y-0.5">{s.exercises.map((ex, i) => <li key={i}>{ex}</li>)}</ul>
                )}
                <p className="text-xs text-slate-500">{s.targetDurationMin} min · charge {s.targetLoad} · {phaseLabel(s.phase)}</p>
                <button
                  type="button"
                  onClick={() => onToggle(s.id)}
                  className={`w-full px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    done ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-emerald-500 text-slate-950'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {done ? 'Séance faite (toucher pour annuler)' : 'Valider la séance'}
                </button>
              </div>
            );
          })
        )}
      </section>

      {/* 2. À venir */}
      {next.length > 0 && (
        <section aria-label="À venir" className="space-y-1">
          <h3 className="text-[11px] uppercase tracking-wide text-emerald-400 border-b border-slate-800 pb-1">À venir</h3>
          <ul>
            {next.map((s) => (
              <li key={s.id} className="border-b border-slate-800 last:border-0">
                <button type="button" onClick={() => pick(s.date)} className="w-full min-h-[52px] py-2 grid grid-cols-[44px_1fr_auto] items-center gap-2 text-left">
                  <span className="text-center leading-tight">
                    <span className="block text-[11px] text-slate-400">{fmtDateFr(s.date).split(' ')[0]}</span>
                    <span className="block text-base font-semibold">{Number(s.date.slice(8, 10))}</span>
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{s.title}</span>
                    <span className="block text-[11px] text-slate-400">{s.startTime ? `${s.startTime} · ` : ''}{s.targetDurationMin} min · {sportLabel(s.sport)}</span>
                  </span>
                  <ZoneChip zone={s.intensityZone} done={s.status === 'completed'} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Calendrier */}
      <section aria-label="Calendrier" className="space-y-3">
        <h3 className="text-[11px] uppercase tracking-wide text-emerald-400 border-b border-slate-800 pb-1">Calendrier</h3>
        <div role="group" aria-label="Vue du calendrier" className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
              className={`py-2 min-h-[44px] rounded-lg text-xs font-semibold transition ${view === v.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Période précédente" onClick={() => step(-1)} className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center min-w-0">
            <div className="text-sm font-semibold">{navTitle}</div>
            {subtitle && (
              <div className="text-[11px] text-slate-400">
                {subtitle.count === 0
                  ? 'Aucune séance'
                  : `${subtitle.count} séance(s) · ${fmtHours(subtitle.plannedMin)} prévues${subtitle.doneCount ? ` · ${fmtHours(subtitle.doneMin)} validées` : ''}`}
              </div>
            )}
            {view === 'annee' && goalFuture && <div className="text-[11px] text-slate-400">Objectif le {new Date(`${goalFuture}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</div>}
          </div>
          <button type="button" aria-label="Période suivante" onClick={() => step(1)} className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {view === 'semaine' && (
          <div className="grid grid-cols-7 gap-1">
            {days.map((d, i) =>
              dayButton(
                d,
                <>
                  <span className="text-[11px] opacity-70">{DAY_LETTERS[i]}</span>
                  <span className="font-semibold">{Number(d.slice(8, 10))}</span>
                  {(byDate[d] ?? []).slice(0, 2).map((s) => <ZoneChip key={s.id} zone={s.intensityZone} done={s.status === 'completed'} />)}
                </>,
                cap(fmtDateFr(d))
              )
            )}
          </div>
        )}

        {view === 'mois' && (
          <div className="space-y-1">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-500">{DAY_LETTERS.map((l, i) => <span key={i}>{l}</span>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {grid.flat().map((c) =>
                c.inMonth ? (
                  dayButton(
                    c.date,
                    <>
                      <span>{Number(c.date.slice(8, 10))}</span>
                      <span className="flex gap-0.5 flex-wrap justify-center">
                        {(byDate[c.date] ?? []).slice(0, 3).map((s) => <span key={s.id} className="w-1.5 h-1.5 rounded-full" style={{ background: ZONE_COLOR[s.intensityZone] }} />)}
                      </span>
                    </>,
                    cap(fmtDateFr(c.date))
                  )
                ) : (
                  <span key={c.date} aria-hidden="true" className="min-h-[44px]" />
                )
              )}
            </div>
            <p className="text-[11px] text-slate-500">Touchez un jour pour voir son détail en haut.</p>
          </div>
        )}

        {view === 'annee' && (
          <div>
            {months.map((m) => (
              <button
                key={m.start}
                type="button"
                aria-label={`${monthLabel(m.start)} : ${m.count ? `${m.count} séance(s), ${fmtHours(m.plannedMin)}` : 'rien de planifié'}`}
                onClick={() => { setAnchor(m.start); setView('mois'); }}
                className="w-full min-h-[44px] grid grid-cols-[44px_1fr_56px] items-center gap-2 border-b border-slate-800 last:border-0 text-left"
              >
                <span className={`text-xs ${m.start.slice(0, 7) === today.slice(0, 7) ? 'text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                  {new Date(`${m.start}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' })}
                </span>
                <span className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <span className="block h-2 bg-emerald-500" style={{ width: `${(m.plannedMin / maxMin) * 100}%` }} />
                </span>
                <span className="text-xs text-right text-slate-300">{m.count ? fmtHours(m.plannedMin) : '—'}</span>
              </button>
            ))}
            <p className="pt-2 text-[11px] text-slate-500">« — » : rien de planifié ce mois-là. Touchez un mois pour ouvrir sa grille.</p>
          </div>
        )}
      </section>

      {real.length === 0 && (
        <button type="button" onClick={onNewProgram} className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5">
          <Sparkles className="w-4 h-4" /> Créer mon programme
        </button>
      )}
    </div>
  );
};
