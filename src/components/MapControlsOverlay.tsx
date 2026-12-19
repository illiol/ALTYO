import React from 'react';
import { Layers, LocateFixed, Route as RouteIcon, Upload } from 'lucide-react';
import { BASE_LABEL, type BaseChoice, type MapBase } from '../lib/basemaps';
import { OVERLAYS, overlayAvailable } from '../lib/mapOverlays';
import { SunModeButton } from './SunModeButton';
import type { OverlayPrefs } from '../lib/mapOverlays';
import { MapLayersSheet } from './MapLayersSheet';

interface Props {
  viewMode: '3d' | '2d';
  onToggleViewMode: () => void;
  layersOpen: boolean;
  onToggleLayers: () => void;
  onCloseLayers: () => void;
  lat: number;
  lon: number;
  france: boolean;
  baseChoice: BaseChoice;
  resolvedBase: MapBase;
  onSelectBase: (choice: BaseChoice) => void;
  overlays: OverlayPrefs;
  onChangeOverlays: React.Dispatch<React.SetStateAction<OverlayPrefs>>;
  activeTab: 'prepare' | 'replay' | 'navigate';
  canEditGuides: boolean;
  planning: boolean;
  onTogglePlanning: () => void;
  onTriggerImport: () => void;
  onLocate?: () => void;
}

const OVERLAY_BTN_CLASS =
  'min-h-[48px] min-w-[48px] justify-center px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 hover:border-slate-500 text-slate-100 text-xs font-semibold flex items-center gap-1.5 backdrop-blur transition';

export const MapControlsOverlay: React.FC<Props> = ({
  viewMode,
  onToggleViewMode,
  layersOpen,
  onToggleLayers,
  onCloseLayers,
  lat,
  lon,
  france,
  baseChoice,
  resolvedBase,
  onSelectBase,
  overlays,
  onChangeOverlays,
  activeTab,
  canEditGuides,
  planning,
  onTogglePlanning,
  onTriggerImport,
  onLocate
}) => {
  const activeOverlays = OVERLAYS.filter((o) => overlays.on[o.id] && overlayAvailable(o, resolvedBase, france)).length;
  return (
    <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-2">
      <div role="group" aria-label="Mode d’affichage de la carte" className="flex rounded-xl overflow-hidden border border-slate-700 bg-slate-950/90 backdrop-blur">
        {(['2d', '3d'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={viewMode === m}
            aria-label={m === '3d' ? 'Relief 3D' : 'Carte à plat'}
            onClick={() => viewMode !== m && onToggleViewMode()}
            className={`min-h-[48px] min-w-[48px] px-3 text-xs font-semibold ${viewMode === m ? 'bg-emerald-500 text-slate-950' : 'text-slate-100'}`}
          >
            {m === '3d' ? '3D' : '2D'}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onToggleLayers}
        className={OVERLAY_BTN_CLASS}
        aria-expanded={layersOpen}
      >
        <Layers className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="max-w-[10.5rem] truncate">Couches · {BASE_LABEL[resolvedBase]}{activeOverlays ? ` + ${activeOverlays}` : ''}</span>
      </button>

      {onLocate && (
        <button type="button" onClick={onLocate} className={OVERLAY_BTN_CLASS} aria-label="Me localiser sur la carte">
          <LocateFixed className="w-4 h-4" aria-hidden="true" />
          <span>Moi</span>
        </button>
      )}
      <SunModeButton />

      <MapLayersSheet
        showEco
        open={layersOpen}
        onClose={onCloseLayers}
        lat={lat}
        lon={lon}
        france={france}
        baseChoice={baseChoice}
        resolvedBase={resolvedBase}
        onSelectBase={onSelectBase}
        overlays={overlays}
        onChangeOverlays={onChangeOverlays}
      />

      {activeTab === 'prepare' && canEditGuides && (
        <button
          type="button"
          onClick={onTogglePlanning}
          aria-pressed={planning}
          className={`${OVERLAY_BTN_CLASS} ${planning ? 'ring-2 ring-emerald-400' : ''}`}
          aria-label="Tracer un parcours sur la carte"
        >
          <RouteIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tracé</span>
        </button>
      )}

      {activeTab === 'navigate' && canEditGuides && (
        <button
          type="button"
          onClick={onTriggerImport}
          className={OVERLAY_BTN_CLASS}
          aria-label="Importer un parcours (GPX, KML, TCX ou GeoJSON)"
        >
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Importer</span>
        </button>
      )}
    </div>
  );
};
