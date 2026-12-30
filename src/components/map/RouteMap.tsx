import { isClair } from '../../features/templates/images';
import { AltyoMapCanvas } from './AltyoMapCanvas';

/** Carte d'un parcours posée dans l'accueil : à plat, sans geste (la page défile), claire ou sombre comme le thème. */
export const RouteMap = ({ id, line, label, className }: { id: string; line: [number, number][]; label: string; className: string }) => (
  <AltyoMapCanvas mode="ANALYSIS_COCKPIT" variant={isClair() ? 'IGN_SCAN25' : 'TOPO_DARK'} route={line} fitKey={id} terrain3d={false} gestures="fixe" className={className} ariaLabel={label} />
);
