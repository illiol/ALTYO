import { Play } from 'lucide-react';
import { formatDuration, formatNumber } from '../../lib/format';
import { ACC, MUT, Stat, TXT, card, ghostBtn, mainBtn } from './dessin';
import { imageMaquette, imagePleine } from './images';

export interface AccueilProps {
  kind: string; theme: string; date: string; firstName: string;
  session?: { title: string; targetDurationMin: number; intensityZone: string };
  /** Semaine en cours, depuis lundi. `target` : objectif d'heures choisi, 0 sinon. */
  week: { hours: number; km: number; gainM: number; target: number; dayHours: number[]; planDays: number[]; todayIdx: number };
  program?: { week: number; of: number };
  forme: string;
  /** Chiffres de charge, seulement après 28 jours d'historique. */
  load: { acwr: number | null; tsb: number | null } | null;
  /** Le conseil du jour est de lever le pied : le bouton ne pousse plus à faire la séance prévue. */
  caution: boolean;
  onStart: () => void; onAgenda: () => void;
}

/** Heures par jour : fait en plein, prévu en pointillé. */
function Jours({ w, h = 44 }: { w: AccueilProps['week']; h?: number }) {
  const max = Math.max(0.5, ...w.dayHours, ...w.planDays);
  return (
    <svg viewBox={`0 0 350 ${h + 18}`} className="w-full h-auto" role="img" aria-label={`Heures par jour : ${w.dayHours.map((v, i) => `${'LMMJVSD'[i]} ${formatDuration(v * 3600)}${w.planDays[i] ? ` sur ${formatDuration(w.planDays[i] * 3600)} prévues` : ''}`).join(', ')}`}>
      {w.dayHours.map((v, i) => {
        const x = i * 50 + 4, d = Math.max(3, (v / max) * h), p = (w.planDays[i] / max) * h;
        return (
          <g key={i}>
            {p > d && <rect x={x + 1} y={h - p + 1} width="40" height={p - 2} rx="4" fill="none" stroke={MUT} strokeDasharray="3 3" />}
            <rect x={x} y={h - d} width="42" height={d} rx="4" fill={i === w.todayIdx ? TXT : ACC} />
            <text x={x + 21} y={h + 15} textAnchor="middle" fontSize="13" fill={i === w.todayIdx ? TXT : MUT} fontWeight={i === w.todayIdx ? 700 : 400}>{'LMMJVSD'[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Tête de l'accueil dans les templates v6. Sous elle, l'écran garde toutes ses cartes. */
export function Accueil({ kind, theme, date, firstName, session: s, week, program, forme, load, caution, onStart, onAgenda }: AccueilProps) {
  const title = s ? s.title : `Bonjour ${firstName}`;
  const sub = s ? `${formatDuration(s.targetDurationMin * 60)}, zone ${s.intensityZone.slice(1)}${caution ? ', à adapter' : ''}` : 'Pas de séance prévue aujourd’hui';
  const cta = s && !caution ? 'Démarrer la séance' : 'Enregistrer une sortie';
  const hours = formatDuration(week.hours * 3600), goal = week.target > 0 ? `sur ${formatDuration(week.target * 3600)}` : 'cette semaine';
  const jour = <p className="text-sm font-medium first-letter:capitalize">{date}</p>;
  const semaine = program && <span className="text-sm text-slate-400">Semaine {program.week} sur {program.of}</span>;

  if (kind === 'tableau') return (
    <section aria-label="Aujourd’hui" className="space-y-2.5">
      <div className="flex justify-between gap-3">{jour}{semaine}</div>
      <h1 className="text-3xl leading-tight font-bold nom">{title}</h1>
      <img src={imagePleine(theme)} alt="" aria-hidden="true" className="block w-full h-44 object-cover rounded-2xl border border-slate-700" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className={card}><Stat v={load?.acwr != null ? formatNumber(load.acwr, 2, 2) : '—'} l={load ? 'montée de charge' : 'charge : 28 jours d’historique'} /></div>
        <div className={card}><Stat v={load?.tsb != null ? `${load.tsb > 0 ? '+' : ''}${load.tsb}` : '—'} l={load ? `fraîcheur, forme ${forme.toLowerCase()}` : 'fraîcheur : 28 jours d’historique'} /></div>
      </div>
      <div className={card}>
        <div className="flex justify-between text-sm mb-2"><span className="text-slate-400">Semaine</span><span className="font-semibold tabular-nums">{hours} {week.target > 0 && goal}</span></div>
        <Jours w={week} />
      </div>
      <button type="button" onClick={onStart} className="w-full min-h-[64px] px-4 rounded-xl bg-sky-500 text-slate-950 flex items-center justify-between gap-3 text-left">
        <span><span className="block text-sm">{sub}</span><span className="block text-lg font-bold">{cta}</span></span><Play className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
      </button>
    </section>
  );

  if (kind === 'maquette') return (
    <section aria-label="Aujourd’hui">
      <div className="flex justify-between gap-3">{jour}{semaine}</div>
      <h1 className="mt-1 text-4xl leading-[1.05] font-bold text-balance nom">{title}</h1>
      <img src={imageMaquette(theme)} alt="" aria-hidden="true" className="block w-full max-w-[420px] mx-auto my-3" />
      <dl className="divide-y divide-slate-700 border-y border-slate-700">
        {([['Aujourd’hui', sub, ''], ['Cette semaine', hours, week.target > 0 ? goal : ''], ['État de forme', forme, load?.acwr != null ? `charge ${formatNumber(load.acwr, 2, 2)}` : '']] as const).map(([k, v, n]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 py-3"><dt className="text-sm shrink-0">{k}</dt><dd className="font-semibold text-right">{v} {n && <span className="text-sm font-normal text-slate-400">{n}</span>}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2.5 mt-4">
        <button type="button" onClick={onStart} className={`${mainBtn} flex-1`}>{cta}</button>
        <button type="button" onClick={onAgenda} className={ghostBtn}>Agenda</button>
      </div>
    </section>
  );

  return (
    <section aria-label="Aujourd’hui" className="relative -mx-4 -mt-5 sm:mx-0 sm:mt-0 sm:rounded-2xl overflow-hidden flex flex-col min-h-[560px] px-5 pb-4">
      <img src={imagePleine(theme)} alt="" aria-hidden="true" className="absolute inset-x-0 top-0 w-full h-[440px] object-cover object-top" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[441px]" style={{ background: 'linear-gradient(rgb(var(--slate-950) / 0.55), rgb(var(--slate-950) / 0) 22%, rgb(var(--slate-950) / 0) 42%, rgb(var(--slate-950) / 0.92) 72%, rgb(var(--slate-950)))' }} />
      <div className="relative mt-auto space-y-4">
        <div>
          {jour}
          <h1 className="mt-1 text-4xl leading-[1.05] font-bold text-balance nom">{title}</h1>
          <p className="mt-1 text-base">{sub}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat v={hours} l={goal} /><Stat v={`${formatNumber(week.km, 0)} km`} l="distance" /><Stat v={`${formatNumber(week.gainM, 0)} m`} l="dénivelé" />
        </div>
        <Jours w={week} />
        <button type="button" onClick={onStart} className={`${mainBtn} w-full`}>{cta}</button>
      </div>
    </section>
  );
}
