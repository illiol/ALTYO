import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { PlanRecalibrate } from '../../components/PlanRecalibrate';
import { learnedRefs, onFoot, raceEstimate, weakPoint, weekReview, type LearnedRef, type RaceEstimate } from '../../domain/learn';
import { isRace } from '../../domain/goalProgress';
import { hrRefOf } from '../../domain/loadEngine';
import { addDays } from '../../domain/planCalendar';
import { fmtDateFr } from '../../lib/agenda';
import { formatDuration, formatNumber, formatPace } from '../../lib/format';
import { fullDate, shortDate } from '../../lib/journal';
import { pluriel } from '../../lib/pluriel';
import type { ActivityRecord, AthleteProfile, GoalItem, PlannedSession } from '../../types/altyo';
import { Titre, card } from '../templates/dessin';

interface Inputs { profile: AthleteProfile; activities: ActivityRecord[]; sessions: PlannedSession[] }

/** Tout ce que le coach a appris, calculé une fois pour l'accueil, le programme et l'écran Coach. */
export function useCheckpoint(ws: Inputs | null, goals: GoalItem[], rested: boolean, today: string) {
  const { profile, activities, sessions } = ws ?? {};
  return useMemo(() => {
    if (!profile || !activities || !sessions) return null;
    const hrRef = hrRefOf(profile, activities), time = (g: GoalItem, d: string) => raceEstimate(g.race, activities, d, profile.thresholdPaceSecKm);
    const next = goals.filter((g) => isRace(g) && onFoot(g.sport) && g.deadline >= today).sort((a, b) => a.deadline.localeCompare(b.deadline))[0], earlier = next && time(next, addDays(today, -28));
    return {
      learned: learnedRefs(profile, activities, hrRef, today),
      race: next ? { goal: next, now: time(next, today), earlier: earlier && 'ok' in earlier ? earlier.ok : null } : null,
      weak: weakPoint(activities, sessions, hrRef, next?.race, today, rested),
      week: weekReview(sessions, activities, hrRef, today)
    };
  }, [profile, activities, sessions, goals, rested, today]);
}
export type Checkpoint = NonNullable<ReturnType<typeof useCheckpoint>>;

const range = (e: RaceEstimate) => `${formatDuration(e.lowMin * 60)} à ${formatDuration(e.highMin * 60)}`;
/** Fourchette en clair, pour l'accueil et la liste des courses. null : pas assez de sorties. */
export const raceRange = (c: Checkpoint) => (c.race && 'ok' in c.race.now ? range(c.race.now.ok) : null);
/** Chiffre clé de la ligne repliée sur l'accueil. */
export function checkpointValue(c: Checkpoint): { text: string; todo: boolean } {
  const n = c.learned.refs.filter((r) => r.patch).length, time = raceRange(c);
  if (n) return { text: pluriel(`${n} repère(s) à valider`), todo: true };
  if (c.weak?.swap) return { text: '1 séance proposée', todo: true };
  return { text: time ? `Course en ${time}` : c.week?.planned ? `${c.week.done} séance${c.week.done > 1 ? 's' : ''} sur ${c.week.planned}`   : c.learned.refs.length ? 'À jour' : 'En attente de sorties', todo: false };
}

const NAME = { easy: 'Allure facile, sur le plat', climb: 'Vitesse de montée en endurance', threshold: 'Allure de seuil', vma: 'VMA' };
const show = (id: LearnedRef['id'], v: number) => (id === 'climb' ? `${formatNumber(v, 0)} m/h` : id === 'vma' ? `${formatNumber(v)} km/h` : `${formatPace(v / 60)} /km`);
const HOW = {
  easy: 'La valeur du milieu de ces sorties, sur le plat et en zone 2. Elle règle les allures de tes séances faciles.',
  climb: 'La valeur du milieu de ces sorties, en montée de 8 % et plus, en zones 2 et 3.',
  threshold: 'Ta meilleure demi-heure d’affilée à fréquence cardiaque élevée, sur terrain roulant. Tu vaux au moins ça.',
  vma: 'Une VMA plus basse ne permettrait pas cette demi-heure. C’est un minimum : le test de 6 min est plus précis.'
};

function RefRow({ r, onOpen }: { r: LearnedRef; onOpen: (id: string) => void }) {
  const before = r.saved ?? r.earlier;
  return (
    <li className="py-2">
      <p className="text-sm text-slate-400">{NAME[r.id]}</p>
      <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        {before !== undefined && before !== r.value && <><s className="text-base text-slate-400">{show(r.id, before)}</s><span aria-hidden="true" className="text-slate-400">→</span></>}
        <strong className="font-display text-2xl">{show(r.id, r.value)}</strong>
        {before === r.value && <span className="text-sm text-altyo-ok">confirmée</span>}
      </p>
      <details className="group text-sm text-slate-300">
        <summary className="min-h-[44px] flex items-center gap-1 cursor-pointer list-none text-sky-300 [&::-webkit-details-marker]:hidden">D’après {pluriel(`${r.from.length} sortie(s)`)} <ChevronRight className="w-4 h-4 transition group-open:rotate-90" aria-hidden="true" /></summary>
        <p>{HOW[r.id]}</p>
        <ul className="flex flex-wrap gap-2 pt-1">{r.from.map((o) => <li key={o.id}><button type="button" onClick={() => onOpen(o.id)} className="min-h-[44px] px-3 rounded-full border border-slate-700 text-slate-200">{shortDate(o.date)}</button></li>)}</ul>
      </details>
    </li>
  );
}

/** Deux fourchettes sur la même échelle : maintenant, et il y a 4 semaines. */
function RangeBars({ now, earlier }: { now: RaceEstimate; earlier: RaceEstimate }) {
  const lo = Math.min(now.lowMin, earlier.lowMin), span = Math.max(now.highMin, earlier.highMin) - lo || 1;
  const bar = (e: RaceEstimate, color: string) => (
    <span aria-hidden="true" className="block relative h-3 rounded-full bg-slate-800"><span className={`absolute inset-y-0 rounded-full ${color}`} style={{ left: `${((e.lowMin - lo) / span) * 100}%`, width: `${((e.highMin - e.lowMin) / span) * 100}%` }} /></span>
  );
  return <div className="space-y-2 text-sm text-slate-400">{bar(now, 'bg-sky-500')}{bar(earlier, 'bg-slate-500')}<p>Il y a 4 semaines : {range(earlier)}.</p></div>;
}

const btn = 'min-h-[48px] px-4 rounded-xl text-sm font-semibold';
const main = `${btn} flex-1 bg-sky-500 text-slate-950`, ghost = `${btn} border border-slate-600 text-slate-200`;

/** Coach › Ton point d'étape : ce que tes sorties disent de toi, et ce que ça change si tu es d'accord. */
export function CheckpointPanel({ point, profile, sessions, activities, rested, today, onProfile, onSwap, onRecalibrate, onOpen }: {
  point: Checkpoint; profile: AthleteProfile; sessions: PlannedSession[]; activities: ActivityRecord[]; rested: boolean; today: string;
  onProfile: (patch: Partial<AthleteProfile>) => void; onSwap: (s: PlannedSession) => void; onRecalibrate: (next: PlannedSession[]) => void; onOpen: (activityId: string) => void;
}) {
  const { learned: { refs, missing, nextDate }, race, weak, week } = point, todo = refs.filter((r) => r.patch);
  return (
    <section aria-label="Ton point d’étape" className="space-y-3">
      <div><h2 className="text-xl font-bold leading-tight">Ton point d’étape</h2><p className="text-sm text-slate-400">Ce que tes sorties m’apprennent. Rien ne change sans ton accord.</p></div>

      {race && (
        <section aria-label="Temps de course estimé" className={`${card} space-y-3`}>
          <p className="text-sm text-slate-400"><span className="nom">{race.goal.title}</span>, {fullDate(race.goal.deadline)}</p>
          {'ok' in race.now ? (
            <>
              <p className="font-display text-3xl font-bold leading-tight tabular-nums">{range(race.now.ok)}</p>
              {race.earlier && <RangeBars now={race.now.ok} earlier={race.earlier} />}
              <p className="text-sm text-slate-300">D’après ta vitesse sur chaque pente dans tes {race.now.ok.outings} sorties des 8 dernières semaines. La plus longue : {formatDuration(race.now.ok.longestMin * 60)}.{race.now.ok.holeKm > 0 && ` ${race.now.ok.holeKm} km de la course ont une pente que tu n’as pas courue : je les déduis des autres.`}</p>
              <p className="text-sm text-slate-400">Une estimation, pas une promesse : terrain technique, chaleur, nuit et longs arrêts n’y sont pas.</p>
            </>
          ) : <p className="text-sm text-slate-300">Pas encore de temps estimé. {race.now.missing}</p>}
        </section>
      )}

      <section aria-label="Tes repères" className={`${card} space-y-2`}>
        <Titre note="4 semaines">Tes repères</Titre>
        {refs.length > 0 && <ul className="divide-y divide-slate-800">{refs.map((r) => <RefRow key={r.id} r={r} onOpen={onOpen} />)}</ul>}
        {missing.map((m) => <p key={m} className="text-sm text-slate-400">{m}</p>)}
        {missing.length > 0 && !profile.restingHr && <p className="text-sm text-slate-400">Ta FC de repos manque dans ton profil : avec elle, tes zones sont plus justes.</p>}
        {todo.length > 0 && (
          <>
            <p className="text-sm text-slate-300">Les allures et la fréquence cardiaque de tes prochaines séances suivront. Les durées ne changent pas.</p>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={() => onProfile({ ...Object.assign({}, ...todo.map((r) => r.patch)), refsAt: today })} className={main}>Mettre à jour mes repères</button><button type="button" onClick={() => onProfile({ refsAt: today })} className={ghost}>Garder les anciens</button></div>
          </>
        )}
        {nextDate && <p className="text-sm text-slate-400">Prochain point le {fullDate(nextDate)}.</p>}
        {(profile.easyPaceSecKm || profile.climbMh) && todo.length === 0 && <button type="button" onClick={() => onProfile({ easyPaceSecKm: undefined, climbMh: undefined, refsAt: undefined })} className="min-h-[44px] text-sm text-sky-300 underline underline-offset-2">Oublier mon allure facile et ma vitesse de montée</button>}
      </section>

      {weak && (
        <section aria-label="Ta priorité" className={`${card} space-y-2`}>
          <p className="text-sm text-slate-400">Ta priorité</p>
          <h3 className="text-lg font-bold leading-tight">{weak.title}</h3>
          <p className="text-sm text-slate-300">{weak.why}</p>
          <p className="text-sm text-slate-100">{weak.advice}</p>
          {weak.swap && (
            <>
              <p className="text-sm text-slate-300">Le {fmtDateFr(weak.swap.before.date)} : <s className="text-slate-400 nom">{weak.swap.before.title}</s> <strong className="nom">{weak.swap.after.title}</strong>, {weak.swap.after.targetDurationMin} min comme prévu.</p>
              <button type="button" onClick={() => onSwap(weak.swap!.after)} className={`${main} w-full`}>Mettre cette séance à la place</button>
            </>
          )}
          {!weak.swap && weak.kind !== 'endurance' && !rested && <p className="text-sm text-amber-300">Ta forme demande de la prudence : je ne touche pas à ta semaine.</p>}
        </section>
      )}

      {week && (
        <section aria-label="Ta semaine en bilan" className={`${card} space-y-2`}>
          <Titre note={`jusqu’au ${shortDate(addDays(week.start, 6))}`}>Bilan de la semaine</Titre>
          <p className="text-sm text-slate-100">{week.planned ? pluriel(`${week.done} séance(s) faite(s) sur ${week.planned}. `) : ''}{formatDuration(week.doneMin * 60)} de sport{week.plannedMin ? ` pour ${formatDuration(week.plannedMin * 60)} prévues` : ''}.</p>
          {week.easy && <p className="text-sm text-slate-300">{week.easy.ok === week.easy.of ? 'Tes séances faciles l’étaient vraiment : c’est ce qui fait progresser.' : `${week.easy.ok} séance${week.easy.ok > 1 ? 's' : ''} facile${week.easy.ok > 1 ? 's' : ''} sur ${week.easy.of} vraiment facile${week.easy.ok > 1 ? 's' : ''}. Ralentis les autres : tu garderas de l’énergie pour les séances dures.`}</p>}
          {week.nextCount > 0 && <p className="text-sm text-slate-300">La suite : {pluriel(`${week.nextCount} séance(s)`)}, {formatDuration(week.nextMin * 60)}.</p>}
          <PlanRecalibrate sessions={sessions} activities={activities} fresh={rested} today={today} onApply={onRecalibrate} />
        </section>
      )}
    </section>
  );
}
