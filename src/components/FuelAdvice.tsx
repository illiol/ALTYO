import { CARBS_25, PROTEIN_20, bringText, fuelFor } from '../domain/nutrition';
import type { PlannedSession } from '../types/altyo';

const Care = () => <p className="text-sm text-slate-400">Repères généraux : ajuste selon ta faim et ton estomac. Diabète, grossesse, troubles digestifs ou alimentaires : suis l’avis de ton médecin ou d’un diététicien.</p>;
const Foods = ({ title, items }: { title: string; items: string[] }) => <p className="text-sm text-slate-300"><span className="font-semibold text-slate-200">{title} </span>{items.join(', ')}.</p>;

/** « Manger et boire » d'une séance : avant, pendant, après, et quoi emporter. */
export function FuelAdvice({ session }: { session: Pick<PlannedSession, 'sport' | 'targetDurationMin' | 'intensityZone'> }) {
  const f = fuelFor(session), bring = bringText(f);
  return (
    <details>
      <summary className="cursor-pointer min-h-[48px] flex items-center text-sm font-semibold text-sky-300">Manger et boire</summary>
      <div className="space-y-3 pb-2">
        {bring && <p className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-sm text-slate-200"><span className="block text-slate-400">À emporter</span>{bring}</p>}
        {([['Avant', f.before], ['Pendant', f.during], ['Après', f.after]] as const).map(([k, l]) => (
          <div key={k} className="text-sm text-slate-300"><p className="font-semibold text-slate-200">{k}</p><ul className="list-disc pl-5 space-y-1">{l.map((t) => <li key={t}>{t}</li>)}</ul></div>
        ))}
        {f.bring?.carbsG && <Foods title="Une portion de 25 g de glucides :" items={CARBS_25} />}
        <Care />
      </div>
    </details>
  );
}

/** Repères de nutrition, toutes séances confondues. */
export const FuelGuide = () => (
  <>
    <table className="w-full text-sm text-left">
      <thead><tr className="text-slate-400"><th className="font-normal py-1.5 pr-2">Durée</th><th className="font-normal py-1.5">Pendant l’effort</th></tr></thead>
      <tbody className="text-slate-200">
        {[['Moins de 1 h 15', 'De l’eau, à ta soif'], ['1 h 15 à 2 h 30', 'Eau + 30 à 60 g de glucides par heure'], ['Plus de 2 h 30', 'Eau, 60 à 90 g de glucides par heure si ton estomac y est habitué, et du salé']].map(([a, b]) => <tr key={a} className="border-t border-slate-800 align-top"><td className="py-2 pr-3 whitespace-nowrap font-semibold">{a}</td><td className="py-2">{b}</td></tr>)}
      </tbody>
    </table>
    <Foods title="25 g de glucides :" items={CARBS_25} />
    <Foods title="20 g de protéines :" items={PROTEIN_20} />
    <div className="text-sm text-slate-300"><p className="font-semibold text-slate-200">La semaine d’une course</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Rien de nouveau : seulement ce que tu as déjà testé en sortie longue.</li>
        <li>Les 1 à 2 jours avant une course de plus de 2 h : une plus grande part de féculents, moins de fibres et de gras.</li>
        <li>Le matin : ton petit déjeuner habituel, 3 h avant le départ.</li>
        <li>Repère les ravitaillements sur le parcours et ce qu’on y trouve.</li>
      </ul>
    </div>
    <Care />
  </>
);
