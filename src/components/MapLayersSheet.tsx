import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BASE_LABEL, choicesAt, type BaseChoice, type MapBase } from '../lib/basemaps';
import { OVERLAYS, overlayAvailable, type OverlayDef, type OverlayId, type OverlayPrefs } from '../lib/mapOverlays';
import { loadEco, saveEco, type EcoPref } from '../lib/ecoMode';

interface Props {
  open: boolean;
  onClose: () => void;
  lat: number;
  lon: number;
  france: boolean;
  baseChoice: BaseChoice;
  resolvedBase: MapBase;
  onSelectBase: (choice: BaseChoice) => void;
  overlays: OverlayPrefs;
  onChangeOverlays: React.Dispatch<React.SetStateAction<OverlayPrefs>>;
  /** Couches proposées (par défaut toutes ; la navigation exclut l'ombrage, qui demande le relief 3D). */
  overlayDefs?: OverlayDef[];
  /** Choix du mode économe (relief 3D) : seulement sur les cartes qui ont un relief. */
  showEco?: boolean;
}

export const MapLayersSheet: React.FC<Props> = ({
  open,
  onClose,
  lat,
  lon,
  france,
  baseChoice,
  resolvedBase,
  onSelectBase,
  overlays,
  onChangeOverlays,
  overlayDefs = OVERLAYS,
  showEco = false
}) => {
  const [eco, setEco] = useState<EcoPref>(loadEco);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const availableChoices = choicesAt(lat, lon);
  const availableOverlays = overlayDefs.filter((o) => overlayAvailable(o, resolvedBase, france));
  const hasRasterOverlays = overlayDefs.some((o) => o.url && overlayAvailable(o, resolvedBase, france));

  const chipClass = (active: boolean) =>
    `px-3 min-h-[44px] rounded-lg text-xs border transition ${
      active
        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300 font-medium'
        : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-slate-200'
    }`;

  return (
    <div
      role="dialog"
      aria-label="Couches et fonds de carte"
      className="rounded-xl bg-slate-950/95 border border-slate-700 p-3 space-y-2.5 w-64 max-h-[46vh] overflow-y-auto text-xs shadow-xl backdrop-blur"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-100">Fonds et couches</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le panneau des couches"
          className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Fond de carte">
        {availableChoices.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => {
              onSelectBase(c.id);
            }}
            aria-pressed={baseChoice === c.id}
            className={chipClass(baseChoice === c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <p className="text-slate-300 leading-relaxed">
        {BASE_LABEL[resolvedBase]}. « Plan » et « Photo » changent de fournisseur selon le lieu.
      </p>

      <div className="border-t border-slate-800 pt-2 space-y-2" role="group" aria-label="Couches superposées">
        {availableOverlays.map((o) => {
          const checked = overlays.on[o.id];
          return (
            <div key={o.id}>
              <label title={o.hint} className="flex items-center gap-2 min-h-[32px] text-slate-100 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const nextChecked = e.target.checked;
                    onChangeOverlays((prev) => ({
                      ...prev,
                      on: { ...prev.on, [o.id as OverlayId]: nextChecked }
                    }));
                  }}
                  className="w-4 h-4 accent-[#00D2FF]"
                />
                <span>{o.label}</span>
              </label>
              {checked && o.id === 'pentes' && <><p className="text-slate-300 pl-6 leading-relaxed">{o.hint}</p><div className="pl-6"><SlopeLegend /></div></>}
            </div>
          );
        })}

        {hasRasterOverlays ? (
          <label className="block text-slate-300 pt-1">
            <span>Transparence des couches</span>
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.1}
              value={overlays.opacity}
              onChange={(e) => {
                const nextOpacity = Number(e.target.value);
                onChangeOverlays((prev) => ({ ...prev, opacity: nextOpacity }));
              }}
              className="w-full mt-1 accent-[#00D2FF]"
            />
          </label>
        ) : (
          <p className="text-slate-400 leading-relaxed">
            Pentes et courbes de niveau : France seulement (couches IGN).
          </p>
        )}

        {showEco && (
          <div className="border-t border-slate-800 pt-2 space-y-1.5" role="group" aria-label="Relief 3D et batterie">
            <p className="text-slate-200 font-semibold">Relief 3D et batterie</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([['auto', 'Auto'], ['on', 'Économe'], ['off', 'Toujours 3D']] as const).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={eco === v} onClick={() => { setEco(v); saveEco(v); }} className={`min-h-[44px] rounded-lg border text-xs ${eco === v ? 'bg-sky-500 text-slate-950 border-sky-300 font-semibold' : 'border-slate-700 text-slate-200'}`}>{label}</button>
              ))}
            </div>
            <p className="text-slate-300 leading-relaxed">{eco === 'auto' ? 'La carte passe à plat si la batterie est faible ou si l’appareil rame.' : eco === 'on' ? 'Carte à plat, sans relief : consomme moins.' : 'Le relief reste affiché, même si la carte ralentit.'}</p>
          </div>
        )}
      </div>
    </div>
  );
};

/** Classes de la couche IGN « Pentes de montagne » (30, 35, 40, 45°). Couleurs reprises de la légende Géoportail ; voir docs/DECISIONS.md. */
export const SLOPE_CLASSES: [string, string][] = [['#FFE600', '30 à 35°'], ['#FF9900', '35 à 40°'], ['#E3001B', '40 à 45°'], ['#8E3DB8', 'plus de 45°']];
export function SlopeLegend({ compact = false }: { compact?: boolean }) {
  return (
    <ul aria-label="Légende des pentes" className={`flex flex-wrap gap-x-3 gap-y-1 ${compact ? 'text-xs' : 'text-sm'} text-slate-200`}>
      {SLOPE_CLASSES.map(([c, t]) => (
        <li key={t} className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block w-3.5 h-3.5 rounded-sm border border-black/30" style={{ background: c }} />{t}</li>
      ))}
    </ul>
  );
}
