import { useState } from 'react';
import { Check } from 'lucide-react';
import { BLOCKS, V6, isV6, type BlockId, type V6Id } from '../lib/templates';
import { TEMPLATES, THEME_LABEL, blockOf, getBlocks, getTheme, setPreview, useLook, type Look, type ThemeChoice } from '../lib/theme';
import { TEMPLATE_IMAGE } from './TemplateHero';
import { IMAGE } from '../features/templates/images';

const duo = (a: string, b: string, p = 55) => `linear-gradient(135deg,${a} ${p}%,${b} ${p}%)`;
const SWATCH: Record<Exclude<ThemeChoice, V6Id>, string> = {
  tech: duo('#0B0F14', '#00D4FF'), jour: duo('#F3F8FC', '#0068B8'), balisage: duo('#FFFFFF', '#C8102E'), meleze: duo('#16120E', '#E3A04A'), etatmajor: duo('#F2EAD9', '#8A3B1E'),
  sentier: `center/cover url(${TEMPLATE_IMAGE.sentier})`,
  courbes: `center/220% url(${TEMPLATE_IMAGE.courbes}), #8EA896`,
  crepuscule: `center/cover url(${TEMPLATE_IMAGE.crepuscule})`,
  maquette: `0 0/600% 400% url(${TEMPLATE_IMAGE.maquette}), #E4EAF1`,
  crete: `center/cover url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 96"><path fill="#0B100C" d="M0 0h160v96H0z"/><path fill="#8FAE4E" d="M0 82l14-16 12 9 16-31 13 17 15-29 11 14 7-10v60H0z"/><path fill="#243027" d="M88 36l12 24 18-37 14 24 12-13 16 30v32H88z"/><path fill="none" stroke="#C9F26B" stroke-width="2.5" d="M0 82l14-16 12 9 16-31 13 17 15-29 11 14 7-10"/><circle cx="88" cy="36" r="4" fill="#fff"/></svg>')}")`,
  soleil: duo('#FFFFFF', '#000000'), auto: duo('#0B0F14', '#F3F8FC', 50)
};
const court = (t: ThemeChoice) => THEME_LABEL[t].split(' (')[0];
const same = (a: Look, b: Look) => a.theme === b.theme && JSON.stringify(Object.entries(a.blocks).sort()) === JSON.stringify(Object.entries(b.blocks).sort());
/** Montre l'apparence sans l'enregistrer ; revenir à celle qui est enregistrée ferme l'aperçu. */
const essayer = (look: Look) => setPreview(same(look, { theme: getTheme(), blocks: getBlocks() }) ? null : look);

/** Moi › Paramètres › Apparence : templates en images, couleurs seules, et présentation écran par écran. */
export function AppearancePanel() {
  const look = useLook(), theme = look.theme, base = { theme, blocks: {} };
  const [openAtStart] = useState(look.preview); // ensuite, c'est l'utilisateur qui ouvre et referme
  const pick = (t: ThemeChoice) => essayer({ theme: t, blocks: {} });
  const tile = (t: ThemeChoice, thumb: React.ReactNode) => (
    <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => pick(t)}
      className={`overflow-hidden rounded-xl border-2 text-left ${theme === t ? 'border-emerald-500' : 'border-slate-800'}`}>
      {thumb}
      <span className="flex items-center gap-2 px-3 min-h-[44px] text-sm font-semibold">{court(t)}{theme === t && <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />}</span>
    </button>
  );
  const custom = Object.keys(look.blocks).length;
  return (
    <section aria-label="Apparence" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
      <h2 className="text-base font-bold">Apparence</h2>
      <p className="text-sm text-slate-400">Actuel : <span className="font-semibold text-slate-100">{THEME_LABEL[getTheme()]}</span>. Touche un template pour l’essayer dans toute l’appli ; rien n’est enregistré avant « Appliquer ».</p>
      <details open={openAtStart}>
        <summary className="cursor-pointer min-h-[48px] flex items-center text-sm font-semibold text-sky-300">Choisir un template</summary>
        <div role="radiogroup" aria-label="Template" className="space-y-3 pt-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(Object.keys(V6) as V6Id[]).map((t) => tile(t, <span aria-hidden="true" className="block h-28 overflow-hidden" style={{ background: V6[t].bar }}><img src={IMAGE[t]} alt="" loading="lazy" className={`w-full h-full ${/releve|calcaire|neve/.test(t) ? 'object-contain p-1' : 'object-cover object-top'}`} /></span>))}
          </div>
          <h3 className="text-sm font-semibold">Autres habillages</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{TEMPLATES.map((t) => tile(t, <span aria-hidden="true" className="block h-24" style={{ background: SWATCH[t] }} />))}</div>
          <h3 className="text-sm font-semibold">Couleurs seules</h3>
          <div className="grid gap-2">
            {(Object.keys(SWATCH) as Exclude<ThemeChoice, V6Id>[]).filter((t) => !(TEMPLATES as readonly string[]).includes(t)).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => pick(t)}
                className={`flex items-center gap-3 min-h-[52px] px-3 rounded-xl border text-left ${theme === t ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/40'}`}>
                <span aria-hidden="true" className="w-9 h-9 rounded-lg border border-slate-700 shrink-0" style={{ background: SWATCH[t] }} />
                <span className="flex-1 text-sm font-semibold">{THEME_LABEL[t]}</span>
                {theme === t && <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer min-h-[48px] flex items-center text-sm font-semibold text-sky-300">Personnaliser écran par écran{custom > 0 && ` (${custom})`}</summary>
        <div className="space-y-2 pt-2">
          <p className="text-sm text-slate-400">Chaque écran peut prendre la présentation d’un autre template. « Classique » : l’affichage d’origine d’ALTYO.</p>
          {(Object.keys(BLOCKS) as BlockId[]).map((id) => {
            const own = blockOf(base, id), options: Record<string, string> = { ...BLOCKS[id].options, classique: 'Classique' };
            return (
              <label key={id} className="flex items-center justify-between gap-3 text-sm">
                <span>{BLOCKS[id].label}</span>
                <select aria-label={BLOCKS[id].label} value={blockOf(look, id)} onChange={(e) => { const { [id]: _, ...rest } = look.blocks; essayer({ theme, blocks: e.target.value === own ? rest : { ...rest, [id]: e.target.value } }); }}
                  className="w-52 min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm">
                  {Object.entries(options).map(([v, l]) => <option key={v} value={v}>{l}{v === own ? ' (d’origine)' : ''}</option>)}
                </select>
              </label>
            );
          })}
          {custom > 0 && <button type="button" onClick={() => essayer(base)} className="min-h-[48px] px-4 rounded-xl border border-slate-700 text-sm font-semibold">Revenir aux présentations {isV6(theme) ? `de ${court(theme)}` : 'classiques'}</button>}
        </div>
      </details>
      <p className="text-sm text-slate-400">L’apparence suit ton compte et ta sauvegarde. Plein soleil se règle aussi en un geste depuis la carte.</p>
    </section>
  );
}
