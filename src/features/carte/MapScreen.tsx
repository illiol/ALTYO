import { Plus, Upload } from 'lucide-react';
import { Suspense, lazy } from 'react';
import { TrackThumb } from '../../components/ActivityJournal';
import { SegmentedTabs } from '../../components/SegmentedTabs';
import { ScrollCue } from '../../components/ScrollCue';
import { SportIconBadge } from '../../components/SportIconBadge';
import { hrRefOf } from '../../domain/loadEngine';
import type { GuideRoute } from '../../lib/guide';
import { activityTitle, fullDate, kmText } from '../../lib/journal';
import type { PointOfInterest } from '../../lib/mapLayers';
import { importedPoisText, mergePois } from '../../lib/poiImport';
import type { ActivityRecord, AthleteProfile } from '../../types/altyo';

// Chargées à la demande : MapLibre et les vues cartographiques ne pèsent pas sur l'ouverture de l'appli
const HistoryMapView = lazy(() => import('../../components/HistoryMapView').then((m) => ({ default: m.HistoryMapView })));
const NavigationView = lazy(() => import('../../components/NavigationView').then((m) => ({ default: m.NavigationView })));
const Map2D3DView = lazy(() => import('../../components/Map2D3DView').then((m) => ({ default: m.Map2D3DView })));
const ClayExploreView = lazy(() => import('../../components/map/ClayExploreView').then((m) => ({ default: m.ClayExploreView })));
const AnalysisCockpit = lazy(() => import('../../components/map/AnalysisCockpit').then((m) => ({ default: m.AnalysisCockpit })));

const ClimbsView = lazy(() => import('../../components/map/ClimbsView').then((m) => ({ default: m.ClimbsView })));

export type CartesMode = 'replay' | 'chaleur' | 'temps' | 'montees' | 'navigation' | 'maquette' | 'analyse';
const MAP_GROUPS: { id: string; label: string; modes: [CartesMode, string][] }[] = [
  { id: 'parcours', label: 'Parcours', modes: [['navigation', 'Guider'], ['maquette', 'Maquette 3D']] },
  { id: 'sortie', label: 'Sortie', modes: [['analyse', 'Bilan'], ['replay', 'Replay 3D']] },
  { id: 'historique', label: 'Mes traces', modes: [['chaleur', 'Chaleur'], ['temps', 'Temps'], ['montees', 'Montées']] }
];
const MAP_SKELETON = <div role="status" aria-label="Chargement de la carte" className="h-[60vh] rounded-2xl bg-slate-800/60 animate-pulse" />;

type MapData = { guides?: GuideRoute[]; pois?: PointOfInterest[] };
interface Props {
  mode: CartesMode;
  onMode: (mode: CartesMode) => void;
  workspace: MapData & { profile: AthleteProfile; activities: ActivityRecord[] };
  onChange: (patch: (prev: MapData) => MapData) => void;
  racePois: PointOfInterest[];
  guideId?: string;
  replayId: string;
  onOpenActivity: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
}

/** Carte : Parcours (guider, maquette 3D), Sortie (bilan, replay 3D), Mes traces (chaleur, temps, montées). */
export function MapScreen({ mode, onMode, workspace, onChange, racePois, guideId, replayId, onOpenActivity, onAdd, onImport }: Props) {
  const { profile, activities, guides = [], pois = [] } = workspace;
  const mapGroup = MAP_GROUPS.find((g) => g.modes.some((m) => m[0] === mode)) ?? MAP_GROUPS[2];
  // Sous la carte, pour lui laisser la hauteur : la vue (guider, maquette…) et le « + »
  const mapViews = (
    <div className="flex gap-2 items-center">
      <SegmentedTabs className="flex-1" label={mapGroup.label} value={mode} onChange={onMode} tabs={mapGroup.modes.map(([id, label]) => ({ id, label }))} />
      <button type="button" onClick={onAdd} aria-haspopup="dialog" aria-label="Ajouter : importer un fichier ou ajouter une séance"
        className="w-12 h-12 shrink-0 rounded-full border border-slate-600 bg-slate-900 text-slate-100 flex items-center justify-center">
        <Plus className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="space-y-3">
      <SegmentedTabs label="Carte" value={mapGroup.id} onChange={(id) => { const g = MAP_GROUPS.find((x) => x.id === id)!; if (g !== mapGroup) onMode(g.modes[0][0]); }} tabs={MAP_GROUPS} />
      <div className="relative">
      {mode === 'maquette' ? (
        <Suspense fallback={MAP_SKELETON}>
          <ClayExploreView views={mapViews} activities={activities} guides={guides} pois={pois} racePois={racePois} onChangePois={(pois) => onChange(() => ({ pois }))} />
        </Suspense>
      ) : mode === 'analyse' ? (
        <Suspense fallback={MAP_SKELETON}>
          <AnalysisCockpit views={mapViews} activities={activities} maxHr={hrRefOf(profile, activities)} pois={[...racePois, ...pois]} />
        </Suspense>
      ) : mode === 'navigation' ? (
        <Suspense fallback={MAP_SKELETON}>
          <NavigationView views={mapViews}
            key={guideId ?? 'nav'}
            initialGuideId={guideId}
            activities={activities}
            guides={guides}
            pois={[...racePois, ...pois]}
            onAddPoi={(p) => onChange((prev) => ({ pois: [...(prev.pois ?? []), p] }))}
            onImportPois={(found) => { onChange((prev) => ({ pois: mergePois(prev.pois ?? [], found).list })); return importedPoisText(mergePois(pois, found)); }}
            onChangeGuides={(guides) => onChange(() => ({ guides }))}
            ownPois={pois}
            onPois={(pois) => onChange(() => ({ pois }))}
          />
        </Suspense>
      ) : mode === 'montees' ? (
        <Suspense fallback={MAP_SKELETON}>
          <ClimbsView views={mapViews} activities={activities} onOpenActivity={onOpenActivity} />
        </Suspense>
      ) : mode === 'replay' ? (
        <Suspense fallback={MAP_SKELETON}>
          <Map2D3DView views={mapViews}
            activities={activities}
            selectedActivityId={replayId}
            pois={pois}
            racePois={racePois}
            onAddPoi={(p) => onChange((prev) => ({ pois: [...(prev.pois ?? []), p] }))}
            onRemovePoi={(id) => onChange((prev) => ({ pois: (prev.pois ?? []).filter((x) => x.id !== id) }))}
            ftpWatts={profile.ftpWatts}
          />
        </Suspense>
      ) : (
        <Suspense fallback={MAP_SKELETON}>
          <HistoryMapView views={mapViews} activities={activities} mode={mode === 'temps' ? 'temps' : 'chaleur'} onOpenActivity={onOpenActivity} />
        </Suspense>
      )}
      </div>
      {(mode === 'temps' || mode === 'chaleur') && (() => {
        const noTrack = activities.filter((a) => a.points.length < 2).length;
        return (
          <section aria-label="Dernières sorties" className="space-y-3">
            {noTrack > 0 && (
              <p role="status" className="rounded-xl bg-slate-900 border border-amber-500/40 px-3 py-2.5 text-sm text-slate-200">
                {noTrack > 1 ? `${noTrack} séances importées` : '1 séance importée'} sans trace GPS : {noTrack > 1 ? 'elles comptent' : 'elle compte'} dans tes statistiques, pas sur la carte.
              </p>
            )}
            {activities.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                {activities.slice(0, 8).map((a) => (
                  <button key={a.id} type="button" onClick={() => onOpenActivity(a.id)}
                    className="shrink-0 w-[190px] rounded-2xl bg-slate-900 border border-slate-800 p-3 text-left flex flex-col gap-2">
                    <span className="flex items-center gap-2">
                      <SportIconBadge sport={a.sport} className="w-11 h-11" />
                      {a.points.length >= 2 && <TrackThumb points={a.points} w={100} h={44} className="flex-1 h-11 rounded-xl bg-slate-950" />}
                    </span>
                    <span className="text-sm font-semibold leading-snug nom">{activityTitle(a)}</span>
                    <span className="text-xs text-slate-400 mt-auto">{fullDate(a.date)}</span>
                    <span className="text-base font-bold leading-none tabular-nums">{kmText(a.distanceKm) ?? 'Sans distance'}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={onImport} className="w-full min-h-[48px] rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2">
              <Upload className="w-4 h-4" aria-hidden="true" /> Importer un fichier GPX
            </button>
          </section>
        );
      })()}
      <ScrollCue key={mode} />
    </div>
  );
}
