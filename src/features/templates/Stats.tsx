import { useMemo, useState } from 'react';
import { FormeEnClair } from '../../components/FormeEnClair';
import { PeriodCompareCard } from '../../components/PeriodCompareCard';
import { SegmentedTabs } from '../../components/SegmentedTabs';
import { getSportById } from '../../data/sportsCatalog';
import type { TrainingMetricsSummary } from '../../domain/coachingEngine';
import { HR_ZONES, formHistory, hrAt, hrZoneSeconds, type HrRef } from '../../domain/loadEngine';
import { ZONE_COLOR, addDays, toIso } from '../../domain/planCalendar';
import { trendPct } from '../../domain/weeklySummary';
import { formatDuration, formatNumber } from '../../lib/format';
import { shortDate } from '../../lib/journal';
import { monthlyTotals, yearCompare, type MonthTotals, type YearTotals } from '../../lib/stats';
import type { ActivityRecord, SportId } from '../../types/altyo';
import { ACC, Barres, Courbes, Jauge, LINE, Legende, MUT, Stat, TXT, Tableau, Titre, card } from './dessin';

interface Props { kind: string; activities: ActivityRecord[]; metrics: TrainingMetricsSummary; hrRef?: HrRef }
const FOND = 'rgb(var(--fond, var(--sky-500)))'; // un accent rouge se confondrait avec la fatigue
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const Ecart = ({ d }: { d: number | null }) => (d === null ? <span className="text-slate-400">—</span> : <span className={d > 0 ? 'text-altyo-ok' : d < 0 ? 'text-amber-400' : ''}>{signed(d)} %</span>);
const MOIS = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString('fr-FR', { month: 'long' }));
const MOIS_COURT = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString('fr-FR', { month: 'short' }));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ZONE_NAME = ['Récupération', 'Endurance', 'Soutenu', 'Seuil', 'Intense'];

/** Temps par zone et par sport des 7 derniers jours, aujourd'hui compris. */
export function septJours(activities: ActivityRecord[], hrRef: HrRef | undefined, today: string) {
  const list = activities.filter((a) => a.date.slice(0, 10) > addDays(today, -7) && a.date.slice(0, 10) <= today), zones = [0, 0, 0, 0, 0], sports = new Map<SportId, number>();
  for (const a of list) {
    const z = hrZoneSeconds(a, hrRef);
    if (z) HR_ZONES.forEach((k, i) => { zones[i] += z[k]; });
    sports.set(a.sport, (sports.get(a.sport) ?? 0) + (a.durationSec || 0));
  }
  return { zones, total: zones.reduce((t, v) => t + v, 0), sports: [...sports].sort((a, b) => b[1] - a[1]) };
}

function Intensites({ zones, total }: { zones: number[]; total: number }) {
  if (!total) return <p className="text-sm text-slate-400">Aucune donnée de fréquence cardiaque sur les 7 derniers jours (ou FC max inconnue : renseigne-la dans Profil).</p>;
  return <ul className="space-y-2.5">{zones.map((v, i) => <li key={i} className="grid grid-cols-[56px_1fr_44px] items-center gap-2 text-sm"><span>Zone {i + 1}</span><Jauge pct={(v / total) * 100} color={ZONE_COLOR[HR_ZONES[i]]} /><span className="text-right font-semibold tabular-nums">{Math.round((v / total) * 100)} %</span></li>)}</ul>;
}

/** Journal › Statistiques, présentations des templates v6. Les chiffres de charge n'apparaissent qu'après 28 jours, comme sur l'écran classique. */
export function Stats({ kind, activities, metrics, hrRef }: Props) {
  const today = toIso(), year = Number(today.slice(0, 4));
  const [span, setSpan] = useState<42 | 84 | 182>(84);
  const [what, setWhat] = useState<'km' | 'elevM' | 'min'>('km');
  const week = useMemo(() => septJours(activities, hrRef, today), [activities, hrRef, today]);
  const enough = metrics.historyDays >= 28;
  const hist = useMemo(() => (kind === 'forme' && enough ? formHistory(activities, hrRef, span) : null), [kind, enough, activities, hrRef, span]);
  const months = useMemo(() => (kind === 'mois' || kind === 'annee' ? { cur: monthlyTotals(activities, year), prev: monthlyTotals(activities, year - 1) } : null), [kind, activities, year]);
  const yc = useMemo(() => (months ? yearCompare(activities, today) : null), [months, activities, today]);
  const fmt = (k: 'km' | 'elevM' | 'min', v: number) => (!v ? '—' : k === 'min' ? formatDuration(v * 60) : `${formatNumber(v, 0)} ${k === 'km' ? 'km' : 'm'}`);
  const axis = (v: number) => (what === 'min' ? v / 60 : v);
  const metric = <SegmentedTabs label="Mesure" value={what} onChange={setWhat} tabs={[{ id: 'km', label: 'Distance' }, { id: 'elevM', label: 'Dénivelé' }, { id: 'min', label: 'Temps' }] as const} />;
  const forme = enough && metrics.ctl !== null && metrics.atl !== null && metrics.tsb !== null
    ? { ctl: Math.round(metrics.ctl), atl: Math.round(metrics.atl), tsb: Math.round(metrics.tsb), acwr: metrics.acwr } : null;

  if (kind === 'forme') {
    if (!hist || !forme) return <FormeEnClair metrics={metrics} />;
    const p = hist.points, back = p[p.length - 8], step = Math.max(1, Math.ceil(p.length / 14)), bars = p.filter((_, i) => (p.length - 1 - i) % step === 0), bm = Math.max(1, ...bars.map((b) => Math.abs(b.tsb)));
    const lo = Math.max(0, Math.floor((Math.min(...p.map((x) => Math.min(x.ctl, x.atl))) - 5) / 10) * 10);
    return (
      <div className="space-y-5">
        <SegmentedTabs label="Période de la courbe" value={span} onChange={setSpan} tabs={[{ id: 42, label: '6 semaines' }, { id: 84, label: '12 semaines' }, { id: 182, label: '6 mois' }] as const} />
        <Titre>Courbe de forme</Titre>
        <Courbes h={140} min={lo} label={`Forme de fond ${forme.ctl} et fatigue récente ${forme.atl} aujourd’hui, sur ${p.length} jours`} series={[{ v: p.map((x) => x.ctl), color: FOND, fill: true }, { v: p.map((x) => x.atl), color: 'rgb(var(--altyo-danger))' }]} labels={p.map((x, i) => (i === 0 || i === p.length - 1 || i === Math.round(p.length / 2) ? shortDate(x.date) : ''))} />
        <Legende items={[{ color: FOND, text: 'forme de fond' }, { color: 'rgb(var(--altyo-danger))', text: 'fatigue récente' }]} />
        <Titre note="positif : reposé">Fraîcheur</Titre>
        <svg viewBox="0 0 360 90" className="w-full h-auto" role="img" aria-label={`Fraîcheur, de ${signed(Math.min(...p.map((x) => x.tsb)))} à ${signed(Math.max(...p.map((x) => x.tsb)))}`}>
          {bars.map((b, i) => { const hh = (Math.abs(b.tsb) / bm) * 40, w = 330 / bars.length; return <rect key={i} x={30 + i * w + w * 0.15} width={w * 0.7} y={b.tsb >= 0 ? 45 - hh : 45} height={Math.max(1, hh)} fill={b.tsb >= 0 ? 'rgb(var(--altyo-ok))' : 'rgb(var(--altyo-danger))'} />; })}
          <path d="M30 45H360" stroke={LINE} /><text x="24" y="14" fontSize="12" textAnchor="end" fill={MUT}>+{bm}</text><text x="24" y="86" fontSize="12" textAnchor="end" fill={MUT}>−{bm}</text>
        </svg>
        <div className="grid grid-cols-3 gap-2">
          {([['Fond', forme.ctl, back && forme.ctl - back.ctl], ['Fatigue', forme.atl, back && forme.atl - back.atl], ['Fraîcheur', forme.tsb, back && forme.tsb - back.tsb]] as const).map(([l, v, d]) => <div key={l} className="rounded-xl bg-slate-900 border border-slate-800 p-3"><div className="text-sm text-slate-400">{l}</div><div className="font-display text-xl font-bold">{l === 'Fraîcheur' ? signed(v) : v}</div>{d !== undefined && <div className="text-xs text-slate-400">{signed(d)} en 7 jours</div>}</div>)}
        </div>
      </div>
    );
  }

  if (kind === 'mois' && months && yc) {
    const now = Number(today.slice(5, 7)) - 1, past = months.cur.slice(0, now), sum = yc.current[what], used = past.filter((x) => x.count);
    const mean = used.length ? used.reduce((t, x) => t + axis(x[what]), 0) / used.length : undefined;
    return (
      <div className="space-y-5">
        {metric}
        <div className="flex items-end justify-between gap-3"><div><p className="text-sm text-slate-400">{{ km: 'Distance', elevM: 'Dénivelé', min: 'Temps' }[what]} en {year}</p><p className="font-display text-4xl font-bold leading-tight tabular-nums">{fmt(what, sum)}</p></div><p className="text-sm text-right"><Ecart d={trendPct(sum, yc.previous[what])} /><span className="block text-slate-400">sur {year - 1}, même date</span></p></div>
        <Barres h={150} unit={what === 'min' ? ' h' : ''} mean={mean} label={`Par mois en ${year} : ${months.cur.slice(0, now + 1).map((x, i) => `${MOIS[i]} ${fmt(what, x[what])}`).join(', ')}`} data={months.cur.map((x, i) => ({ label: 'JFMAMJJASOND'[i], v: axis(x[what]), on: i === now }))} />
        {mean !== undefined && <Legende items={[{ color: TXT, dash: true, text: `moyenne des mois terminés avec une sortie : ${what === 'min' ? formatDuration(mean * 3600) : `${formatNumber(mean, 0)} ${what === 'km' ? 'km' : 'm'}`}` }]} />}
        <Tableau head={['Mois', 'Distance', 'Temps', 'Dénivelé']} rows={months.cur.slice(0, now + 1).reverse().map((x: MonthTotals) => [cap(MOIS[Number(x.month.slice(5)) - 1]), fmt('km', x.km), fmt('min', x.min), fmt('elevM', x.elevM)])} />
      </div>
    );
  }

  if (kind === 'annee' && months && yc) {
    const now = Number(today.slice(5, 7)), cum = (l: MonthTotals[], n: number) => l.slice(0, n).reduce<number[]>((t, x) => [...t, (t[t.length - 1] ?? 0) + axis(x[what])], []);
    const row = (l: string, k: keyof YearTotals, f: (v: number) => string) => [l, f(yc.current[k]), f(yc.previous[k]), <Ecart key="e" d={trendPct(yc.current[k], yc.previous[k])} />];
    const a = cum(months.cur, now), b = cum(months.prev, 12);
    return (
      <div className="space-y-5">
        <Titre>{year} comparé à {year - 1}</Titre>
        {metric}
        <Courbes h={150} unit={what === 'min' ? ' h' : ''} label={`Cumul depuis janvier : ${fmt(what, yc.current[what])} en ${year}, ${fmt(what, yc.previous[what])} en ${year - 1} à la même date`} series={[{ v: b, color: MUT, dash: true }, { v: a, color: ACC, fill: true }]} labels={Array.from({ length: 12 }, (_, i) => (i % 3 === 0 || i === 11 ? MOIS_COURT[i] : ''))} />
        <Legende items={[{ color: ACC, text: String(year) }, { color: MUT, text: String(year - 1), dash: true }]} />
        <Tableau head={['', String(year), String(year - 1), 'Écart']} rows={[row('Sorties', 'count', String), row('Distance', 'km', (v) => fmt('km', v)), row('Temps', 'min', (v) => fmt('min', v)), row('Dénivelé', 'elevM', (v) => fmt('elevM', v)), row('Plus longue', 'longestKm', (v) => (v ? `${formatNumber(v, 1)} km` : '—'))]} />
        <p className="text-sm text-slate-400">Le tableau compare les deux années arrêtées au même jour. « — » : pas de comparaison possible.</p>
      </div>
    );
  }

  if (kind === 'repartition') {
    const R = 44, C = 2 * Math.PI * R; let from = 0; const all = week.sports.reduce((t, [, s]) => t + s, 0);
    return (
      <div className="space-y-5">
        <Titre note="7 derniers jours">Intensités</Titre>
        {week.total > 0 && hrRef ? (
          <>
            <div className="flex items-center gap-5">
              <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0" aria-hidden="true">{week.zones.map((v, i) => { const l = (v / week.total) * C, el = <circle key={i} cx="60" cy="60" r={R} fill="none" stroke={ZONE_COLOR[HR_ZONES[i]]} strokeWidth="20" strokeDasharray={`${Math.max(0, l - 1.5)} ${C}`} strokeDashoffset={-from} transform="rotate(-90 60 60)" />; from += l; return el; })}<text x="60" y="65" textAnchor="middle" fontSize="15" fontWeight="700" fill={TXT}>{formatDuration(week.total)}</text></svg>
              <ul className="flex-1 space-y-1.5 text-sm">{week.zones.map((v, i) => <li key={i} className="flex items-center gap-2"><span aria-hidden="true" className="w-3 h-3 rounded-sm" style={{ background: ZONE_COLOR[HR_ZONES[i]] }} /><span className="flex-1">Zone {i + 1}</span><span className="font-semibold tabular-nums">{Math.round((v / week.total) * 100)} %</span></li>)}</ul>
            </div>
            <Tableau head={['Zone', 'Temps', 'Fréquence']} rows={week.zones.map((v, i) => [`${i + 1}. ${ZONE_NAME[i]}`, v ? formatDuration(v) : '—', bornes(hrRef, i)])} />
          </>
        ) : <Intensites zones={week.zones} total={0} />}
        <Titre note={all ? formatDuration(all) : undefined}>Par sport</Titre>
        {all ? <ul className="space-y-3">{week.sports.map(([s, sec]) => <li key={s} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_64px] items-center gap-2 text-sm"><span>{getSportById(s).label}</span><Jauge pct={(sec / all) * 100} /><span className="text-right font-semibold">{formatDuration(sec)}</span></li>)}</ul> : <p className="text-sm text-slate-400">Aucune sortie sur les 7 derniers jours.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PeriodCompareCard activities={activities} />
      {forme ? <section aria-label="Forme" className={`${card} space-y-3`}><Titre>Forme</Titre><div className="grid grid-cols-4 gap-2"><Stat v={forme.ctl} l="fond" /><Stat v={forme.atl} l="fatigue" /><Stat v={signed(forme.tsb)} l="fraîcheur" /><Stat v={forme.acwr != null ? formatNumber(forme.acwr, 2, 2) : '—'} l="charge" /></div></section> : <FormeEnClair metrics={metrics} />}
      <section aria-label="Intensités" className={`${card} space-y-3`}><Titre note="7 derniers jours">Intensités</Titre><Intensites {...week} /></section>
    </div>
  );
}

/** « 125 à 142 » : bornes d'une zone, avec les mêmes seuils que le calcul du temps par zone. */
export function bornes(ref: HrRef, i: number): string {
  const lo = hrAt(ref, 0.5 + i * 0.1), hi = hrAt(ref, 0.6 + i * 0.1);
  return i === 0 ? `moins de ${Math.round(hi)}` : i === 4 ? `${Math.round(lo)} et plus` : `${Math.round(lo)} à ${Math.round(hi) - 1}`;
}
