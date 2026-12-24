import { pluriel } from '../lib/pluriel';
import { useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { ActivityRecord, PlannedSession, SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';
import { ageLabel, bilanStats, computeRecords, inTarget, isRecentRecord, plannedHoursByDay, recentRecords, weekPct, weeklyPlannedVsDone, RecordEntry } from '../lib/stats';
import { READINESS_LABEL, buildWeeklySummary, localDay, weekStart } from '../domain/weeklySummary';
import { WeeklySharePanel } from './WeeklySharePanel';

const hms = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`);
const frDate = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fr = (n: number) => n.toLocaleString('fr-FR');

function formatRecord(r: RecordEntry) {
  if (r.unit === 'km') return `${r.value.toFixed(2).replace('.', ',')} km`;
  if (r.unit === 'm') return `${fr(r.value)} m`;
  return hms(r.value);
}

interface Props {
  activities: ActivityRecord[];
  sessions: PlannedSession[];
  onOpenActivity: (id: string) => void;
  readiness: string; // état de récupération, ou « indisponible »
}

const PERIODS = [4, 8, 12] as const;

/** Records personnels par sport et bilan prévu / réalisé (4, 8 ou 12 semaines) : chiffres clés, barres, régularité, tendance. */
export function ProgressPanel({ activities, sessions, onOpenActivity, readiness }: Props) {
  const today = localDay();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(8);
  const [sel, setSel] = useState<number | null>(null); // index dans `weeks` (0 = semaine en cours)
  const [sport, setSport] = useState<SportId | null>(null);
  const records = useMemo(() => computeRecords(activities), [activities]);
  const weeks = useMemo(() => weeklyPlannedVsDone(sessions, activities, today, period), [sessions, activities, today, period]);
  const stats = useMemo(() => bilanStats(weeks), [weeks]);
  const shown = [...weeks].reverse(); // de la plus ancienne à la plus récente, de gauche à droite
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.plannedMin, w.doneMin)));
  const current = records.find((r) => r.sport === sport) ?? records[0];
  const selWeek = sel != null ? weeks[sel] : null;
  const firstDay = useMemo(() => (current ? activities.filter((a) => a.sport === current.sport).map((a) => a.date.slice(0, 10)).sort()[0] : undefined), [activities, current]);
  const start = weekStart(today);
  const cur = useMemo(() => buildWeeklySummary(activities, start), [activities, start]);
  const planDays = useMemo(() => plannedHoursByDay(sessions, start), [sessions, start]);
  const recent = useMemo(() => recentRecords(records, 3), [records]);
  const dayMax = Math.max(0.5, ...cur.dayHours, ...planDays);
  const todayIdx = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
  const thisWeek = weeks[0];
  const SPORT_BG = ['bg-emerald-400', 'bg-sky-400', 'bg-amber-400'];
  const hh = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

  const tile = 'rounded-xl bg-slate-900 border border-slate-800 p-3';
  const chip = (on: boolean) => `px-3 py-2 min-h-[44px] rounded-lg border text-xs font-semibold ${on ? 'bg-sky-500/[0.14] text-sky-400 border-sky-500' : 'border-transparent bg-slate-800 text-slate-300'}`;
  const R = 34, C = 2 * Math.PI * R;
  const reg = stats.regularityPct;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3" aria-label="Cette semaine">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Cette semaine · {cur.label.replace('Semaine du ', '')}</h3>
          <span className="text-xs text-slate-400">Forme : {READINESS_LABEL[readiness] ?? 'indisponible'}</span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-xs text-slate-400">
          <span><strong className="block font-display text-base text-slate-100">{thisWeek?.plannedSessions ? `${thisWeek.completedSessions}/${thisWeek.plannedSessions}` : cur.sessions}</strong>{thisWeek?.plannedSessions ? 'séances validées' : 'sortie(s)'}</span>
          <span><strong className="block font-display text-base text-slate-100">{cur.hours ? hh(cur.hours) : '—'}</strong>{thisWeek?.plannedMin ? `sur ${hh(thisWeek.plannedMin / 60)} prévues` : 'de sport'}</span>
          <span><strong className="block font-display text-base text-slate-100">{cur.km ? `${fr(Math.round(cur.km * 10) / 10)} km` : '—'}</strong>distance</span>
          <span><strong className="block font-display text-base text-slate-100">{cur.gainM ? `${fr(Math.round(cur.gainM))} m` : '—'}</strong>D+</span>
        </div>
        <div className="flex gap-1.5 items-end h-20" role="img" aria-label={`Heures par jour cette semaine : ${cur.dayHours.map((h, i) => `${'LMMJVSD'[i]} ${hh(h)}${planDays[i] ? ` sur ${hh(planDays[i])} prévues` : ''}`).join(', ')}`}>
          {cur.dayHours.map((h, i) => (
            <div key={i} className="flex-1 h-full flex flex-col items-center gap-1">
              <div className="relative w-full flex-1 flex items-end">
                {planDays[i] > 0 && <div className="absolute inset-x-0 bottom-0 rounded-md border border-dashed border-slate-600" style={{ height: `${(planDays[i] / dayMax) * 100}%` }} />}
                <div className={`relative w-3/5 mx-auto rounded-md ${i === todayIdx ? 'bg-altyo-gold' : 'bg-emerald-500'}`} style={{ height: `${(h / dayMax) * 100}%` }} />
              </div>
              <span className={`text-xs ${i === todayIdx ? 'text-slate-100 font-semibold' : 'text-slate-400'}`}>{'LMMJVSD'[i]}</span>
            </div>
          ))}
        </div>
        {cur.bySport.length > 0 ? (
          <div className="space-y-1">
            <div className="flex h-1.5 rounded-full overflow-hidden bg-slate-800" aria-hidden="true">
              {cur.bySport.map((s, i) => <span key={s.sport} className={SPORT_BG[i]} style={{ width: `${(s.hours / cur.hours) * 100}%` }} />)}
            </div>
            <p className="text-sm text-slate-400">{cur.bySport.map((s) => `${s.label} ${hh(s.hours)}`).join(' · ')}</p>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Aucune sortie cette semaine pour l’instant.{planDays.some((h) => h > 0) ? ' Le prévu est en pointillé.' : ''}</p>
        )}
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-slate-300 min-h-[44px] flex items-center">Partager le bilan en image 9:16</summary>
          <WeeklySharePanel activities={activities} readiness={readiness} />
        </details>
      </section>

      {recent.length > 0 && (
        <section aria-label="Records récents" className="space-y-2">
          <h3 className="text-sm font-semibold">Records récents</h3>
          <ul className="grid grid-cols-3 gap-2">
            {recent.map((r) => (
              <li key={`${r.sport}-${r.label}`}>
                <button type="button" onClick={() => onOpenActivity(r.activityId)} title={`${r.activityTitle} — ${r.date.slice(0, 10)}`} className="w-full h-full min-h-[44px] text-left rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-600 p-2.5">
                  <div className="text-xs text-slate-400 leading-tight">{r.label} · {getSportById(r.sport).label}</div>
                  <div className="font-display text-base font-bold">{formatRecord(r)}</div>
                  <div className="text-xs text-slate-500">{isRecentRecord(r.date, today) ? <span className="text-emerald-300">Nouveau · </span> : null}{frDate(r.date)}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Records de tous les temps" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-1.5"><Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" /> Records de tous les temps</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sport des records">
            {records.map((sr) => (
              <button key={sr.sport} type="button" aria-pressed={current?.sport === sr.sport} onClick={() => setSport(sr.sport)} className={chip(current?.sport === sr.sport)}>
                {getSportById(sr.sport).label}
              </button>
            ))}
          </div>
        </div>
        {!current && <p className="text-sm text-slate-400">Importe ou enregistre une activité pour voir tes records.</p>}
        {current && (
          <>
            <p className="text-sm text-slate-400">
              {pluriel(`${current.count} activité(s)`)} {getSportById(current.sport).label}
              {firstDay ? ` depuis le ${new Date(`${firstDay}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : ''}
            </p>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {current.records.map((r) => (
                <li key={r.label}>
                  <button
                    type="button" onClick={() => onOpenActivity(r.activityId)} title={`${r.activityTitle} — ${r.date.slice(0, 10)}`}
                    className="w-full h-full min-h-[44px] text-left rounded-xl bg-slate-800/60 border border-slate-800 hover:border-slate-600 p-3"
                  >
                    <div className="flex items-center justify-between gap-1 text-xs text-slate-400">
                      <span>{r.label}</span>
                      {isRecentRecord(r.date, today) && <span className="rounded-md bg-emerald-500/20 text-emerald-300 px-1.5">Nouveau</span>}
                    </div>
                    <div className="font-display text-xl font-bold my-0.5">{formatRecord(r)}</div>
                    <div className="text-xs text-slate-500">{frDate(r.date)}{ageLabel(r.date, today) ? ` · ${ageLabel(r.date, today)}` : ''}</div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="flex gap-1.5" role="group" aria-label="Période du bilan">
        {PERIODS.map((p) => (
          <button key={p} type="button" aria-pressed={period === p} onClick={() => { setPeriod(p); setSel(null); }} className={chip(period === p)}>{p} semaines</button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ['Temps réalisé', stats.doneMin ? hm(stats.doneMin) : 'indisponible'],
          ['Distance', stats.doneKm ? `${fr(stats.doneKm)} km` : 'indisponible'],
          ['Dénivelé positif', stats.doneElevationM ? `${fr(stats.doneElevationM)} m` : 'indisponible'],
          ['Semaines dans la cible', stats.weeksCounted ? `${stats.weeksInTarget} sur ${stats.weeksCounted}` : 'indisponible']
        ].map(([l, v]) => (
          <div key={l} className={tile}>
            <div className="text-xs text-slate-400">{l}</div>
            <div className="font-display text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3" aria-label="Prévu et réalisé">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Prévu et réalisé</h3>
          <p className="text-sm text-slate-400 flex flex-wrap items-center gap-3">
            <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-slate-700 mr-1" />prévu</span>
            <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500 mr-1" />80 à 120 %</span>
            <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500 mr-1" />hors cible</span>
            <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-sky-400/60 mr-1" />en cours ou sans prévu</span>
          </p>
        </div>
        <div className="flex gap-1.5 items-end h-36">
          {shown.map((w) => {
            const i = weeks.indexOf(w);
            const pct = weekPct(w, i === 0);
            const col = pct == null ? 'bg-sky-400/60' : inTarget(pct) ? 'bg-emerald-500' : 'bg-amber-500';
            return (
              <button
                key={w.week} type="button" aria-label={`Semaine du ${frDate(w.week)}`} aria-pressed={sel === i} onClick={() => setSel(sel === i ? null : i)}
                className={`flex-1 h-full min-w-0 flex flex-col justify-end items-center gap-1 rounded-lg p-0.5 ${sel === i ? 'ring-2 ring-emerald-400' : ''}`}
              >
                <div className="relative w-full flex-1 flex items-end">
                  <div className="absolute inset-x-0 bottom-0 rounded-md bg-slate-700" style={{ height: `${(w.plannedMin / max) * 100}%` }} />
                  <div className={`relative w-3/5 mx-auto rounded-md ${col}`} style={{ height: `${(w.doneMin / max) * 100}%` }} />
                </div>
                <span className="text-xs text-slate-400">{w.week.slice(8, 10)}/{w.week.slice(5, 7)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-sm text-slate-300 min-h-[2.25rem]" role="status">
          {selWeek ? (
            <>
              <strong>Semaine du {frDate(selWeek.week)}</strong> · séances {selWeek.plannedSessions ? `${selWeek.completedSessions}/${selWeek.plannedSessions}` : '—'} · prévu {selWeek.plannedMin ? hm(selWeek.plannedMin) : '—'} · réalisé {selWeek.doneMin ? hm(selWeek.doneMin) : '—'}
              {weekPct(selWeek, sel === 0) != null && ` (${weekPct(selWeek, sel === 0)} %)`} · {selWeek.doneKm ? `${fr(selWeek.doneKm)} km` : '— km'} · {selWeek.doneElevationM ? `+${fr(selWeek.doneElevationM)} m` : '— D+'}
              {sel === 0 && ' · semaine en cours'}
            </>
          ) : (
            <span className="text-slate-500">Touche une barre pour voir le détail de la semaine. Réalisé = activités enregistrées dans la semaine.</span>
          )}
        </p>
      </section>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className={`${tile} flex items-center gap-4`}>
          <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={reg != null ? `Séances validées : ${stats.sessionsDone} sur ${stats.sessionsPlanned}` : 'Régularité indisponible'}>
            <circle cx="42" cy="42" r={R} fill="none" className="stroke-slate-800" strokeWidth="9" />
            {reg != null && <circle cx="42" cy="42" r={R} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(Math.min(100, reg) / 100) * C} ${C}`} transform="rotate(-90 42 42)" />}
            <text x="42" y="47" textAnchor="middle" fontSize="16" fontWeight="600" className="fill-slate-100">{reg != null ? `${reg} %` : '—'}</text>
          </svg>
          <div className="text-xs space-y-1">
            <div className="text-sm font-semibold">Régularité</div>
            <p className="text-slate-400">{reg != null ? `${stats.sessionsDone} séances validées sur ${stats.sessionsPlanned} prévues (semaines terminées)` : 'Indisponible : aucune séance prévue sur la période.'}</p>
            {stats.weeksCounted > 0 && <p className="text-slate-400">Série en cours : {stats.streak} semaine{stats.streak > 1 ? 's' : ''} dans la cible</p>}
          </div>
        </div>
        <div className={tile}>
          <div className="text-sm font-semibold mb-1">Dénivelé par semaine</div>
          <svg viewBox="0 0 200 50" width="100%" height="50" role="img" aria-label="Courbe du dénivelé hebdomadaire" preserveAspectRatio="none">
            {(() => {
              const v = shown.slice(0, -1).map((w) => w.doneElevationM) /* semaine en cours exclue : inachevée */, top = Math.max(1, ...v);
              const pts = v.map((y, k) => `${v.length > 1 ? 4 + (k * 192) / (v.length - 1) : 100} ${46 - (y / top) * 40}`);
              return <>
                <path d={`M${pts.join(' L')}`} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </>;
            })()}
          </svg>
          <p className="text-sm text-slate-400">
            {stats.elevationTrendPct == null ? 'Tendance indisponible : au moins 4 semaines terminées avec du dénivelé sont nécessaires.' : `${stats.elevationTrendPct >= 0 ? 'En hausse' : 'En baisse'} de ${Math.abs(stats.elevationTrendPct)} % (semaines récentes contre plus anciennes)`}
          </p>
        </div>
      </div>

    </div>
  );
}
