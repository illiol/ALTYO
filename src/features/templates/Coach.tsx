import { useMemo } from 'react';
import { getSportById } from '../../data/sportsCatalog';
import { applyProposalToSession } from '../../domain/coachingEngine';
import { HR_ZONES, type HrRef, type PhysioReading, type Readiness } from '../../domain/loadEngine';
import { ZONE_COLOR, addDays, toIso } from '../../domain/planCalendar';
import { fmtDateFr } from '../../lib/agenda';
import { formatDuration, formatNumber, formatPace } from '../../lib/format';
import { shortDate, thumbPath } from '../../lib/journal';
import type { ActivityRecord, AthleteProfile, CoachRecommendation, PlannedSession, WellnessEntry } from '../../types/altyo';
import { ACC, BG, MUT, Stat, TRACE, TXT, Titre, card, ghostBtn, mainBtn } from './dessin';
import { bornes } from './Stats';

const TON = { normal: 'text-altyo-ok', prudence: 'text-amber-400', recuperation: 'text-rose-400' } as const;
const DIT = { normal: 'dans ta norme', prudence: 'à surveiller', recuperation: 'à ménager' } as const;

/** Coach : ce que les règles regardent (charge par jour, signaux de forme), et la séance proposée avant et après. */
export function Preuves({ activities, sessions, readiness, recs, onDecide }: { activities: ActivityRecord[]; sessions: PlannedSession[]; readiness: Readiness | null; recs: CoachRecommendation[]; onDecide: (r: CoachRecommendation, ok: boolean) => void }) {
  const today = toIso();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { d, v: activities.filter((a) => a.date.slice(0, 10) === d).reduce((t, a) => t + (a.durationSec ? a.trainingLoad || 0 : 0), 0) }; }), [activities, today]);
  const max = Math.max(1, ...days.map((x) => x.v)), rec = recs.find((r) => r.status === 'pending' && r.proposedAction.type !== 'keep_plan');
  const before = rec && sessions.find((s) => s.id === rec.proposedAction.targetSessionId), after = before && applyProposalToSession(before, rec.proposedAction);
  return (
    <div className="space-y-4">
      <section aria-label="Ce que le coach regarde" className={`${card} space-y-3`}>
        <Titre note="charge par jour, 7 jours">Ce que je regarde</Titre>
        <svg viewBox="0 0 350 84" className="w-full h-auto" role="img" aria-label={`Charge par jour : ${days.map((x) => `${fmtDateFr(x.d)} ${Math.round(x.v)}`).join(', ')}`}>
          {days.map((x, i) => { const h = Math.max(2, (x.v / max) * 62); return <g key={x.d}><rect x={i * 50 + 4} y={62 - h} width="42" height={h} rx="4" fill={ACC} opacity={x.v === max && x.v > 0 ? 1 : 0.5} /><text x={i * 50 + 25} y="79" fontSize="13" textAnchor="middle" fill={i === 6 ? TXT : MUT}>{'DLMMJVS'[new Date(`${x.d}T12:00:00`).getDay()]}</text></g>; })}
        </svg>
        {readiness && readiness.signals.length > 0 && <ul className="divide-y divide-slate-800">{readiness.signals.map((s) => <li key={s.id} className="py-2 flex justify-between gap-3 text-sm"><span><span className="block font-semibold">{s.label}</span><span className="text-slate-400">{s.value}</span></span><span className={`self-center text-right shrink-0 ${TON[s.verdict]}`}>{DIT[s.verdict]}</span></li>)}</ul>}
      </section>
      {rec && before && after && (
        <section aria-label="Séance proposée" className="rounded-2xl border border-sky-500 p-4 space-y-3">
          <p className="text-sm text-slate-400 first-letter:capitalize">{fmtDateFr(before.date)}</p>
          <p className="text-lg font-bold leading-snug nom">{after.title !== before.title && <><s className="font-normal text-slate-400">{before.title}</s>{' '}</>}{after.title}</p>
          {(after.targetDurationMin !== before.targetDurationMin || after.intensityZone !== before.intensityZone || after.date !== before.date) && (
            <p className="text-base">{after.targetDurationMin !== before.targetDurationMin && <><s className="text-slate-400">{formatDuration(before.targetDurationMin * 60)}</s> <strong>{formatDuration(after.targetDurationMin * 60)}</strong> </>}
              {after.intensityZone !== before.intensityZone && <><s className="text-slate-400">zone {before.intensityZone[1]}</s> <strong>zone {after.intensityZone[1]}</strong> </>}
              {after.date !== before.date && <>le <strong>{fmtDateFr(after.date)}</strong></>}</p>
          )}
          <p className="text-sm text-slate-300">{rec.rationale}</p>
          <div className="flex flex-wrap gap-2.5"><button type="button" onClick={() => onDecide(rec, true)} className={`${mainBtn} flex-1`}>Appliquer</button><button type="button" onClick={() => onDecide(rec, false)} className={ghostBtn}>Ignorer</button></div>
        </section>
      )}
    </div>
  );
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Une mesure du matin sur 31 jours, dans la bande qui ne déclenche aucune prudence (seuils de loadEngine : HRV −12 %, FC de repos +5). */
function Bande({ titre, unit, pts, band }: { titre: string; unit: string; pts: { date: string; v: number }[]; band: (ref: number) => [number, number] }) {
  if (pts.length < 7) return <section className={card}><Titre>{titre}</Titre><p className="mt-1 text-sm text-slate-400">{pts.length ? `${pts.length} mesure${pts.length > 1 ? 's' : ''} sur 31 jours : il en faut 7 pour établir ta norme.` : 'Aucune mesure sur 31 jours. Elle vient de ta montre (Health Connect) ou du journal ci-dessous.'}</p></section>;
  const [lo, hi] = band(median(pts.map((p) => p.v))), all = [...pts.map((p) => p.v), lo, hi], a = Math.min(...all), b = Math.max(...all), W = 360, H = 96;
  const t0 = Date.parse(pts[0].date), t1 = Date.parse(pts[pts.length - 1].date), x = (d: string) => 8 + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (W - 50), y = (v: number) => 8 + ((b - v) / (b - a || 1)) * (H - 16);
  const last = pts[pts.length - 1], out = (v: number) => (unit === 'ms' ? v < lo : v > hi);
  return (
    <section aria-label={titre} className="space-y-1">
      <div className="flex items-end justify-between gap-3"><div><p className="text-sm text-slate-400">{titre}, {shortDate(last.date)}</p><p className="font-display text-3xl font-bold leading-tight tabular-nums">{formatNumber(last.v, 0)} <span className="text-base">{unit}</span></p></div><span className={`text-sm font-semibold ${out(last.v) ? 'text-amber-400' : 'text-altyo-ok'}`}>{out(last.v) ? 'hors de ta norme' : 'dans ta norme'}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${titre} sur ${pts.length} mesures, norme de ${Math.round(lo)} à ${Math.round(hi)} ${unit}`}>
        <rect x="0" y={y(hi)} width={W - 34} height={y(lo) - y(hi)} fill={ACC} opacity="0.2" />
        <text x={W} y={y(hi) + 5} fontSize="12" textAnchor="end" fill={MUT}>{Math.round(hi)}</text><text x={W} y={y(lo) + 5} fontSize="12" textAnchor="end" fill={MUT}>{Math.round(lo)}</text>
        <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')} fill="none" stroke={ACC} strokeWidth="2.2" strokeLinejoin="round" />
        {pts.filter((p) => out(p.v)).map((p) => <circle key={p.date} cx={x(p.date)} cy={y(p.v)} r="4" fill="rgb(var(--altyo-danger))" />)}
        <circle cx={x(last.date)} cy={y(last.v)} r="5.5" fill={BG} stroke={TXT} strokeWidth="2.5" />
      </svg>
    </section>
  );
}

export function Couloir({ readings }: { readings: PhysioReading[] }) {
  const from = addDays(toIso(), -31), list = readings.filter((r) => r.date >= from).sort((a, b) => a.date.localeCompare(b.date));
  const pick = (k: 'hrvMs' | 'restingHr') => list.flatMap((r) => (r[k] != null ? [{ date: r.date, v: r[k]! }] : []));
  return (
    <div className="space-y-5">
      <div><h2 className="text-2xl font-bold leading-tight">Ton couloir personnel</h2><p className="text-sm text-slate-400">La bande est ta norme des 31 derniers jours. Seuls les jours qui en sortent sont signalés.</p></div>
      <Bande titre="HRV" unit="ms" pts={pick('hrvMs')} band={(r) => [r * 0.88, r * 1.12]} />
      <Bande titre="FC de repos" unit="bpm" pts={pick('restingHr')} band={(r) => [r - 5, r + 5]} />
    </div>
  );
}

type ScaleKey = 'fatigueScore' | 'sleepQuality' | 'soreness' | 'stressLevel';
/** Ressenti en quatre curseurs verticaux. Un curseur jamais touché reste « non noté » : aucune valeur n'est supposée. */
export function Curseurs({ scales, value, onChange }: { scales: { key: ScaleKey; label: string; hint: string; max: number }[]; value: Partial<WellnessEntry>; onChange: (patch: Partial<Record<ScaleKey, number | undefined>>) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {scales.map(({ key, label, hint, max }) => {
        const v = value[key];
        return (
          <div key={key} className="flex flex-col items-center text-center gap-1">
            <div className="relative w-12 h-48">
              <input type="range" min={1} max={max} step={1} value={v ?? Math.ceil(max / 2)} aria-label={`${label} (${hint})`} aria-valuetext={v === undefined ? 'non noté' : `${v} sur ${max}`}
                onChange={(e) => onChange({ [key]: Number(e.target.value) })} onPointerUp={(e) => { if (v === undefined) onChange({ [key]: Number(e.currentTarget.value) }); }}
                className={`curseur absolute left-1/2 top-1/2 w-48 h-12 -translate-x-1/2 -translate-y-1/2 -rotate-90 ${v === undefined ? 'opacity-40' : ''}`} style={{ '--pct': `${v === undefined ? 0 : ((v - 1) / (max - 1)) * 100}%` } as React.CSSProperties} />
            </div>
            <span className="text-sm font-semibold leading-tight">{label.replace(' ressentie', '').replace('Qualité du s', 'S')}</span>
            <span className="text-sm text-slate-400">{v === undefined ? 'non noté' : `${v} sur ${max}`}</span>
            <span className="text-xs text-slate-400">{hint}</span>
            {v !== undefined && <button type="button" onClick={() => onChange({ [key]: undefined })} aria-label={`Effacer : ${label}`} className="min-h-[44px] px-1 text-xs underline underline-offset-2 text-slate-400">Effacer</button>}
          </div>
        );
      })}
    </div>
  );
}

/** Moi › Profil : le dossard (nom, prochaine course, repères) et les zones cardiaques. */
export function Dossard({ profile, hrRef, race, track }: { profile: AthleteProfile; hrRef?: HrRef; race?: { title: string; deadline: string }; track?: ActivityRecord['points'] }) {
  const d = useMemo(() => (track ? thumbPath(track, 340, 90, 8) : null), [track]);
  return (
    <div className="space-y-5">
      <section aria-label="Résumé du profil" className={`${card} space-y-3`}>
        {d && <svg viewBox="0 0 340 90" className="w-full h-auto" role="img" aria-label="Tracé de ta dernière sortie"><path d={d} fill="none" stroke={TRACE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        <div className="flex items-end justify-between gap-3">
          <p className="font-display text-4xl font-bold leading-none nom">{profile.fullName.trim().split(' ')[0] || 'Nom non renseigné'}</p>
          <p className="text-sm text-right">{race ? <><span className="block font-semibold nom">{race.title}</span><span className="text-slate-400">{shortDate(race.deadline)}</span></> : <span className="text-slate-400">{getSportById(profile.primarySport).label}</span>}</p>
        </div>
        <div className="grid grid-cols-4 gap-2 border-t border-slate-700 pt-3">
          <Stat v={profile.maxHr ?? '—'} l="FC max" />{profile.thresholdHr ? <Stat v={profile.thresholdHr} l="FC seuil" /> : <Stat v={profile.ftpWatts ? `${profile.ftpWatts} W` : '—'} l="FTP" />}<Stat v={profile.restingHr ?? '—'} l="FC repos" /><Stat v={profile.vmaKmh ? formatPace(60 / profile.vmaKmh) : '—'} l="VMA, /km" />
        </div>
        {(!profile.maxHr || !profile.vmaKmh) && <p className="text-sm text-slate-400">À renseigner ci-dessous : {[!profile.maxHr && 'FC max (zones cardio et charge)', !profile.vmaKmh && 'VMA (allures cibles)'].filter(Boolean).join(', ')}.</p>}
      </section>
      {hrRef && (
        <section aria-label="Tes zones cardiaques" className="space-y-3">
          <Titre note={profile.maxHr ? undefined : 'd’après la FC la plus haute relevée'}>Tes zones cardiaques</Titre>
          <ul className="space-y-3">{HR_ZONES.map((z, i) => <li key={z} className="grid grid-cols-[56px_1fr_104px] items-center gap-2 text-sm"><span>Zone {i + 1}</span><span aria-hidden="true" className="relative h-2.5 rounded-full bg-slate-700"><span className="absolute inset-y-0 rounded-full" style={{ left: `${i * 20}%`, width: '20%', background: ZONE_COLOR[z] }} /></span><span className="text-right font-semibold tabular-nums">{bornes(hrRef, i)}</span></li>)}</ul>
          <p className="text-sm text-slate-400">En battements par minute{profile.restingHr ? ', avec ta FC de repos' : ''}.</p>
        </section>
      )}
    </div>
  );
}
