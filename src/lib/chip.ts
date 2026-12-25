/** Bouton de choix : le même style partout, 44 px de haut. Le bouton porte `aria-pressed`. */
export const chip = (on: boolean) => `px-3 min-h-[44px] rounded-xl border text-xs font-semibold ${on ? 'bg-sky-500/[0.14] text-sky-400 border-sky-500' : 'border-slate-600 text-slate-200 bg-slate-900'}`;
