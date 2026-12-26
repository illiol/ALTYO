import topographie from '../../assets/templates/topographie.webp';
import releve from '../../assets/templates/releve.webp';
import carbone from '../../assets/templates/carbone.webp';
import fibre from '../../assets/templates/fibre.webp';
import glacierbleu from '../../assets/templates/glacierbleu.webp';
import serac from '../../assets/templates/serac.webp';
import obsidienne from '../../assets/templates/obsidienne.webp';
import calcaire from '../../assets/templates/calcaire.webp';
import filon from '../../assets/templates/filon.webp';
import neve from '../../assets/templates/neve.webp';
import nevesommet from '../../assets/templates/nevesommet.webp';
import type { V6Id } from '../../lib/templates';

/** Image de chaque template (relief dessiné, purement décoratif : le tracé qui y figure n'est pas une sortie de l'utilisateur). */
export const IMAGE: Record<V6Id, string> = { topographie, releve, carbone, fibre, glacierbleu, serac, obsidienne, calcaire, filon, neve };

// Une présentation choisie sur un autre template prend l'image du même genre, claire ou sombre.
const RELIEF: string[] = ['releve', 'calcaire', 'neve'];
export const isClair = () => document.documentElement.hasAttribute('data-clair') || ['jour', 'balisage', 'etatmajor', 'soleil', 'courbes', 'maquette'].includes(document.documentElement.dataset.theme ?? '');
export const imagePleine = (t: string) => (t in IMAGE && !RELIEF.includes(t) ? IMAGE[t as V6Id] : isClair() ? nevesommet : obsidienne);
export const imageMaquette = (t: string) => (RELIEF.includes(t) ? IMAGE[t as V6Id] : isClair() ? releve : calcaire);
export const imageSommet = (t: string) => (t === 'glacierbleu' || t === 'serac' || t === 'obsidienne' ? IMAGE[t] : isClair() ? nevesommet : obsidienne);
