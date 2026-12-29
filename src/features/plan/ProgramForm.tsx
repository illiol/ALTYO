import { Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { GpxDropzone } from '../../components/GpxDropzone';
import { SPORTS_CATALOG, getSportById } from '../../data/sportsCatalog';
import { generateMultiWeekProgram } from '../../domain/coachingEngine';
import { recentLevel, startGuard } from '../../domain/planLevel';
import { DAY_NAMES, describeSlots, slotMinutes, totalSlotHours, validateSlots } from '../../domain/planSlots';
import { NO_STRENGTH_SPORTS } from '../../domain/strengthSessions';
import { analyseRoute, parseRouteGpx } from '../../domain/targetRace';
import { paceMinPerKm } from '../../lib/performance';
import { pluriel } from '../../lib/pluriel';
import type { ActivityRecord, DaySlot, GoalItem, PlannedSession, Progression, SportId, TrainingProgram } from '../../types/altyo';
import { formatNumber } from '../../lib/format';
import { toIso } from '../../domain/planCalendar';
import { errorText } from '../../lib/errorText';
import { fullDate } from '../../lib/journal';
import { goalDateError, planPace } from '../../domain/planShape';
const KM_RANGE: Partial<Record<SportId, { min: number; max: number; step: number; def: number }>> = {
  running: { min: 10, max: 120, step: 5, def: 40 },
  trail: { min: 10, max: 120, step: 5, def: 40 },
  road_cycling: { min: 40, max: 500, step: 10, def: 150 },
  gravel: { min: 40, max: 400, step: 10, def: 120 }
};

const DEFAULT_TITLE = 'Préparation Trail & Endurance';

/** Saisie du générateur de programme. L'état vit dans App : la saisie en cours survit au changement d'onglet. */
export function useProgramForm() {
  const [progTitle, setProgTitle] = useState(DEFAULT_TITLE);
  const [progRace, setProgRace] = useState<GoalItem | null>(null); // course préparée : lue dans un GPX, ou reprise de « Mes courses »
  const [progSport, setProgSport] = useState<SportId>('trail');
  const [progGoalKm, setProgGoalKm] = useState('');
  const [progGoalDp, setProgGoalDp] = useState('');
  const [progGpxMsg, setProgGpxMsg] = useState('');
  const [progProgression, setProgProgression] = useState<Progression>('standard');
  const [progStrength, setProgStrength] = useState(true);
  const [progJalons, setProgJalons] = useState(true);
  const [progGoalDate, setProgGoalDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 56);
    return toIso(d);
  });
  const [progDays, setProgDays] = useState(4);
  const [progHours, setProgHours] = useState(6);
  const [progKm, setProgKm] = useState(40);
  const [progSlots, setProgSlots] = useState<DaySlot[]>([]);
  const [progError, setProgError] = useState('');
  return { progRace, setProgRace, progTitle, setProgTitle, progSport, setProgSport, progGoalKm, setProgGoalKm, progGoalDp, setProgGoalDp, progGpxMsg, setProgGpxMsg, progProgression, setProgProgression, progStrength, setProgStrength, progJalons, setProgJalons, progGoalDate, setProgGoalDate, progDays, setProgDays, progHours, setProgHours, progKm, setProgKm, progSlots, setProgSlots, progError, setProgError };
}

interface Props {
  form: ReturnType<typeof useProgramForm>;
  userId: string;
  easyPaceSecKm?: number; // allure facile mesurée sur les sorties
  activities: ActivityRecord[];
  savedRaces: GoalItem[];
  onKeepRace: (race: GoalItem) => void; // garder la course sans faire de programme
  onDraft: (draft: { program: TrainingProgram; sessions: PlannedSession[]; race?: GoalItem }) => void;
}

/** « Préparer cette course » : remplit le formulaire avec ce qu'on sait d'elle, rien de plus. */
export function prepareRace(form: ReturnType<typeof useProgramForm>, g: GoalItem, today: string) {
  const km = g.race?.distanceKm ?? (g.unit === 'km' ? g.targetValue : 0);
  form.setProgRace(g);
  form.setProgTitle(`Préparation : ${g.title}`);
  form.setProgSport(g.sport); form.setProgKm(KM_RANGE[g.sport]?.def ?? 40);
  if (g.deadline > today) form.setProgGoalDate(g.deadline);
  form.setProgGoalKm(km ? String(Math.round(km)) : '');
  form.setProgGoalDp(g.race?.gainM ? String(Math.round(g.race.gainM)) : '');
  form.setProgGpxMsg('');
}

/** Compte neuf : « Que prépares-tu ? » remplit le formulaire, l'utilisateur relit et ajuste avant de générer. */
export function startProgram(form: ReturnType<typeof useProgramForm>, aim: 'course' | 'forme' | 'reprise', sport: SportId) {
  const [title, days, hours, share] = ({ course: ['Ma course', 4, 6, 1], forme: ['Rester en forme', 3, 4, 0.5], reprise: ['Reprise en douceur', 3, 3, 0] } as const)[aim];
  const km = KM_RANGE[sport];
  form.setProgTitle(title); form.setProgSport(sport); form.setProgDays(days); form.setProgHours(hours);
  form.setProgKm(km ? Math.round((km.min + (km.def - km.min) * share) / km.step) * km.step : 40);
  form.setProgProgression(aim === 'reprise' ? 'prudente' : 'standard');
  form.setProgJalons(aim === 'course');
}

/** Plan › Programme : objectif, volume, progression et créneaux ; rend un brouillon à relire (PlanPreview). */
export function ProgramForm({ form, userId, easyPaceSecKm, activities, savedRaces, onKeepRace, onDraft }: Props) {
  const { progRace, setProgRace, progTitle, setProgTitle, progSport, setProgSport, progGoalKm, setProgGoalKm, progGoalDp, setProgGoalDp, progGpxMsg, setProgGpxMsg, progProgression, setProgProgression, progStrength, setProgStrength, progJalons, setProgJalons, progGoalDate, setProgGoalDate, progDays, setProgDays, progHours, setProgHours, progKm, setProgKm, progSlots, setProgSlots, progError, setProgError } = form;

  const handleGoalGpx = async (file: File | undefined) => {
    if (!file) return;
    try {
      const race = analyseRoute(parseRouteGpx(await file.text()));
      const km = Math.round(race.distanceKm);
      setProgRace({ id: `goal_${Date.now()}`, userId, category: 'competition', sport: progSport, title: race.name, targetValue: 1, currentValue: 0, unit: 'course', deadline: '', completed: false, race });
      if (progTitle === DEFAULT_TITLE || progTitle.startsWith('Préparation : ')) setProgTitle(`Préparation : ${race.name}`);
      setProgGoalKm(String(km));
      setProgGoalDp(race.gainM !== null ? String(Math.round(race.gainM)) : '');
      setProgGpxMsg(race.gainM !== null ? `Tracé « ${race.name} » : ${formatNumber(km)} km, ${formatNumber(race.gainM, 0)} m D+.` : `Tracé « ${race.name} » : ${formatNumber(km)} km. Ce fichier n’a pas d’altitudes : D+ indisponible, saisis-le si tu le connais.`);
    } catch (e: any) {
      setProgGpxMsg(errorText(e));
    }
  };

  const raceNow = progRace ? { ...progRace, sport: progSport, deadline: progGoalDate } : undefined;
  const raceSaved = savedRaces.some((g) => g.id === progRace?.id);

  const handleGenerateProgram = (e: FormEvent) => {
    e.preventDefault();
    const slotError = validateSlots(progSlots);
    const refusal = slotError || goalDateError(progGoalDate, toIso());
    if (refusal) return setProgError(refusal);
    setProgError('');
    const pace = planPace({ sport: progSport, easyPaceSecKm });
    const { program, sessions } = generateMultiWeekProgram({
      userId,
      title: progTitle,
      sport: progSport,
      goalDistanceKm: Number(progGoalKm) > 0 ? Number(progGoalKm) : undefined,
      goalElevationGainM: Number(progGoalDp) > 0 ? Number(progGoalDp) : undefined,
      easyPaceSecKm,
      progression: progProgression,
      strength: progStrength && !NO_STRENGTH_SPORTS.includes(progSport),
      jalons: progJalons,
      goalDate: progGoalDate,
      daysPerWeek: progDays,
      weeklyHours: pace ? Math.round(((progKm * pace) / 60) * 10) / 10 : progHours,
      weeklyDistanceKm: pace ? progKm : undefined,
      availability: progSlots.length ? progSlots : undefined,
      constraints: progSlots.length ? describeSlots(progSlots) : 'Jours choisis par le générateur'
    });

    onDraft({ program: raceNow ? { ...program, raceId: raceNow.id } : program, sessions, race: raceNow }); // rien n'est enregistré avant la validation de l'aperçu
  };

  return (
    <form
      id="programme"
      onSubmit={handleGenerateProgram}
      className="scroll-mt-20 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-emerald-400" />
        <h2 className="text-base font-bold">Ton programme sur mesure</h2>
      </div>

      <div className="space-y-3 text-xs">
        <p className="text-slate-400">Tu prépares une course ? Importe son tracé : ALTYO remplit le nom, la distance et le D+, et garde la course avec ses montées et l’entraînement conseillé.</p>
        <GpxDropzone onFile={handleGoalGpx} label="Importer le tracé de la course (.GPX)" />
        {progGpxMsg && <p role="status" className="text-slate-300">{progGpxMsg}</p>}
        {progRace && raceNow && (
          <div className="rounded-xl border border-sky-500/40 p-3 space-y-1 text-sm text-slate-300">
            <p>Course préparée : <strong className="nom">{progRace.title}</strong>, le {fullDate(progGoalDate)}. {raceSaved ? 'Elle est dans « Mes courses » ; sa date suivra celle du programme validé.' : 'Elle ira dans « Mes courses » quand tu valideras le plan.'}</p>
            <div className="flex flex-wrap gap-x-4">
              {!raceSaved && <button type="button" onClick={() => onKeepRace(raceNow)} className="min-h-[44px] underline underline-offset-2 text-sky-300">La garder sans programme</button>}
              <button type="button" onClick={() => setProgRace(null)} className="min-h-[44px] underline underline-offset-2">Ne pas la lier à ce programme</button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <label className="space-y-1">
          <span className="text-slate-300 font-medium">Nom du programme</span>
          <input
            type="text"
            value={progTitle}
            onChange={(e) => setProgTitle(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>

        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-slate-300 font-medium">Sport principal</span>
          <select
            value={progSport}
            onChange={(e) => { const sp = e.target.value as SportId; setProgSport(sp); setProgKm(KM_RANGE[sp]?.def ?? 40); }}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          >
            {Object.values(SPORTS_CATALOG).map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-slate-300 font-medium">Date de la course ou de l’échéance</span>
          <input
            type="date"
            required
            value={progGoalDate}
            onChange={(e) => setProgGoalDate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
          />
        </label>
        </div>

        <div className="sm:col-span-2 grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-slate-300 font-medium">Séances / semaine ({progDays})</span>
          <input
            type="range"
            min={2}
            max={7}
            value={progDays}
            onChange={(e) => setProgDays(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </label>

        {paceMinPerKm(progSport) ? (
          <label className="space-y-1">
            <span className="text-slate-300 font-medium">Distance par semaine ({formatNumber(progKm)} km)</span>
            <input
              type="range"
              min={KM_RANGE[progSport]?.min ?? 10}
              max={KM_RANGE[progSport]?.max ?? 120}
              step={KM_RANGE[progSport]?.step ?? 5}
              value={progKm}
              onChange={(e) => setProgKm(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <span className="text-xs text-slate-500">
              Soit environ {formatNumber(Math.round(((progKm * (planPace({ sport: progSport, easyPaceSecKm }) ?? 6)) / 60) * 10) / 10)} h par semaine, {easyPaceSecKm && (progSport === 'running' || progSport === 'trail') ? 'à ton allure facile mesurée.' : 'à une allure de footing de référence.'}
            </span>
          </label>
        ) : (
          <label className="space-y-1">
            <span className="text-slate-300 font-medium">Volume hebdo cible ({formatNumber(progHours)} h)</span>
            <input
              type="range"
              min={2}
              max={20}
              step={0.5}
              value={progHours}
              onChange={(e) => setProgHours(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
        )}
        </div>
      </div>

      {(() => {
        const pace = paceMinPerKm(progSport);
        const level = recentLevel(activities, progSport);
        const guard = startGuard(pace ? progKm : progHours, level ? (pace ? level.kmPerWeek : level.hoursPerWeek) : undefined, pace ? 'km' : 'h');
        const kr = KM_RANGE[progSport];
        const useLevel = () => {
          if (!level) return;
          if (pace) setProgKm(Math.max(kr?.min ?? 10, Math.min(kr?.max ?? 120, Math.round(level.kmPerWeek / (kr?.step ?? 5)) * (kr?.step ?? 5))));
          else setProgHours(Math.max(2, Math.min(20, Math.round(level.hoursPerWeek * 2) / 2)));
        };
        return (
          <div className="space-y-1 text-xs">
            {level ? (
              <p role="status" className="text-slate-300">
                Ton niveau réel ({getSportById(progSport).label}, 4 dernières semaines) : {formatNumber(level.kmPerWeek)} km, {level.gainPerWeek} m D+, {formatNumber(level.hoursPerWeek)} h par semaine.{' '}
                <button type="button" onClick={useLevel} className="underline text-emerald-300 min-h-[44px]">Partir de ce niveau</button>
              </p>
            ) : (
              <p role="status" className="text-slate-500">Niveau réel indisponible : aucune sortie de ce sport sur les 4 dernières semaines.</p>
            )}
            {guard && <p role="alert" className="text-amber-300">{guard}</p>}
          </div>
        );
      })()}

      <div className="space-y-3 text-xs">
        <div className="text-slate-300 font-medium">Ce que tu prépares</div>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-slate-400">Distance (km)</span>
            <input type="number" min={0} step="any" value={progGoalKm} onChange={(e) => setProgGoalKm(e.target.value)} placeholder="Facultatif" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">D+ (m)</span>
            <input type="number" min={0} step="any" value={progGoalDp} onChange={(e) => setProgGoalDp(e.target.value)} placeholder="Facultatif" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800" />
          </label>
        </div>
        {Number(progGoalKm) > 0 && Number(progGoalDp) > 0 && (
          <p className="text-slate-400">Pente moyenne de l’objectif : {Math.round(Number(progGoalDp) / Number(progGoalKm))} m de D+ par km.</p>
        )}
        <label className="block space-y-1">
          <span className="text-slate-300 font-medium">Progression</span>
          <select value={progProgression} onChange={(e) => setProgProgression(e.target.value as Progression)} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <option value="prudente">Prudente (+2 % / sem.)</option>
            <option value="standard">Standard (+3 % / sem.)</option>
            <option value="ambitieuse">Ambitieuse (+4 % / sem.)</option>
          </select>
          <span className="block text-slate-400">Une semaine allégée toutes les {progProgression === 'prudente' ? 3 : 4} semaines.</span>
        </label>
        <label className="flex items-start gap-2 min-h-[44px]">
          <input type="checkbox" checked={progJalons} onChange={(e) => setProgJalons(e.target.checked)} className="w-5 h-5 mt-0.5" />
          <span className="text-slate-300">Ajouter des séances jalons : un test de forme à mi-parcours et une répétition générale à la dernière sortie longue avant l’allègement final. Elles remplacent des séances existantes, sans changer la charge.</span>
        </label>
        {!NO_STRENGTH_SPORTS.includes(progSport) && (
          <label className="flex items-start gap-2 min-h-[44px]">
            <input type="checkbox" checked={progStrength} onChange={(e) => setProgStrength(e.target.checked)} className="w-5 h-5 mt-0.5" />
            <span className="text-slate-300">Ajouter une séance de renforcement par semaine, avec des exercices adaptés au sport. Placée loin des séances dures, allégée en semaine allégée, absente en semaine d’affûtage.</span>
          </label>
        )}
      </div>

      <fieldset className="space-y-2 text-xs">
        <legend className="text-slate-300 font-medium">Mes créneaux d’entraînement</legend>
        <p className="text-slate-400">
          Coche les jours où tu peux t’entraîner et donne l’heure de début et de fin. Les séances sont placées sur ces créneaux,
          les plus longues sur les créneaux les plus longs. Sans créneau, le générateur choisit les jours.
        </p>
        {DAY_NAMES.map((name, i) => {
          const day = i + 1;
          const slot = progSlots.find((s) => s.day === day);
          const setSlot = (patch: Partial<DaySlot> | null) =>
            setProgSlots((prev) => (patch === null ? prev.filter((s) => s.day !== day) : prev.some((s) => s.day === day) ? prev.map((s) => (s.day === day ? { ...s, ...patch } : s)) : [...prev, { day, start: '18:00', end: '19:00', ...patch }]));
          return (
            <div key={day} className="flex flex-wrap items-center gap-2 min-h-[44px]">
              <label className="flex items-center gap-2 w-28 min-h-[48px]">
                <input type="checkbox" checked={!!slot} onChange={(e) => setSlot(e.target.checked ? {} : null)} className="w-5 h-5" />
                <span className="text-slate-200">{name}</span>
              </label>
              {slot && (
                <>
                  <input type="time" aria-label={`${name} : début`} value={slot.start} onChange={(e) => setSlot({ start: e.target.value })} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-800" />
                  <span className="text-slate-500">à</span>
                  <input type="time" aria-label={`${name} : fin`} value={slot.end} onChange={(e) => setSlot({ end: e.target.value })} className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-800" />
                  <span className="text-slate-500">{Math.max(0, slotMinutes(slot))} min</span>
                </>
              )}
            </div>
          );
        })}
        {progSlots.length > 0 && (
          <p className="text-slate-400">
            {pluriel(`${progSlots.length} créneau(x)`)}, {formatNumber(totalSlotHours(progSlots))} h disponibles par semaine
            {progSlots.length < progDays ? pluriel(` : le plan aura ${progSlots.length} séance(s) par semaine, pas ${progDays}`) : ''}.
          </p>
        )}
        {progError && <p role="alert" className="text-amber-300">{progError}</p>}
      </fieldset>

      <button
        type="submit"
        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2"
      >
        <Sparkles className="w-4 h-4" /> Générer mon plan complet
      </button>
    </form>
  );
}
