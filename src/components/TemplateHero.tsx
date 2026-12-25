import React, { useRef, useState } from 'react';
import type { TemplateId } from '../lib/theme';
import { ridgePoints } from '../domain/weekRidge';
import sentier from '../assets/templates/sentier.webp';
import courbes from '../assets/templates/courbes.webp';
import crepuscule from '../assets/templates/crepuscule.webp';
import maquette from '../assets/templates/maquette.webp';
import { toIso } from '../domain/planCalendar';

export const TEMPLATE_IMAGE: Partial<Record<TemplateId, string>> = { sentier, courbes, crepuscule, maquette };

/** Relief en 24 vues (planche 6 × 4) que l'on fait tourner au doigt ou aux flèches du clavier. */
function Relief() {
  const [f, setF] = useState(0);
  const drag = useRef<{ x: number; f: number } | null>(null);
  const turn = (n: number) => setF(((n % 24) + 24) % 24);
  return (
    <div role="slider" tabIndex={0} aria-label="Relief de montagne, à faire tourner" aria-valuemin={0} aria-valuemax={345} aria-valuenow={f * 15} aria-valuetext={`${f * 15} degrés`}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') turn(f + 1); else if (e.key === 'ArrowLeft') turn(f - 1); }}
      onPointerDown={(e) => { drag.current = { x: e.clientX, f }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current) turn(drag.current.f - Math.round((e.clientX - drag.current.x) / 12)); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      className="mx-auto w-full max-w-[430px] aspect-[560/495] -mt-6 -mb-6 cursor-grab touch-pan-y"
      style={{ backgroundImage: `url(${maquette})`, backgroundSize: '600% 400%', backgroundPosition: `${(f % 6) * 20}% ${(Math.floor(f / 6) * 100) / 3}%` }} />
  );
}

function Ridge({ weeks }: { weeks: { start: string; hours: number }[] }) {
  const W = 360, H = 130, now = weeks.findIndex((x, i) => !weeks[i + 1] || weeks[i + 1].start > toIso());
  const p = ridgePoints(weeks.map((x) => x.hours), W, H), d = 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  const x = ((now + 0.5) * W) / weeks.length, y = p.find((q) => Math.abs(q[0] - x) < 0.01)?.[1] ?? H;
  const h = (v: number) => `${Math.floor(v)} h ${String(Math.round((v % 1) * 60)).padStart(2, '0')}`;
  return (
    <figure className="mt-5">
      <svg viewBox={`-2 -10 ${W + 4} ${H + 10}`} className="block w-full h-auto" role="img" aria-label={`Heures par semaine, ${h(weeks[now].hours)} cette semaine, réalisé et prévu`}>
        <clipPath id="crete-fait"><rect x="-2" y="-10" width={x + 2} height={H + 10} /></clipPath>
        <path d={`${d}V${H}H0z`} fill="rgb(var(--slate-800))" />
        <path d={`${d}V${H}H0z`} fill="rgb(var(--sky-500) / 0.55)" clipPath="url(#crete-fait)" />
        <path d={d} fill="none" stroke="rgb(var(--slate-600))" strokeWidth="2" strokeLinejoin="round" />
        <path d={d} fill="none" stroke="rgb(var(--sky-500))" strokeWidth="3" strokeLinejoin="round" clipPath="url(#crete-fait)" />
        <path d={`M${x} ${y}V${H}`} stroke="rgb(var(--slate-50))" strokeWidth="1.5" strokeDasharray="3 4" />
        <circle cx={x} cy={y} r="6" fill="rgb(var(--slate-50))" stroke="rgb(var(--slate-950))" strokeWidth="3" />
      </svg>
      <figcaption className="mt-2 text-sm text-slate-400">Chaque sommet est une semaine. Celle-ci : {h(weeks[now].hours)}, réalisé et prévu.</figcaption>
    </figure>
  );
}

interface Props {
  template: TemplateId; date: string; firstName: string;
  session?: { title: string; targetDurationMin: number; intensityZone: string };
  weeks: { start: string; hours: number }[];
  onStart: () => void;
  /** Le conseil du jour est de lever le pied : le bouton ne pousse plus à faire la séance prévue. */
  caution: boolean;
}

/** Tête de l'accueil dans les templates : la date, la séance du jour, et l'image du template. */
export function TemplateHero({ template, date, firstName, session, weeks, onStart, caution }: Props) {
  const full = template === 'sentier' || template === 'crepuscule' || template === 'courbes';
  return (
    <section aria-label="Aujourd’hui" className={`relative -mx-4 -mt-5 px-5 pt-5 pb-6 overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-3xl flex flex-col ${full ? 'min-h-[400px]' : ''}`}
      style={template === 'courbes' ? { backgroundColor: '#8EA896' } : undefined}>
      {full && <img src={TEMPLATE_IMAGE[template]} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover" />}
      {full && <div aria-hidden="true" className="absolute inset-0" style={{ background: template === 'courbes'
        ? 'linear-gradient(#8EA896 34%, rgb(142 168 150 / 0) 62%, rgb(142 168 150 / 0) 82%, rgb(var(--slate-950)))'
        : 'linear-gradient(rgb(var(--slate-950) / 0.72), rgb(var(--slate-950) / 0.30) 44%, rgb(var(--slate-950) / 0) 66%, rgb(var(--slate-950)))' }} />}
      <div className="relative">
        <p className="text-sm font-medium first-letter:capitalize" style={{ color: template === 'courbes' ? '#0E2119' : undefined }}>{date}</p>
        <h1 className="mt-1 text-4xl leading-none font-bold text-balance">{session ? session.title : `Bonjour ${firstName}`}</h1>
        {session && <p className="mt-2 text-base font-medium">{session.targetDurationMin} min, zone {session.intensityZone.slice(1)}{caution ? ', à adapter' : ''}</p>}
      </div>
      {template === 'maquette' && <Relief />}
      {template === 'crete' && <Ridge weeks={weeks} />}
      <button type="button" onClick={onStart} className={`relative self-start min-h-[52px] px-6 rounded-full bg-sky-500 text-slate-950 text-base font-bold ${full ? 'mt-auto' : 'mt-5'}`}>
        {session && !caution ? 'Démarrer la séance' : 'Enregistrer une sortie'}
      </button>
    </section>
  );
}
