// Templates v6 : un style (src/themes/<id>.json) et, pour chaque écran, une variante de présentation (src/features/templates).
// Aucun calcul ici ni dans les variantes : elles reçoivent les mêmes données que l'affichage classique.

/** Écrans qui ont plusieurs présentations. « classique » : l'affichage d'avant la v6, toujours proposé. */
export const BLOCKS = {
  accueil: { label: 'Accueil', options: { image: 'Grande image', maquette: 'Maquette en relief', tableau: 'Tableau de bord' } },
  semaine: { label: 'Agenda', options: { sentier: 'Sentier', ligne: 'Ligne brisée', sommet: 'Ascension', axe: 'Axe' } },
  programme: { label: 'Programme', options: { massif: 'Massif', barres: 'Barres' } },
  seance: { label: 'Séance', options: { partition: 'Partition', blocs: 'Blocs', colonnes: 'Colonnes', courbe: 'Courbe' } },
  historique: { label: 'Historique', options: { galerie: 'Galerie de tracés', cretes: 'Profils de crête' } },
  fiche: { label: 'Fiche de sortie', options: { carte: 'Tracé en tête', affiche: 'Affiche' } },
  progres: { label: 'Progrès', options: { tableau: 'Tableau de bord', records: 'Records', courbes: 'Courbes', semaine: 'Semaine', regularite: 'Régularité' } },
  stats: { label: 'Statistiques', options: { bilan: 'Bilan', forme: 'Forme', mois: 'Volumes par mois', repartition: 'Répartition', annee: 'Année comparée' } },
  coach: { label: 'Coach', options: { preuves: 'Réponse avec preuves' } },
  bienetre: { label: 'Bien-être', options: { curseurs: 'Curseurs', couloir: 'Couloir personnel' } },
  profil: { label: 'Profil', options: { dossard: 'Dossard' } },
  enregistrer: { label: 'Enregistrement', options: { cadran: 'Grand chrono', tuiles: 'Tuiles' } },
  chaleur: { label: 'Carte de chaleur', options: { hexagones: 'Hexagones', lueur: 'Lueur' } },
  temps: { label: 'Carte du temps', options: { altitude: 'Temps par altitude', cercles: 'Cercles par lieu' } },
  guidage: { label: 'Guidage', options: { pente: 'Pente par 500 m' } }
} as const;
export type BlockId = keyof typeof BLOCKS;
export type Blocks = Partial<Record<BlockId, string>>;
const BLOCK_IDS = Object.keys(BLOCKS) as BlockId[];

/** Choix reçus du stockage, du compte ou d'une sauvegarde : tout ce qui n'est pas connu est écarté. */
export function cleanBlocks(raw: unknown): Blocks {
  if (!raw || typeof raw !== 'object') return {};
  const v = raw as Record<string, unknown>;
  return Object.fromEntries(BLOCK_IDS.filter((b) => typeof v[b] === 'string' && (v[b] === 'classique' || Object.keys(BLOCKS[b].options).includes(v[b] as string))).map((b) => [b, v[b]]));
}

/** Forme des onglets et des boutons : plein (fond coloré), ligne (souligné), pilule (arrondi). */
interface Template { forme: 'plein' | 'ligne' | 'pilule'; bar: string; light?: true; blocks: Required<Blocks> }
const mk = (forme: Template['forme'], bar: string, light: boolean, list: string): Template => {
  const v = list.split(' ');
  return { forme, bar, ...(light ? { light: true as const } : {}), blocks: Object.fromEntries(BLOCK_IDS.map((b, i) => [b, v[i]])) as Required<Blocks> };
};
// Dans l'ordre de BLOCKS : accueil, semaine, programme, séance, historique, fiche, progrès, stats, coach, bien-être, profil, enregistrer, chaleur, temps, guidage
export const V6 = {
  topographie: mk('plein', '#0E1F1A', false, 'image sentier massif partition galerie carte tableau bilan preuves curseurs dossard cadran lueur cercles classique'),
  releve: mk('plein', '#F2F5EE', true, 'maquette sentier barres partition cretes affiche courbes forme preuves couloir dossard tuiles hexagones altitude pente'),
  carbone: mk('ligne', '#0C0E0F', false, 'tableau ligne barres blocs galerie carte semaine repartition preuves curseurs dossard tuiles hexagones altitude pente'),
  fibre: mk('ligne', '#E9EBEC', true, 'tableau ligne barres blocs cretes affiche regularite mois preuves couloir dossard cadran hexagones altitude pente'),
  glacierbleu: mk('pilule', '#EAF3FB', true, 'image sommet massif colonnes galerie carte tableau bilan preuves curseurs dossard cadran lueur cercles classique'),
  serac: mk('pilule', '#06182A', false, 'image sommet massif colonnes cretes carte records forme preuves couloir dossard tuiles hexagones altitude classique'),
  obsidienne: mk('ligne', '#0B0C0E', false, 'image axe massif courbe cretes affiche regularite annee preuves curseurs dossard cadran lueur altitude classique'),
  calcaire: mk('ligne', '#F0EFEC', true, 'maquette axe barres courbe galerie carte courbes bilan preuves couloir dossard tuiles lueur altitude classique'),
  filon: mk('ligne', '#0B0A09', false, 'image axe massif courbe cretes affiche records annee preuves curseurs dossard tuiles lueur altitude classique'),
  neve: mk('pilule', '#EEF1F3', true, 'maquette sommet barres colonnes galerie carte semaine mois preuves couloir dossard cadran hexagones altitude classique')
} satisfies Record<string, Template>;
export type V6Id = keyof typeof V6;
export const isV6 = (t: string): t is V6Id => Object.keys(V6).includes(t);
