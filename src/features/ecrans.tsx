import { lazy, type ComponentType } from 'react';

type Tout = typeof import('./ecransTout');
/** Appelé par App dès que l'accueil est affiché : ouvrir un écran ensuite ne fait plus attendre. */
export const chargerEcrans = () => import('./ecransTout');
const ecran = <K extends keyof Tout>(k: K) => lazy(() => chargerEcrans().then((m) => ({ default: m[k] as ComponentType<any> }))) as unknown as Tout[K];

export const GlobalSearch = ecran('GlobalSearch'), PlanPreview = ecran('PlanPreview'), ProgressPanel = ecran('ProgressPanel');
export const SettingsPanel = ecran('SettingsPanel'), WearableConnectionsPanel = ecran('WearableConnectionsPanel'), CoachPanel = ecran('CoachPanel');
export const ActivitySheet = ecran('ActivitySheet'), StatsPanel = ecran('StatsPanel'), AthletePanel = ecran('AthletePanel');
export const AgendaPanel = ecran('AgendaPanel'), ProgramList = ecran('ProgramList'), RaceList = ecran('RaceList'), SessionLibrary = ecran('SessionLibrary');
