// Fiches d'exercices : dessin du mouvement, placement, erreurs, version plus facile ou plus dure. Repères généraux de préparation physique,
// aucune donnée de l'athlète n'est supposée. Le plan garde ses textes (« Squat bulgare : 3 x 8 par jambe ») : la fiche est retrouvée par
// le nom. Testé par src/tests/exercises.test.tsx (chaque exercice du catalogue et du générateur a sa fiche).

/**
 * Pose de profil, tournée vers la droite, en angles (0 = droite, 90 = haut) : buste, bras, avant-bras, cuisse 1, jambe 1, cuisse 2, jambe 2.
 * `x` : pied 1. Le point le plus bas touche le sol, `up` le relève (sur un banc, en saut).
 */
export interface Pose { a: [number, number, number, number, number, number, number]; x?: number; up?: number; arm2?: [number, number]; bow?: number; toes?: number }
export interface Props { box?: [number, number, number]; band?: [number, number]; weight?: boolean; ball?: [number, number, number] }
export interface Exercise {
  id: string; name: string; match: RegExp;
  zone: 'Jambes' | 'Gainage et équilibre' | 'Haut du corps' | 'Cardio' | 'Mobilité';
  muscles: string; why: string; steps: string[]; avoid: string; easier: string; harder: string; rest: string;
  poses: [Pose, Pose?]; props?: Props;
}

const UP = -90, STAND: Pose['a'] = [90, UP, UP, UP, UP, UP, UP];
const LUNGE: Pose['a'] = [88, UP, UP, -5, -95, -110, -172];

export const EXERCISES: Exercise[] = [
  {
    id: 'squat-bulgare', name: 'Squat bulgare', match: /squat bulgare/, zone: 'Jambes', muscles: 'Cuisses, fessiers, stabilité du bassin',
    why: 'Une jambe à la fois, comme en montée : corrige un côté plus faible.',
    steps: ['Pied arrière posé sur un banc, pied avant un grand pas devant.', 'Descends droit vers le bas en 3 s, genou avant au-dessus du pied.', 'Remonte en poussant dans tout le pied avant.'],
    avoid: 'Le genou avant qui rentre vers l’intérieur, ou pousser avec la jambe arrière.', easier: 'Fente sur place, une main au mur.', harder: 'Un haltère dans chaque main.', rest: '1 min 30 entre les séries',
    poses: [{ a: [86, UP, UP, UP, UP, -110, 170] }, { a: [78, UP, UP, -15, -100, -120, 120] }], props: { box: [15, 17, 17] }
  },
  {
    id: 'montee-banc', name: 'Montée sur banc', match: /montees? sur banc/, zone: 'Jambes', muscles: 'Cuisses, fessiers',
    why: 'Le geste exact d’une marche haute ou d’un sentier raide.',
    steps: ['Un pied entier posé sur le banc, buste légèrement penché.', 'Monte en poussant seulement avec la jambe du haut.', 'Redescends lentement, sans te laisser tomber.'],
    avoid: 'Prendre de l’élan avec le pied resté au sol.', easier: 'Une marche plus basse.', harder: 'Sac à dos chargé, comme en sortie.', rest: '1 min 30 entre les séries',
    poses: [{ a: [80, -80, -60, -5, -100, UP, UP], x: 58 }, { a: [90, UP, UP, UP, UP, -60, -120], x: 58, up: 14 }], props: { box: [50, 20, 14] }
  },
  {
    id: 'deadlift-roumain', name: 'Soulevé de terre roumain', match: /souleve de terre/, zone: 'Jambes', muscles: 'Arrière des cuisses, fessiers, bas du dos',
    why: 'Protège l’arrière de la cuisse et tient le buste en montée raide.',
    steps: ['Debout, charge devant les cuisses, genoux à peine pliés.', 'Recule les fesses, dos plat, la charge glisse le long des jambes.', 'Arrête quand l’arrière des cuisses tire, puis remonte en serrant les fessiers.'],
    avoid: 'Arrondir le dos pour descendre plus bas.', easier: 'Sans charge, un bâton le long du dos pour le garder droit.', harder: 'Sur une jambe.', rest: '1 min 30 entre les séries',
    poses: [{ a: [90, -84, -84, UP, UP, UP, UP] }, { a: [14, UP, UP, -72, -104, -72, -104] }], props: { weight: true }
  },
  {
    id: 'mollets', name: 'Mollets sur marche', match: /mollets? (sur|debout)/, zone: 'Jambes', muscles: 'Mollets, tendon d’Achille',
    why: 'Le mollet encaisse chaque foulée : la descente lente renforce le tendon.',
    steps: ['Avant du pied sur une marche, une main au mur.', 'Monte sur la pointe en 1 s.', 'Descends le talon sous la marche en 3 s.'],
    avoid: 'Rebondir en bas du mouvement.', easier: 'Au sol, sur les deux pieds.', harder: 'Sur un seul pied, puis avec un sac à dos.', rest: '1 min entre les séries',
    poses: [{ a: STAND, x: 50, up: 5, toes: 25 }, { a: STAND, x: 50, up: 13, toes: -45 }], props: { box: [52, 20, 8] }
  },
  {
    id: 'descente-marche', name: 'Descente de marche lente', match: /descentes? (de marche|d.escalier)/, zone: 'Jambes', muscles: 'Cuisses, en freinage',
    why: 'Prépare les cuisses à freiner : c’est ce qui brûle dans les longues descentes.',
    steps: ['Debout sur une marche, un pied dans le vide.', 'Plie la jambe d’appui et descends en 4 s.', 'Effleure le sol du talon, puis change de jambe ou remonte.'],
    avoid: 'Laisser tomber le bassin du côté libre.', easier: 'Marche basse, main sur la rampe.', harder: 'Marche plus haute ou sac chargé.', rest: '1 min 30 ; courbatures normales pendant 2 à 3 jours la première fois',
    poses: [{ a: [90, UP, UP, UP, UP, -70, -90], x: 46, up: 14 }, { a: [80, -60, -40, -38, -118, -62, -82], x: 46 }], props: { box: [36, 18, 14] }
  },
  {
    id: 'fente', name: 'Fente', match: /fentes?/, zone: 'Jambes', muscles: 'Cuisses, fessiers, équilibre',
    why: 'Force et stabilité sur une jambe, comme à chaque appui en course.',
    steps: ['Debout, fais un grand pas en arrière (ou en avant si tu marches).', 'Descends jusqu’à ce que le genou arrière frôle le sol.', 'Pousse dans le talon avant pour revenir.'],
    avoid: 'Un pas trop court : le genou avant part loin devant le pied.', easier: 'Descends à mi-hauteur, une main au mur.', harder: 'Haltères dans les mains.', rest: '1 min entre les séries',
    poses: [{ a: STAND }, { a: LUNGE }]
  },
  {
    id: 'squat-saute', name: 'Squat sauté', match: /squats? sautes?/, zone: 'Cardio', muscles: 'Cuisses, mollets, explosivité',
    why: 'Apprend à pousser vite et à se réceptionner souplement.',
    steps: ['Descends en squat, dos plat.', 'Saute sans chercher la hauteur maximale.', 'Atterris en douceur, genoux pliés, et enchaîne.'],
    avoid: 'Atterrir jambes tendues ou talons d’abord.', easier: 'Monte seulement sur la pointe des pieds.', harder: 'Petit temps d’arrêt en bas avant de sauter.', rest: '1 min ; à éviter si un genou ou un tendon est douloureux',
    poses: [{ a: [55, -120, -100, -8, -112, -8, -112] }, { a: [90, 75, 80, UP, UP, UP, UP], up: 9, toes: -50 }]
  },
  {
    id: 'squat', name: 'Squat', match: /squats?/, zone: 'Jambes', muscles: 'Cuisses, fessiers',
    why: 'La base de la force des jambes, en montée comme sur le vélo.',
    steps: ['Pieds largeur d’épaules, charge tenue contre la poitrine si tu en as une.', 'Assieds-toi en arrière, dos plat, jusqu’à ce que les cuisses soient presque à l’horizontale.', 'Remonte en poussant dans tout le pied.'],
    avoid: 'Les talons qui décollent ou les genoux qui rentrent.', easier: 'Assieds-toi sur une chaise et relève-toi.', harder: 'Descente en 4 s, ou plus de charge.', rest: '1 min 30 entre les séries',
    poses: [{ a: [90, -40, 30, UP, UP, UP, UP] }, { a: [58, -40, 40, -8, -112, -8, -112] }]
  },
  {
    id: 'pont-fessier', name: 'Pont fessier', match: /pont fessier/, zone: 'Jambes', muscles: 'Fessiers, arrière des cuisses',
    why: 'Des fessiers actifs stabilisent le bassin et soulagent les genoux.',
    steps: ['Sur le dos, talons près des fesses.', 'Monte le bassin en serrant les fessiers, 2 s en haut.', 'Redescends lentement. Sur une jambe : garde l’autre tendue.'],
    avoid: 'Cambrer le bas du dos en haut.', easier: 'Les deux pieds au sol.', harder: 'Une jambe, pied posé sur une marche.', rest: '45 s entre les séries',
    poses: [{ a: [180, 0, 0, 50, -130, 50, -130], x: 62 }, { a: [199, 14, 0, 28, -98, 28, -98], x: 62 }]
  },
  {
    id: 'planche-laterale', name: 'Planche latérale', match: /(planche laterale|gainage lateral)/, zone: 'Gainage et équilibre', muscles: 'Côtés du tronc, moyen fessier',
    why: 'Empêche le bassin de tomber à chaque appui sur une jambe.',
    steps: ['Sur le côté, coude sous l’épaule.', 'Décolle le bassin : tête, bassin et pieds alignés.', 'Respire normalement, puis change de côté.'],
    avoid: 'Le bassin qui descend ou qui part en arrière.', easier: 'Genoux au sol.', harder: 'Lève la jambe du dessus.', rest: '30 s entre les côtés',
    poses: [{ a: [11.3, UP, 0, 191.3, 191.3, 191.3, 191.3], x: 22, arm2: [80, 90] }]
  },
  {
    id: 'planche', name: 'Planche', match: /(planche|gainage)/, zone: 'Gainage et équilibre', muscles: 'Abdominaux profonds, épaules',
    why: 'Un tronc solide transmet la poussée des jambes et des bâtons.',
    steps: ['Avant-bras au sol, coudes sous les épaules.', 'Serre fessiers et abdominaux : corps droit de la tête aux talons.', 'Respire. Arrête dès que le dos se creuse.'],
    avoid: 'Creuser le bas du dos ou monter les fesses.', easier: 'Genoux au sol, ou mains sur un banc.', harder: 'Lève un pied de quelques centimètres, en alternant.', rest: '45 s entre les séries',
    poses: [{ a: [11.3, UP, 0, 191.3, 191.3, 191.3, 191.3], x: 22, toes: -80 }]
  },
  {
    id: 'dead-bug', name: 'Dead bug', match: /dead bug/, zone: 'Gainage et équilibre', muscles: 'Abdominaux profonds',
    why: 'Garde le bassin fixe pendant que bras et jambes bougent, comme en nageant ou en courant.',
    steps: ['Sur le dos, bras tendus vers le plafond, genoux au-dessus des hanches.', 'Descends un bras derrière la tête et la jambe opposée vers le sol.', 'Reviens, puis change de côté, bas du dos collé au sol.'],
    avoid: 'Le bas du dos qui décolle : réduis l’amplitude.', easier: 'Seulement les jambes, talon jusqu’au sol.', harder: 'Plus lentement, 3 s à la descente.', rest: '45 s entre les séries',
    poses: [{ a: [180, 90, 90, 90, 0, 90, 0], x: 74, toes: 90 }, { a: [180, 168, 172, 90, 0, 14, 8], x: 74, arm2: [90, 90], toes: 60 }]
  },
  {
    id: 'equilibre', name: 'Équilibre sur une jambe', match: /equilibre/, zone: 'Gainage et équilibre', muscles: 'Chevilles, pieds, moyen fessier',
    why: 'Des chevilles réactives, donc moins d’entorses sur un sol irrégulier.',
    steps: ['Debout pieds nus sur une jambe, genou souple.', 'Regarde un point fixe, puis ferme les yeux.', 'Laisse la cheville corriger, sans te crisper.'],
    avoid: 'Verrouiller le genou.', easier: 'Yeux ouverts, un doigt au mur.', harder: 'Sur un coussin, en tournant la tête.', rest: '30 s, en changeant de jambe',
    poses: [{ a: [90, 8, 8, UP, UP, -15, -100], arm2: [172, 172] }]
  },
  {
    id: 'superman', name: 'Superman', match: /superman/, zone: 'Gainage et équilibre', muscles: 'Dos, fessiers',
    why: 'Tient la position penchée du vélo et des longues montées.',
    steps: ['Sur le ventre, bras tendus devant.', 'Décolle doucement bras et jambes, regard vers le sol.', 'Tiens 2 s, redescends sans relâcher.'],
    avoid: 'Lever la tête et casser la nuque.', easier: 'Un bras et la jambe opposée.', harder: 'Tiens 5 s en haut.', rest: '45 s entre les séries',
    poses: [{ a: [0, 0, 0, 180, 180, 180, 180], x: 20 }, { a: [18, 22, 22, 166, 166, 166, 166], x: 20 }]
  },
  {
    id: 'mountain-climbers', name: 'Mountain climbers', match: /mountain climbers?/, zone: 'Cardio', muscles: 'Abdominaux, épaules, cœur',
    why: 'Du cardio sans matériel, avec le tronc gainé.',
    steps: ['En appui sur les mains, bras tendus, corps droit.', 'Amène un genou vers la poitrine.', 'Alterne vite, sans faire rebondir le bassin.'],
    avoid: 'Monter les fesses pour se reposer.', easier: 'Mains sur un banc, rythme lent.', harder: 'Genou vers le coude opposé.', rest: 'Selon le circuit',
    poses: [{ a: [23, UP, UP, 203, 203, 203, 203], x: 20, toes: -70 }, { a: [23, UP, UP, 203, 203, -12, -160], x: 20, toes: -70 }]
  },
  {
    id: 'pompes', name: 'Pompes', match: /pompes?/, zone: 'Haut du corps', muscles: 'Pectoraux, épaules, triceps, gainage',
    why: 'Force de poussée utile avec les bâtons, et tronc solide.',
    steps: ['Mains un peu plus larges que les épaules, corps droit.', 'Descends la poitrine près du sol, coudes à 45° du corps.', 'Pousse sans creuser le dos.'],
    avoid: 'Les coudes écartés à l’horizontale.', easier: 'Mains sur un banc ou genoux au sol.', harder: 'Pieds sur un banc.', rest: '1 min entre les séries',
    poses: [{ a: [23, UP, UP, 203, 203, 203, 203], x: 20, toes: -70 }, { a: [6, 155, -78, 186, 186, 186, 186], x: 20, toes: -80 }]
  },
  {
    id: 'dips', name: 'Dips sur banc', match: /dips/, zone: 'Haut du corps', muscles: 'Triceps, épaules',
    why: 'La poussée finale sur les bâtons.',
    steps: ['Mains sur le bord d’un banc, fesses devant.', 'Plie les coudes vers l’arrière, descends doucement.', 'Remonte en poussant dans les paumes.'],
    avoid: 'Descendre trop bas : l’épaule ne doit pas faire mal.', easier: 'Pieds proches du banc.', harder: 'Jambes tendues.', rest: '1 min entre les séries',
    poses: [{ a: [90, -97, -97, -10, -60, -10, -60], x: 66 }, { a: [88, -170, -100, 14, -46, 14, -46], x: 66 }], props: { box: [28, 14, 17] }
  },
  {
    id: 'rotation-externe', name: 'Rotation externe d’épaule', match: /rotation externe/, zone: 'Haut du corps', muscles: 'Coiffe des rotateurs',
    why: 'Protège l’épaule du nageur et de celui qui pousse sur des bâtons.',
    steps: ['Coude collé au corps, plié à 90°, élastique en main.', 'Ouvre l’avant-bras vers l’extérieur.', 'Reviens lentement, coude toujours collé.'],
    avoid: 'Décoller le coude ou hausser l’épaule.', easier: 'Élastique plus souple.', harder: 'Tiens 2 s en fin de mouvement.', rest: '45 s entre les séries',
    poses: [{ a: [90, UP, 172, UP, UP, UP, UP], x: 54 }, { a: [90, UP, 8, UP, UP, UP, UP], x: 54 }], props: { band: [10, 32] }
  },
  {
    id: 'rotation-tronc', name: 'Rotation du tronc', match: /rotation du tronc/, zone: 'Gainage et équilibre', muscles: 'Obliques, tronc profond',
    why: 'Contrôle la rotation du buste en skating et en course.',
    steps: ['Debout de côté par rapport à l’élastique, bras tendus devant toi.', 'Tourne le buste à l’opposé, bassin fixe.', 'Freine le retour.'],
    avoid: 'Tourner avec les bras seulement.', easier: 'Élastique plus souple.', harder: 'Un genou au sol.', rest: '45 s entre les côtés',
    poses: [{ a: [90, 172, 172, -80, -86, -100, -94], x: 58 }, { a: [90, 8, 8, -80, -86, -100, -94], x: 58 }], props: { band: [8, 48] }
  },
  {
    id: 'tirage-vertical', name: 'Tirage à l’élastique', match: /tirage/, zone: 'Haut du corps', muscles: 'Dos, biceps',
    why: 'La traction des bras en natation et sur les bâtons.',
    steps: ['Élastique accroché en hauteur, bras tendus.', 'Tire les coudes vers les côtes, omoplates basses.', 'Reviens en 2 s.'],
    avoid: 'Se pencher en arrière pour s’aider.', easier: 'Élastique plus souple.', harder: 'Tractions, avec aide si besoin.', rest: '1 min entre les séries',
    poses: [{ a: [90, 62, 62, UP, UP, UP, UP], x: 40 }, { a: [90, -110, 68, UP, UP, UP, UP], x: 40 }], props: { band: [66, 76] }
  },
  {
    id: 'rowing', name: 'Rowing à l’élastique', match: /rowing/, zone: 'Haut du corps', muscles: 'Dos, arrière des épaules',
    why: 'Ouvre la cage et évite le dos rond en fin de longue sortie.',
    steps: ['Élastique accroché devant toi, bras tendus.', 'Tire les coudes en arrière en serrant les omoplates.', 'Reviens lentement.'],
    avoid: 'Hausser les épaules.', easier: 'Élastique plus souple.', harder: 'Un bras à la fois.', rest: '1 min entre les séries',
    poses: [{ a: [88, -8, -4, -80, -96, -100, -92], x: 36 }, { a: [90, -135, 4, -80, -96, -100, -92], x: 36 }], props: { band: [92, 52] }
  },
  {
    id: 'pull-over', name: 'Pull-over', match: /pull-over/, zone: 'Haut du corps', muscles: 'Grand dorsal, pectoraux',
    why: 'Le début du mouvement de bras en crawl.',
    steps: ['Sur le dos, haltère tenu au-dessus de la poitrine.', 'Descends les bras derrière la tête, côtes basses.', 'Ramène l’haltère au-dessus de toi.'],
    avoid: 'Creuser le dos quand les bras partent en arrière.', easier: 'Haltère léger, amplitude réduite.', harder: 'Épaules sur un banc.', rest: '1 min entre les séries',
    poses: [{ a: [180, 90, 90, 50, -130, 50, -130], x: 70 }, { a: [180, 165, 172, 50, -130, 50, -130], x: 70 }], props: { weight: true }
  },
  {
    id: 'ytw', name: 'Élévations Y, T, W', match: /y, t, w/, zone: 'Haut du corps', muscles: 'Entre les omoplates, arrière des épaules',
    why: 'Des épaules stables pour nager longtemps.',
    steps: ['Sur le ventre, front au sol.', 'Lève les bras en forme de Y, puis de T, puis de W.', 'Tiens 1 s à chaque position, omoplates serrées.'],
    avoid: 'Lever la tête ou utiliser l’élan.', easier: 'Debout, penché en avant.', harder: 'Une petite bouteille d’eau dans chaque main.', rest: '45 s entre les séries',
    poses: [{ a: [4, -6, -2, 180, 180, 180, 180], x: 20 }, { a: [8, 34, 34, 180, 180, 180, 180], x: 20 }]
  },
  {
    id: 'sauts-lateraux', name: 'Sauts latéraux', match: /sauts? lateraux/, zone: 'Gainage et équilibre', muscles: 'Chevilles, moyen fessier',
    why: 'Se rattraper vite quand le pied tourne sur un caillou.',
    steps: ['Sur une jambe, genou souple.', 'Saute d’un pas sur le côté, sur l’autre jambe.', 'Stabilise 2 s avant de repartir.'],
    avoid: 'Enchaîner sans se stabiliser.', easier: 'Un pas de côté, sans sauter.', harder: 'Plus loin, ou sur herbe irrégulière.', rest: '1 min ; à éviter après une entorse récente',
    poses: [{ a: [74, -30, -10, -58, -110, -120, -150], x: 34, arm2: [200, 180] }, { a: [106, 210, 190, -122, -70, -60, -30], x: 66, arm2: [-20, 0], toes: 180 }]
  },
  {
    id: 'jumping-jacks', name: 'Jumping jacks', match: /jumping jacks?/, zone: 'Cardio', muscles: 'Tout le corps, cœur',
    why: 'Fait monter le cœur sans matériel.',
    steps: ['Debout, bras le long du corps.', 'Saute en écartant pieds et bras.', 'Reviens en sautant, appuis légers.'],
    avoid: 'Atterrir lourdement sur les talons.', easier: 'Un pied à la fois, sans sauter.', harder: 'Ajoute un petit squat à chaque écart.', rest: 'Selon le circuit',
    poses: [{ a: [90, -82, -86, UP, UP, UP, UP] }, { a: [90, 58, 66, -68, -72, -112, -108], arm2: [122, 114] }]
  },
  {
    id: 'hanches-90', name: 'Mobilité des hanches', match: /(mobilite hanches|mobilite des hanches)/, zone: 'Mobilité', muscles: 'Hanches',
    why: 'Des hanches libres allongent la foulée sans tirer sur le dos.',
    steps: ['Assis, une jambe pliée devant toi, l’autre pliée sur le côté.', 'Penche le buste vers la jambe avant, dos long.', 'Passe d’un côté à l’autre, lentement.'],
    avoid: 'Forcer si le genou tire.', easier: 'Assis sur un coussin.', harder: 'Sans poser les mains.', rest: 'Sans pause, en respirant',
    poses: [{ a: [84, -60, -40, 8, -172, 176, -8], x: 56 }, { a: [44, -50, -30, 8, -172, 176, -8], x: 56 }]
  },
  {
    id: 'chat-vache', name: 'Chat-vache', match: /chat-vache/, zone: 'Mobilité', muscles: 'Colonne vertébrale',
    why: 'Détend le dos après le vélo ou un sac lourd.',
    steps: ['À quatre pattes, mains sous les épaules.', 'Inspire en creusant doucement le dos.', 'Expire en l’arrondissant vers le plafond.'],
    avoid: 'Aller jusqu’à la douleur.', easier: 'Petite amplitude.', harder: 'Une vertèbre à la fois, très lentement.', rest: 'Sans pause, 8 à 10 respirations',
    poses: [{ a: [14, UP, UP, UP, 180, UP, 180], x: 24, bow: -6 }, { a: [14, UP, UP, UP, 180, UP, 180], x: 24, bow: 8 }]
  },
  {
    id: 'psoas', name: 'Étirement du psoas', match: /psoas/, zone: 'Mobilité', muscles: 'Avant de la hanche',
    why: 'Raccourci par la position assise et le vélo, il bride la foulée.',
    steps: ['Un genou au sol, l’autre pied devant.', 'Serre la fesse arrière et avance le bassin.', 'Tiens, puis relâche et recommence.'],
    avoid: 'Cambrer le bas du dos.', easier: 'Coussin sous le genou, main sur une chaise.', harder: 'Lève le bras du côté du genou au sol.', rest: '30 à 40 s par côté',
    poses: [{ a: [90, -60, -30, -5, -95, -100, 180], x: 62 }, { a: [96, 80, 88, -2, -112, -118, 176], x: 62 }]
  },
  {
    id: 'auto-massage', name: 'Auto-massage', match: /auto-massage/, zone: 'Mobilité', muscles: 'Mollets, voûte plantaire',
    why: 'Détend les zones qui prennent le plus de chocs.',
    steps: ['Assis, mollet posé sur une balle ou un rouleau.', 'Roule lentement de la cheville au genou.', 'Pour la voûte : debout, balle sous le pied.'],
    avoid: 'Appuyer sur l’os ou sur une zone très douloureuse.', easier: 'Moins de poids sur la balle.', harder: 'Croise l’autre jambe par-dessus.', rest: '1 à 2 min par zone',
    poses: [{ a: [104, -128, -112, 8, 2, 8, 2], x: 82 }], props: { ball: [70, 4, 4] }
  }
];

export const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '’');
/** Fiche d'une ligne du plan. L'échauffement et la course en font partie sans fiche. */
export const exerciseOf = (line: string): Exercise | undefined => { const t = plain(line); return /^(echauffement|course)/.test(t) ? undefined : EXERCISES.find((e) => e.match.test(t)); };

/** « Squat bulgare : 3 x 8 par jambe » → nom et dose. */
export function splitDose(line: string): { name: string; dose: string } {
  const m = line.match(/^(.*?)\s*(?::\s*)?(\d+\s?x\s?.*)$/i);
  return m ? { name: m[1].replace(/\s*:$/, ''), dose: m[2].replace(/(\d)\s?x\s?(?=\d)/i, '$1 × ').replace(/(\d)s\b/, '$1 s').replace(/\/(jambe|cote|côté)/, ' par $1') } : { name: line, dose: '' };
}
