// Consignes techniques par type de séance du catalogue : éducatifs, placement, points d'attention.
// Ce sont des repères d'entraînement généraux (aucune donnée de l'athlète n'est supposée) ; les chiffres
// personnels (allures, puissances, FC, distances par répétition) viennent de sessionSteps et du profil.
import type { SportId } from '../types/altyo';

export interface Tips { warmup?: string[]; focus: string[] }

const EDUC_RUN = 'Éducatifs, 2 × 20 m chacun : montées de genoux, talons-fesses, pas chassés, foulées bondissantes';

const TIPS: Partial<Record<SportId, Record<string, Tips>>> = {
  running: {
    EF: { focus: ['Foulée relâchée, épaules basses, bras le long du corps', 'Test de la parole : si tu ne peux plus parler en phrases, ralentis'] },
    VMA: { warmup: [EDUC_RUN, '2 lignes droites progressives de 80 m'], focus: ['La dernière répétition aussi vite que la première : pars régulier', 'Sur piste ou terrain plat et sûr, avec repères de distance'] },
    Seuil: { warmup: [EDUC_RUN], focus: ['Allure stable sur tout le bloc, sans accélérer à la fin', 'Si une répétition ne tient plus l’allure, raccourcis-la plutôt que de ralentir'] },
    'Sortie longue': { focus: ['Boire toutes les 15 à 20 min, commencer à manger après 1 h', 'Teste la nutrition et le matériel prévus pour la course'] },
    Allure: { warmup: [EDUC_RUN], focus: ['Cale l’allure de course visée dès le premier bloc', 'Entraîne-toi à boire sans casser l’allure'] }
  },
  trail: {
    EF: { focus: ['En montée, raccourcis la foulée et reste en Z2, quitte à marcher', 'En descente, regard 3 à 4 m devant, pas courts et rapides'] },
    Cotes: { warmup: [EDUC_RUN], focus: ['Pente régulière de 6 à 10 %', 'Buste légèrement penché vers l’avant, bras actifs, appuis sur l’avant du pied', 'Redescends au trot, sans freiner'] },
    'Rando-course': { focus: ['Bâtons plantés à hauteur du pied, poussée vers l’arrière', 'Passe en marche active dès que la pente devient raide'] },
    'Sortie longue': { focus: ['Pars plus lentement que tu n’en as envie : la fin doit rester facile', 'Teste la nutrition, le sac et les chaussures prévus pour la course'] },
    Ultra: { focus: ['Alterne course et marche dès le début', 'Mange et bois à heures fixes, selon ce que ton estomac tolère à l’entraînement'] }
  },
  road_cycling: {
    Endurance: { focus: ['Cadence souple, autour de 85 à 95 tr/min', 'Bois un bidon par heure environ, selon la chaleur'] },
    Force: { focus: ['En bosse, assis, cadence basse (50 à 60 tr/min)', 'Tronc gainé, pas de balancement du buste'] },
    PMA: { focus: ['Cadence élevée sur les intervalles (95 tr/min et plus)', 'Récupération en pédalage très souple'] },
    Seuil: { focus: ['Puissance stable du début à la fin, sans à-coups', 'Position aérodynamique si la route le permet'] }
  },
  mtb: {
    Endurance: { focus: ['Regard loin devant, poids sur les pédales en descente', 'Passe les vitesses avant la bosse, pas dedans'] },
    Puissance: { focus: ['Relances en danseuse de 10 à 15 s sur un braquet un peu dur', 'Récupération complète entre deux relances'] }
  },
  gravel: {
    'Sortie longue': { focus: ['Pression des pneus adaptée au terrain', 'Mange toutes les 45 min environ'] },
    Seuil: { focus: ['Effort régulier malgré les changements de revêtement'] }
  },
  swimming: {
    Technique: { warmup: ['200 m souple, nages variées'], focus: ['Éducatifs, 4 × 50 m chacun : rattrapé, poing fermé, 6 battements par bras', 'Expire complètement dans l’eau'] },
    Endurance: { focus: ['Respiration tous les 3 temps', 'Compte tes mouvements de bras par longueur pour garder la même allure'] },
    Vitesse: { warmup: ['300 m progressif + 4 × 25 m accélérés'], focus: ['Même temps sur chaque 100 m', 'Virages et coulées soignés'] }
  },
  triathlon: {
    Brick: { focus: ['Prépare la transition : chaussures et dossard prêts', 'Les 10 premières minutes de course : petite foulée, cadence rapide'] }
  },
  hiking: {
    Endurance: { focus: ['Sac chargé comme en course ou en sortie réelle', 'Pas régulier, sans arrêt en montée'] },
    Cotes: { focus: ['Pas courts et réguliers, respiration calée sur le pas', 'Bâtons pour soulager les cuisses en descente'] }
  },
  ski_touring: {
    'Endurance montée': { focus: ['Vérifie le bulletin d’avalanche (BERA) et la météo avant de partir', 'Foulée glissée, cales adaptées à la pente', 'Entraîne les conversions sur terrain facile'] },
    'Intervalles montée': { focus: ['Choisis une pente sûre et connue', 'Peaux bien collées, poussée de bâtons active'] },
    'Résistance musculaire': { focus: ['Chaise, fentes et squats lents, genoux dans l’axe'] },
    Descente: { focus: ['Vérifie le BERA avant toute sortie', 'Virages courts en neige variée, poids sur le ski aval'] },
    'Sortie longue': { focus: ['BERA et météo consultés, itinéraire connu, départ tôt', 'DVA, pelle et sonde vérifiés au départ'] }
  },
  ski_nordic: {
    Endurance: { focus: ['Skating : alterne un temps et deux temps selon la pente', 'Poussée de jambe complète, transfert du poids d’un ski à l’autre'] },
    Intervalles: { focus: ['Effort régulier sur chaque intervalle', 'Récupération en glisse souple'] },
    Technique: { warmup: ['10 min de glisse facile'], focus: ['Éducatifs sans bâtons, 4 × 200 m, pour l’équilibre sur un ski', 'Bras fixes en double poussée : c’est le buste qui pousse'] },
    'Sortie longue': { focus: ['Boissons chaudes et vêtement sec dans le sac'] },
    'Haut du corps': { focus: ['Double poussée : le buste s’enroule, les bras restent fixes', 'Gainage abdominal pendant toute la séance'] }
  }
};

export function sessionTips(sport: SportId, sessionType: string): Tips | null {
  return TIPS[sport]?.[sessionType] ?? null;
}
