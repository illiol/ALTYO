import { useMemo, useState } from 'react';
import { SegmentedTabs } from '../../components/SegmentedTabs';
import { getSportById } from '../../data/sportsCatalog';
import { toIso, weekStart } from '../../domain/planCalendar';
import { buildWeeklySummary } from '../../domain/weeklySummary';
import { formatClock, formatDuration, formatNumber, formatPace } from '../../lib/format';
import { shortDate } from '../../lib/journal';
import { pluriel } from '../../lib/pluriel';
import { STANDARD_DISTANCES, bilanStats, computeRecords, effortHistory, inTarget, isRecentRecord, plannedHoursByDay, weekPct, weeklyPlannedVsDone, type RecordEntry } from '../../lib/stats';
import type { ActivityRecord, PlannedSession, SportId } from '../../types/altyo';
import { ACC, Barres, Courbes, Jauge, Legende, MUT, Stat, Tableau, Titre, card } from './dessin';

interface Props { kind: string; activities: ActivityRecord[]; sessions: PlannedSession[]; onOpen: (id: string) => void }
const PERIODS = [4, 8, 12] as const;
const km = (v: number) => (v ? `${formatNumber(v, 0)} km` : '—'), m = (v: number) => (v ? `${formatNumber(v, 0)} m` : '—'), h = (min: number) => (min ? formatDuration(min * 60) : '—');
const value = (r: RecordEntry) => (r.unit === 's' ? (r.label.startsWith('Plus longue') ? formatDuration(r.value) : formatClock(r.value)) : `${formatNumber(r.value, 1)} ${r.unit}`);
const New = () => <span className="ml-1.5 px-1.5 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold">Nouveau</span>;
const name = (r: RecordEntry) => r.label.replace('Meilleur ', '');

/** Journal › Progrès, présentations des templates v6. Mêmes calculs que l'écran classique (src/lib/stats.ts). */
export function Progres({ kind, activities, sessions, onOpen }: Props) {
  const today = toIso(), start = weekStart(today);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(8);
  const [sport, setSport] = useState<SportId | null>(null);
  const weeks = useMemo(() => weeklyPlannedVsDone(sessions, activities, today, period), [sessions, activities, today, period]);
  const st = useMemo(() => bilanStats(weeks), [weeks]);
  const records = useMemo(() => (kind === 'tableau' || kind === 'records' ? computeRecords(activities) : []), [kind, activities]);
  const cur = records.find((r) => r.sport === sport) ?? records[0];
  const goalDist = [10, 5, 1].map((d) => STANDARD_DISTANCES.find((x) => x.km === d)!).find((d) => cur?.records.some((r) => r.label === `Meilleur ${d.label}`));
  const efforts = useMemo(() => (kind === 'records' && cur && goalDist ? effortHistory(activities, cur.sport, goalDist.km) : []), [kind, activities, cur, goalDist]);
  const shown = [...weeks].reverse(), done = weeks.slice(1);
  const tabs = <SegmentedTabs label="Période du bilan" value={period} onChange={setPeriod} tabs={PERIODS.map((p) => ({ id: p, label: `${p} semaines` }))} />;
  const wk = (w: { week: string }) => shortDate(w.week).replace('.', '');

  if (!activities.length) return <p className="text-sm text-slate-400">Importe ou enregistre une sortie pour voir tes progrès.</p>;

  if (kind === 'records') return (
    <div className="space-y-5">
      {records.length > 1 && <SegmentedTabs label="Sport des records" value={cur.sport} onChange={setSport} tabs={records.slice(0, 4).map((r) => ({ id: r.sport, label: getSportById(r.sport).label.split(' & ')[0] }))} />}
      <Titre note={pluriel(`${cur.count} sortie(s)`)}>Records personnels</Titre>
      <div className="grid grid-cols-2 gap-2.5">
        {(cur.records.some((r) => r.label.startsWith('Meilleur')) ? cur.records.filter((r) => /Meilleur (5|10) km/.test(r.label)) : cur.records.slice(0, 2)).map((r) => (
          <button key={r.label} type="button" onClick={() => onOpen(r.activityId)} className={`${card} text-left`}><span className="text-sm text-slate-400">{name(r)}{isRecentRecord(r.date, today) && <New />}</span><span className="block font-display text-2xl font-bold tabular-nums">{value(r)}</span><span className="text-sm text-slate-400">{shortDate(r.date)}</span></button>
        ))}
      </div>
      <Tableau head={['Épreuve', 'Record', 'Allure', 'Date']} rows={cur.records.map((r) => {
        const d = STANDARD_DISTANCES.find((x) => r.label === `Meilleur ${x.label}`);
        return [<button key="b" type="button" onClick={() => onOpen(r.activityId)} className="min-h-[44px] -my-2 text-left underline underline-offset-2 decoration-slate-600">{name(r)}</button>, value(r), d ? formatPace(r.value / 60 / d.km) : '—', shortDate(r.date)];
      })} />
      {efforts.length > 1 && goalDist && (
        <section className="space-y-2" aria-label={`Évolution sur ${goalDist.label}`}>
          <Titre note="minutes">{goalDist.label}, {efforts.length} dernières sorties</Titre>
          <Courbes label={`Meilleur temps sur ${goalDist.label} dans chaque sortie : ${efforts.map((e) => `${shortDate(e.date)} ${formatClock(e.sec)}`).join(', ')}`} series={[{ v: efforts.map((e) => e.sec / 60), color: ACC, fill: true }]} min={Math.floor(Math.min(...efforts.map((e) => e.sec / 60)) - 1)} labels={efforts.map((e, i) => (i % Math.ceil(efforts.length / 4) === 0 || i === efforts.length - 1 ? shortDate(e.date).replace('.', '') : ''))} />
          <p className="text-sm text-slate-400">Meilleur passage de {goalDist.label} à l’intérieur de chaque sortie, terrain et effort non corrigés. Plus bas, c’est plus rapide.</p>
        </section>
      )}
    </div>
  );

  if (kind === 'courbes') return (
    <div className="space-y-5">
      {tabs}
      {([['Distance', km(st.doneKm), 'doneKm', 1], ['Dénivelé', m(st.doneElevationM), 'doneElevationM', 1], ['Temps', h(st.doneMin), 'doneMin', 60]] as const).map(([l, sum, k, div]) => (
        <section key={l} aria-label={l} className="space-y-1"><Titre note={`${sum} en ${period} semaines`}>{l}</Titre>
          <Courbes h={78} unit={div === 60 ? ' h' : ''} label={`${l} par semaine : ${shown.map((w) => `${wk(w)} ${formatNumber(w[k] / div, 1)}`).join(', ')}`} series={[{ v: shown.map((w) => w[k] / div), color: ACC, fill: true }]} labels={shown.map((w, i) => (i % Math.ceil(shown.length / 4) === 0 && i < shown.length - 2 ? wk(w) : i === shown.length - 1 ? 'en cours' : ''))} /></section>
      ))}
    </div>
  );

  if (kind === 'semaine') {
    const s = buildWeeklySummary(activities, start), plan = plannedHoursByDay(sessions, start), idx = Math.round((Date.parse(today) - Date.parse(start)) / 86400000), w0 = weeks[0], n = done.length || 1;
    const avg = (f: (w: (typeof weeks)[number]) => number) => done.reduce((t, w) => t + f(w), 0) / n;
    return (
      <div className="space-y-5">
        <Titre note={s.label.replace('Semaine du ', '')}>Cette semaine</Titre>
        <div className="grid grid-cols-4 gap-2"><Stat v={w0.plannedSessions ? `${w0.completedSessions} sur ${w0.plannedSessions}` : s.sessions} l="séances" /><Stat v={h(s.hours * 60)} l={w0.plannedMin ? `sur ${formatDuration(w0.plannedMin * 60)}` : 'de sport'} /><Stat v={km(s.km)} l="distance" /><Stat v={m(s.gainM)} l="dénivelé" /></div>
        <Barres unit=" h" label={`Heures par jour : ${s.dayHours.map((v, i) => `${'LMMJVSD'[i]} ${formatDuration(v * 3600)}`).join(', ')}`} data={s.dayHours.map((v, i) => ({ label: 'LMMJVSD'[i], v, plan: plan[i], on: i === idx }))} />
        <Legende items={[{ color: ACC, text: 'réalisé' }, { color: MUT, text: 'prévu', dash: true }]} />
        <Titre>Semaines précédentes</Titre>
        <Tableau head={['Semaine', 'Temps', 'Distance', 'Dénivelé']} rows={done.slice(0, 7).map((w) => [wk(w), h(w.doneMin), km(w.doneKm), m(w.doneElevationM)])} foot={['Moyenne', h(avg((w) => w.doneMin)), km(avg((w) => w.doneKm)), m(avg((w) => w.doneElevationM))]} />
      </div>
    );
  }

  if (kind === 'regularite') {
    const pct = st.weeksCounted ? Math.round((st.weeksInTarget / st.weeksCounted) * 100) : null, C = 2 * Math.PI * 30;
    return (
      <div className="space-y-5">
        {tabs}
        <div className={`${card} flex items-center gap-4`}>
          <svg width="78" height="78" viewBox="0 0 78 78" className="shrink-0" aria-hidden="true"><circle cx="39" cy="39" r="30" fill="none" stroke="rgb(var(--slate-700))" strokeWidth="8" />{pct !== null && <circle cx="39" cy="39" r="30" fill="none" stroke={ACC} strokeWidth="8" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 39 39)" />}<text x="39" y="44" textAnchor="middle" fontSize="15" fontWeight="700" fill="rgb(var(--slate-50))">{pct !== null ? `${pct} %` : '—'}</text></svg>
          <div><h3 className="text-lg font-bold leading-tight">{st.weeksCounted ? pluriel(`${st.weeksInTarget} semaine(s) sur ${st.weeksCounted} dans la cible`) : 'Pas encore de semaine prévue terminée'}</h3><p className="text-sm text-slate-400">Entre 80 et 120 % du temps prévu.</p></div>
        </div>
        <Titre note="temps fait sur temps prévu">Prévu et réalisé</Titre>
        <ul className="divide-y divide-slate-800">
          {weeks.map((w, i) => {
            const p = weekPct(w, i === 0), ok = inTarget(p);
            return (
              <li key={w.week} className="grid grid-cols-[60px_1fr_48px_72px] items-center gap-2 py-3 text-sm">
                <span>{wk(w)}</span><Jauge pct={p ?? 0} color={p === null || i === 0 || ok ? ACC : 'rgb(var(--altyo-danger))'} /><span className="text-right font-semibold tabular-nums">{p !== null ? `${p} %` : '—'}</span>
                <span className={`text-right ${i === 0 || p === null ? 'text-slate-400' : ok ? 'text-altyo-ok' : 'text-rose-400'}`}>{i === 0 ? 'en cours' : p === null ? 'rien prévu' : ok ? 'tenue' : p < 80 ? 'trop peu' : 'trop'}</span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  // Tableau de bord
  const counted = done.filter((w) => w.plannedMin > 0), rate = counted.length ? Math.round((counted.reduce((t, w) => t + w.doneMin, 0) / counted.reduce((t, w) => t + w.plannedMin, 0)) * 100) : null;
  const recent = records.flatMap((s) => s.records.filter((r) => r.label.startsWith('Meilleur') || r.unit !== 's').map((r) => ({ ...r, sport: s.sport }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  return (
    <div className="space-y-5">
      {tabs}
      <div className="grid grid-cols-3 gap-2">
        {([[h(done.reduce((t, w) => t + w.doneMin, 0) / (done.length || 1)), 'par semaine, en moyenne'], [rate !== null ? `${rate} %` : '—', 'du temps prévu'], [st.weeksCounted ? `${st.weeksInTarget} sur ${st.weeksCounted}` : '—', 'semaines tenues']] as const).map(([v, l]) => <div key={l} className="rounded-xl bg-slate-900 border border-slate-800 p-3"><Stat v={v} l={l} /></div>)}
      </div>
      <Titre note="heures par semaine">Prévu et réalisé</Titre>
      <Barres unit=" h" label={`Heures par semaine : ${shown.map((w) => `${wk(w)} ${formatDuration(w.doneMin * 60)}${w.plannedMin ? ` sur ${formatDuration(w.plannedMin * 60)}` : ''}`).join(', ')}`} data={shown.map((w, i) => ({ label: period === 4 || i % 2 === shown.length % 2 || i === shown.length - 1 ? wk(w).replace(/ .*/, '') + (i === 0 || w.week.slice(8) <= '07' ? ` ${wk(w).split(' ')[1]}` : '') : '', v: w.doneMin / 60, plan: w.plannedMin / 60, on: i === shown.length - 1 }))} />
      <Legende items={[{ color: ACC, text: 'réalisé' }, { color: MUT, text: 'prévu', dash: true }]} />
      <Titre>Derniers records</Titre>
      <ul className="divide-y divide-slate-800">{recent.map((r) => <li key={r.sport + r.label}><button type="button" onClick={() => onOpen(r.activityId)} className="w-full min-h-[52px] flex items-center gap-3 text-left"><span className="flex-1">{name(r)}{isRecentRecord(r.date, today) && <New />}<span className="block text-xs text-slate-400">{getSportById(r.sport).label}</span></span><span className="font-bold tabular-nums">{value(r)}</span><span className="w-16 text-right text-sm text-slate-400">{shortDate(r.date)}</span></button></li>)}</ul>
    </div>
  );
}
