# ALTYO — État du projet

Référence de non-régression : V4.6. Version courante : voir `package.json` (jusqu'à V4.42.0 : versionCode 442) (la section V4.30–V4.38 n'est pas documentée ici ; V4.30.0 était la dernière tenue à jour) (versionCode 431 ; V4.11.0 = prérequis RGPD (consentement, suppression de compte, politique publique, PIN chiffré)). V4.10.0 : import de l'historique complet Garmin.
Sauvegarde avant étape 1 : `ALTYO-v4.7-avant-etape1-20261214-0123.zip` + commit git 7800dc1.

## v6.3.0 — cartes hors ligne complètes, inverser un parcours, revenir au départ (27 décembre 2026)

- Une zone hors ligne garde aussi le relief ; Replay 3D et Mes traces lisent les cartes enregistrées.
- Fiche d'un parcours : « Inverser le sens du parcours ». Guidage et enregistrement : « Revenir au départ » par le chemin déjà fait.
- À valider sur le téléphone : taille du relief, fluidité du Replay, retour au départ avec un vrai GPS.

## v6.2.0 — pente à venir et carte du temps (27 décembre 2026)
Guidage : pente moyenne des 3 prochains kilomètres par 500 m. Carte › Mes traces › Temps : temps par altitude ou cercles par lieu. L'affichage « Classique » reste proposé. Aucune donnée ni clé de stockage nouvelle.
Correction : au départ d'un parcours, le guidage montrait le profil entier au lieu des 5 prochains kilomètres tant qu'on n'avait pas fait 50 m.

## v6.1.0 — carte de chaleur (27 décembre 2026)
Carte › Mes traces › Chaleur : présentations « Hexagones » et « Lueur », et parcours préférés. L'affichage « Classique » ne change pas. Aucune donnée ni clé de stockage nouvelle.

## v6.0.0 — templates (27 décembre 2026)
Branche `v6`, partie de `fondations` (4.43.0). Aucun changement de schéma, de clé de stockage existante ni d'identifiant Android (`com.altyo.outdoor`) : la mise à jour se fait par-dessus.
Détail : `docs/STATE.md`, `docs/ARCHITECTURE.md` (« Templates v6 »), `docs/DECISIONS.md`. Contrôle : `tests-e2e/templates-v6.cjs`.

## V4.42.0 — forme (FC de repos, HRV), coach Gemini, connexion

- **État de forme** : FC de repos (+5 / +10 bpm) et HRV (−12 % / −25 %) comparées à la médiane personnelle J-31 à J-4 (7 mesures minimum) ; une seule mesure basse ne dépasse jamais « prudence ». Saisie facultative dans le journal du jour ; lecture Health Connect (RestingHeartRate, HRV RMSSD) avec autorisations facultatives (un refus n'empêche plus l'import des séances).
- **Adaptation du plan** : `analyzeCompletedActivity` reçoit l'état de forme ; récupération → séance suivante en Z1 ; prudence → séance intense proche allégée de 20 % ; jamais de rattrapage de volume en état de fatigue.
- **Gemini** : module serveur commun `_shared/gemini.ts` (modèles, appel, erreurs en français) pour gemini-chat, gemini-analyze et gemini-coach ; mode `ping` pour « Tester le coach IA » ; explication d'une proposition à la demande ; analyse automatique désactivée par défaut (politique de confidentialité).
- **Connexion** : message explicite quand l'APK est compilé sans serveur ; écran Paramètres › Diagnostic ; reprise des données d'un compte local dans le compte en ligne (fusion sans doublon).
- **Compilation** : échec explicite si `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` manquent ; workflow `deploy-functions.yml` (secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`).
- **Tests** : 538 tests unitaires + module Gemini ; tests de bout en bout recalés sur la navigation actuelle (non-régression 30/30, stockage 5/5, GPS 9/9).
- **Reste à faire** : accueil « coach du jour », fiche activité détaillée, coach qui propose des ajustements, plan adaptatif sur 7 jours, hiver (feuille de route du 20/12/2026).

## V4.41.0 — ergonomie de la carte, vague 3

- **Naviguer + enregistrer** : case « Enregistrer ma sortie pendant la navigation » (cochée par défaut) dans la fiche du parcours. Un SEUL suivi GPS : celui du guidage alimente l'enregistreur par `lib/recordingBridge.ts` (commandes start / fix / pause / resume / finish / nav-ended, état publié chaque seconde). Pendant la marche : ligne « Enregistrement · durée · km » avec Pause/Reprendre. « Arrêter la navigation » propose : Terminer et enregistrer la sortie · Garder l'enregistrement (l'enregistreur reprend alors son propre GPS) · Continuer à naviguer. Si un enregistrement est déjà en cours, la navigation n'en démarre pas un second.
- **Marquer ici** : bouton en navigation, 7 types (danger, eau, refuge, col, sommet, ravitaillement, autre), point ajouté à `workspace.pois` à la position courante avec la mention « Saisie ALTYO (en marche) ».
- **Mode économe et dégradation 3D** (`lib/ecoMode.ts`, CDC M6-11 et M7-06) : le relief 3D passe à plat, avec un message, si batterie ≤ 20 % hors charge, mémoire appareil ≤ 2 Go, ou images/seconde < 15 mesurées pendant les mouvements. Réglage dans « Couches » : Auto · Économe · Toujours 3D (`altyo.eco.v1`). Rétablir le 3D à la main donne 2 minutes de répit à l'automatique. Appliqué à la carte 2D/3D et à la Maquette 3D.
- **Zone libre hors ligne** (`planRect`) : « Enregistrer la zone visible » : l'écran du zoom 11 au zoom 16 (3 000 tuiles au plus, zoom maximal réduit pour tenir), refusée si le zoom utile (≥ 14) n'est pas atteignable. Fonds IGN seulement.
- **Fonds monde hors ligne : non fait.** Le plan monde est un style vectoriel (tuiles + polices + sprites) et la photo monde vient d'un tiers dont les conditions n'ont pas été vérifiées : à traiter avec un fournisseur dont la licence autorise le stockage local.
- Docs : section « Architecture de la carte » ci-dessous et Annexe J du CDC (écarts CDC / application réelle).
- Tests : +9 (recordingBridge, navRecord, ecoMode, planRect). `tsc`, tests, `vite build` OK ; vérifié dans le navigateur (390 px, démo, GPS simulé) : un seul `watchPosition`, enregistrement, marquage, arrêt avec choix, mode économe.
- **Non vérifié** : téléphone réel (GPS d'arrière-plan avec les deux flux, batterie, `navigator.getBattery` absent sur iOS/Firefox), téléchargement réel de tuiles, mesure d'images/seconde sur appareil modeste, e2e Playwright. « Prêt à partir ? » (contrôle avant départ) et la couverture en contour sur la carte restent à faire.

## Architecture de la carte (V4.41)

- **Onglet Carte** (`App.tsx`) : une barre de trois groupes. **Parcours** = Guider (`NavigationView`) · Maquette 3D (`ClayExploreView`). **Sortie** = Bilan (`AnalysisCockpit`) · Replay 3D (`Map2D3DView`, `activeTab="replay"`). **Historique** = Chaleur · Temps (`HistoryMapView`). L'enregistrement est dans « Enregistrer » (`GpsRecorderPanel` + `LiveSplitHud`).
- **Moteur** : MapLibre GL JS (WebView Capacitor), pas MapLibre Native. Raster IGN Géoplateforme (Plan, Photo, État-major, Photos 1950-65) en France ; plan et photo monde ailleurs (`lib/basemaps.ts`). Relief : tuiles Terrarium ; couches : pentes, courbes, ombrage (`lib/mapOverlays.ts`).
- **État partagé et mémorisé** : fond `altyo.map.base.v1`, couches `altyo.map.overlays.v1`, mesures du bandeau `altyo.nav.slots`, enregistrement avec la navigation `altyo.nav.record`, économe `altyo.eco.v1`, dernière position `altyo.lastPosition`, thème (dont « soleil ») `altyo.theme*`.
- **Hors ligne** (`lib/offlineTiles.ts`) : Cache API, un cache par zone, registre dans `altyo.offline.v1` avec emprise, relu au montage (`reconcileZones`). Protocole `altyo-tile://` : cache d'abord, réseau sinon.
- **Guidage** : `useGuideNavigation` (position sur le tracé, écart, cap), `guideNav` (reste, D+, ETA, POI), `nextClimb` (prochaine côte, profil fenêtré), `navSlots`, `mapStatus` (barre d'état), `recordingBridge` (un seul GPS).

## V4.40.0 — ergonomie de la carte, vague 2

- **Une seule barre de carte** : groupes Parcours (Guider, Maquette 3D) · Sortie (Bilan, Replay 3D) · Historique (Chaleur, Temps). L'étage `MapHub` est supprimé ; le Replay 3D affiche `Map2D3DView` directement.
- **Fond de carte unique et mémorisé** (`altyo.map.base.v1`) pour la carte 2D/3D, le guidage et l'historique ; la feuille `MapLayersSheet` remplace le panneau de couches en double de la navigation.
- **Cartes hors ligne vérifiées** : chaque zone garde son emprise ; au montage `reconcileZones` relit le cache (nombre de tuiles + échantillon de 20) — une zone vidée par le système passe en « Partielle » ou « Cache vidé » au lieu de mentir. Écran « Cartes hors ligne » (liste, taille, suppression par zone, « Tout supprimer » à deux touchers, espace libre) et refus du téléchargement si l'espace estimé manque.
- **Barre d'état** `MapStatusBar` (GPS ±m · Hors ligne · carte enregistrée ici ou non) sur le guidage et la carte 2D/3D ; la bannière « Fond indisponible » reste séparée car elle dit quoi faire.
- **Guidage** : bandeau à 3 cases configurables (Reste, D+ restant, Arrivée, Vitesse, Altitude, Pente, Parcouru, Heure ; réglage `altyo.nav.slots`), profil des 5 prochains km coloré par pente, ligne « Côte dans X km · +N m · P % » (`lib/nextClimb.ts`), pile du haut (données, alertes, boutons) sans positions codées à la main.
- **Verrouillage tactile** en navigation (cadenas, appui long 1,2 s) ; composant `TouchLockOverlay` partagé avec le HUD d'enregistrement.
- Tests : 512 (+17 : nextClimb, navSlots, mapStatus, bbox/vérification du cache). `tsc`, tests, `vite build` OK ; vérifié dans le navigateur (390 px, démo, GPS simulé).
- **Non vérifié** : téléphone réel, vrai GPS, téléchargement réel de tuiles IGN, retour réseau coupé sur appareil, e2e Playwright. Les zones enregistrées avant la v4.40 n'ont pas d'emprise : elles ne comptent pas comme « carte enregistrée ici » tant qu'elles ne sont pas retéléchargées.

## V4.39.0 — ergonomie de la carte, vague 1 (audit UX du 17/12/2026)

- **Lisibilité** : les textes de 11 px des écrans carte, navigation, enregistrement et barre du bas passent à `text-xs` (13 px au toucher) ; textes secondaires de la carte un cran plus contrastés (`slate-400` → `slate-300`). Les pastilles D / A des marqueurs restent à 10 px. Nouveau thème **« Plein soleil »** (blanc pur, texte quasi noir, bordures franches ; choisissable dans Profil › Apparence) et bouton ☀ sur la carte, le guidage et le HUD d'enregistrement : il bascule vers ce thème et se souvient du précédent (`toggleSunMode`, `SunModeButton`).
- **Commandes de la carte** : boutons de `MapControlsOverlay` à 48 px (ils faisaient ~34 px, contre 48 px dans la navigation) ; bascule **2D | 3D** segmentée (l'ancien bouton affichait l'état, pas l'action) ; le bouton « Couches » dit le fond actif et le nombre de couches (« Couches · Plan IGN + 1 ») ; la feuille des couches **reste ouverte** après le choix d'un fond (elle se fermait et obligeait à la rouvrir pour cocher « Pentes »).
- **Centre de la carte** (`lib/lastPosition.ts`) : fin du centre codé en dur dans les Alpes (Navigation : 45 ; 6,5 ; Replay : 44,565 ; 6,495). Ordre : parcours → dernière position connue (mémorisée par le suivi GPS, au plus toutes les 10 s, sur l'appareil seulement) → départ de la dernière sortie → France entière (zoom 5). Bouton **« Moi »** (Navigation et Replay) : position ponctuelle, la permission n'est demandée qu'au toucher.
- **Bouton d'enregistrement** : rouge, avec le libellé « Enregistrer » (c'était un ▶ sans texte).
- **Fiche de parcours** : le bouton « Démarrer la navigation » est collant au-dessus de la barre du bas (il était tout en bas, après le partage et le hors-ligne).
- **Hors ligne** : l'annulation ne supprime plus ce qui est reçu → « Mettre en pause » ; la zone devient **Partielle N %** et le bouton « **Compléter** » ne télécharge que les tuiles manquantes (`downloadTiles` relit le cache avant de requêter ; `Zone.planned`, `zoneCoverage`). Les zones d'avant la v4.39 (sans `planned`) sont réputées complètes.
- Tests : +5 (`lastPosition`, reprise de téléchargement, couverture, thème soleil). Vérifié dans le navigateur (démo, 390 px) : libellés, bouton Moi, plein soleil, bouton collant. **Non vérifié** : téléphone réel (permission de localisation dans la WebView, rendu au soleil), téléchargement réel de tuiles IGN (réseau bloqué ici), HUD d'enregistrement avec le bouton ☀.
- Non fait (vagues 2 et 3 de l'audit) : barre de navigation carte unique (suppression de l'étage `MapHub`), composant « Couches » unique (la carte Historique garde son propre sélecteur de fond), vérification des zones hors ligne, barre d'état unifiée, bandeau de navigation configurable.

## V4.28.0 — charte graphique ALTYO

- **Palette** : `tailwind.config.js` — les noms `slate` et `emerald` sont conservés (aucun composant touché) mais prennent les couleurs de la charte : fond marine #0B1120, cartes #111A2E, bordures #1F2D4A, accent cyan #00D2FF (emerald-500), bleu électrique #0072FF (emerald-700). Nouveau jeu `altyo` (cyan, blue, deep, orange, gold, navy). Cette charte remplace le thème « Ardoise ».
- **A, bandeau et accueil** : pictogramme et mot ALTYO de la charte dans l'en-tête (`src/assets/brand/`), navigation basse en marine, bouton « Lancer le Replay 3D » en orange #FF6B00.
- **B, bilan 9:16** : fond #0B1120, pictogramme, D+ en or, signature « GO BEYOND YOURSELF. » (`drawWeekly`, logo facultatif : sans lui le bilan se dessine comme avant). L'accent cyan #00D2FF est aussi celui de l'export de parcours.
- **C, connexion** : lockup vertical de la charte à la place de l'icône montagne.
- **Couleurs alignées sur la charte partout** : les palettes Tailwind `sky` (cyan/bleu) et `amber` (or #FF9500) suivent aussi la charte ; les couleurs codées en dur sont remplacées (tracés et légendes des cartes : cyan #00D2FF pour plat/facile/trace, or #FF9500 pour la montée, orange #FF6B00 pour l'effort élevé, bleu #0072FF pour descente et vitesse élevée ; zones de FC Z1 gris, Z2 cyan, Z3 bleu, Z4 or, Z5 orange). Le rouge #ef4444 reste pour les alertes et les efforts maximaux. Les échelles gardent des teintes bien distinctes.
- **Carte et navigation (V4.29.0)** : onglet Carte → Navigation (2e position), fonds de carte au choix (Plan, Photo, Plan clair, Plan classique, état-major 1820-66, photos 1950-65), couches IGN (pentes de montagne, courbes de niveau), import GPX/KML/TCX/GeoJSON, planificateur (distance, D+/D−, durée estimée, export GPX), navigation plein écran (reste, D+ restant, arrivée estimée, profil, alerte hors tracé avec flèche et vibration répétée, points d’intérêt à l’approche, cap en haut, recentrage, partage de position par SMS/partage système, écran allumé), cartes IGN hors ligne pour un parcours (couloir d’environ 1 km, 3 000 tuiles au plus). Non vérifié sur téléphone : écran allumé natif (nouveau plugin ScreenAwake), guidage écran verrouillé, cap en haut. Licence : les CGU de la Géoplateforme ne limitent pas le WMTS et ne mentionnent pas le stockage local ; téléchargement lancé par l’utilisateur seulement, 4 requêtes en parallèle.
- **Carte et navigation (V4.29.0)** : onglet Carte → Navigation (2e position), fonds de carte au choix (Plan, Photo, Plan clair, Plan classique, état-major 1820-66, photos 1950-65), couches IGN (pentes de montagne, courbes de niveau), import GPX/KML/TCX/GeoJSON, planificateur (distance, D+/D−, durée estimée, export GPX), navigation plein écran (reste, D+ restant, arrivée estimée, profil, alerte hors tracé avec flèche et vibration répétée, points d’intérêt à l’approche, cap en haut, recentrage, partage de position par SMS/partage système, écran allumé), cartes IGN hors ligne pour un parcours (couloir d’environ 1 km, 3 000 tuiles au plus). Non vérifié sur téléphone : écran allumé natif (nouveau plugin ScreenAwake), guidage écran verrouillé, cap en haut. Licence : les CGU de la Géoplateforme ne limitent pas le WMTS et ne mentionnent pas le stockage local ; téléchargement lancé par l’utilisateur seulement, 4 requêtes en parallèle.
- **Icône et écran de démarrage (V4.28.1)** : icône du lanceur Android (adaptative : fond #0B1120 + pictogramme ; anciennes icônes carrée et ronde), écran de démarrage (lockup centré sur fond marine, 11 tailles), favicon et couleur de thème, fond Capacitor #0B1120. Générés à partir du recadrage de la fiche de charte (420 × 335 px) : le pictogramme est un peu mou sur les plus grands écrans ; un SVG ou un PNG haute résolution donnerait un meilleur résultat.
- **Boutons de connexion** (Forme › Montres & Apps) : la ligne de boutons passe à la ligne dans la carte au lieu de déborder (Connecter, Déconnecter, Synchroniser, Importer).
- Les logos sont des **recadrages PNG** de la fiche de charte (détourés, 175 à 525 px) : nets en petit, flous en grand. Un SVG ou un PNG haute résolution reste à fournir.
- **Non fait** : icône du lanceur Android et écran de démarrage (ressources `mipmap` à remplacer par l'icône de la charte), favicon. Non vérifié : rendu sur téléphone, contraste de tous les écrans après changement de palette (vérifiés : accueil, connexion, Forme, bilan).

## V4.28.0 — forme, prévision, alertes, aides « ? »

- **Courbe de forme (Forme › Charge & Stats)** : forme de fond et fatigue récente jour par jour sur 8 semaines (`formHistory` dans `loadEngine.ts`, mêmes moyennes que le résumé : le dernier point égale CTL/ATL/TSB affichés). Tendance en mots sur 4 semaines seulement avec 56 jours d'historique ; sinon mise en garde, aucune tendance inventée. Indisponible sans charge calculable.
- **« Serai-je frais le jour J ? » (Plan › Agenda)** : prolonge les courbes jusqu'à la date de l'objectif en supposant toutes les séances « prévues » faites (charge = minutes × poids de zone avec FC, charge du plan sinon). Pointillés et libellé « estimation ». Moins de 28 jours d'historique : « Trop tôt pour estimer », pas de verdict. Masqué sans objectif futur.
- **Alertes dans l'aperçu du plan** (`planAlerts`) : semaine en hausse de plus de 15 % sur la plus chargée des 3 précédentes ; deux séances Z4/Z5 à moins de 2 jours (renforcement exclu). Recalculées à chaque décalage. Elles n'empêchent pas de valider.
- **Aides « ? »** (`HelpTip`, zone de toucher 44 px) : zones de FC, charge d'entraînement (TRIMP, monotonie, tension), état de forme et de récupération, courbe, prévision, et les quatre tuiles CTL/ATL/TSB/ACWR.
- Tests : 395. Vérifié dans le navigateur (démo : 5 jours d'historique, donc courbe sans tendance et prévision « trop tôt »). **Non vérifié** : prévision avec un vrai historique de 28 jours ou plus (couvert par tests seulement), rendu sur téléphone.

## V4.28.0 — ski de fond, sortie longue en ski de rando

- **Ski de fond** (`ski_nordic`, 14e sport) : catalogue (endurance, intervalles au seuil, technique, sortie longue, poussée de bâtons et haut du corps avec exercices), disponible partout où le sport se choisit (plan, saisie manuelle, import, enregistrement GPS, filtres). Import FIT : `cross_country_skiing` (classique, skating) donne maintenant `ski_nordic` ; avant, il prenait le sport du profil par erreur. Le renforcement hebdomadaire du plan utilise le jeu « terrain » (jambes, gainage). **Pas d'allure de référence** : le plan se règle en heures, aucune vitesse n'est inventée.
- **Ski de rando** : ajout d'une « Sortie longue en montagne » (4 h, Z2) au catalogue ; le moteur de plan la place sur le créneau le plus long, chaque semaine de développement (il n'y en avait pas).
- Non fait : conversion Health Connect (le type « ski » ne distingue pas fond et alpin, non mappé) ; correspondances Garmin/Strava côté serveur laissées telles quelles (autorisation requise) ; sans créneaux choisis, la « sortie longue » dure autant que les autres (comportement existant du générateur).
- Tests : 377 (skiNordic.test.ts ajouté, compte de disciplines passé à 14). Vérifié dans le navigateur : sport proposé, plan et aperçu générés. Non vérifié : import d'un vrai fichier de ski de fond.

## V4.27.0 — replay 3D amélioré, bouton plus accessible, forme en clair

- **Replay 3D** (`Map2D3DView.tsx`) : `maxPitch: 75` (le défaut de MapLibre 4, 60, ramenait l'inclinaison de 62 à 60) ; ombrage du relief (couche `hillshade` sur la source d'altitude) pour les fonds Plan IGN et Plan monde, pas sur photo ; partie à parcourir atténuée et partie déjà parcourue en pleine couleur (redessinée au plus toutes les 150 ms) ; marqueur de position plus gros avec halo animé (désactivé si « réduire les animations ») ; repères D (départ) et A (arrivée) ; cap de la caméra lissé en mode suivi.
- **Boutons** : grand bouton rond « Rejouer la sortie » / pause en haut à gauche de la carte (visible sans défiler ; en bas il passait sous la barre de navigation) ; bouton « Lancer le Replay 3D » de l'accueil en pleine largeur, 52 px. Boutons existants conservés.
- Vérifié dans le navigateur (démo, plan IGN, 390 px de large) ; non vérifié : photo, fond monde, vrai téléphone, fluidité sur un appareil modeste.
- **Accueil : « Ma forme du moment »** (`FormeEnClair.tsx`, `lib/formeVerdict.ts`) remplace les cases CTL / ATL / TSB et la case ACWR : verdict en mots (très frais / équilibré / fatigué / très fatigué sur le TSB, seuils +10, −10, −30) avec conseil, quatre chiffres nommés en français (forme de fond, fatigue récente, fraîcheur, montée de charge) et un « ? » qui explique chacun. Corrige deux défauts : TSB toujours vert, et ACWR jugé à 0,8 / 1,35 à l'accueil contre 1,3 / 1,5 dans l'état de forme (maintenant 1,3 / 1,5 partout). Moins de 28 jours d'historique : « Trop tôt pour juger » à la place du verdict (la forme part de zéro, le TSB paraît très négatif à tort). Onglet Forme › Charge : libellés renommés. e2e `non-regression.cjs` mis à jour (« Montée de charge »). Vérifié dans le navigateur (démo : 5 jours d'historique).

## V4.27.0 — aperçu du plan, recalage, exports

- **Aperçu avant enregistrement** (`PlanPreview.tsx`, `lib/planPreview.ts`) : le générateur n'enregistre plus directement ; il affiche le plan par semaine, avec −1 j / +1 j / Retirer par séance, puis « Valider le plan » (seul moment où programme et séances sont enregistrés et poussés au cloud) ou « Modifier les réglages ».
- **Recaler mon plan** (`PlanRecalibrate.tsx`, `lib/planRecalibrate.ts`) : règles fixes, sans IA, validées par l'utilisateur. Séances « prévues » des 7 derniers jours non faites : 2 ou plus et au moins autant que de faites → elles passent « non faites » et les 7 prochains jours sont allégés de 20 % (min 25 min) ; sinon chaque séance manquée glisse sur le premier jour libre des 7 prochains jours (sinon abandonnée). Carte visible seulement s'il y a des séances manquées ; Appliquer / Refuser / Plus tard.
- **Exports** (`lib/exportFiles.ts`) : agenda .ics des séances prévues à venir (heure locale flottante, journée entière sans heure de début) depuis Plan › Agenda ; CSV des sorties (« ; », BOM UTF-8, virgule décimale, protection contre l'injection de formule) depuis Activités › Journal. Téléchargement par le même mécanisme que la sauvegarde JSON (`downloadBlob`).
- Limites : le recalage ne tient pas compte de la dureté des séances replacées ; l'export .ics n'est pas un abonnement (à refaire après un changement du plan) ; téléchargement des fichiers non essayé sur téléphone. Tests : 362 + 3 (écran). Navigateur (démo) : aperçu, décalage, retrait et validation vérifiés ; carte de recalage vérifiée par tests seulement (la démo n'a pas de séance manquée).

## V4.26.0 — historique Garmin par clé API personnelle (4.25.0 : import simple ; 4.26.0 : assistant)

- **Assistant intégré (livré en 4.26.0)** : le bloc devient une carte « Récupérer mon historique Garmin » dans Profil › Montres & Apps › Garmin, qui ouvre un assistant en 5 étapes (comprendre ; créer la clé avec lien Garmin, cases à cocher et durée choisie ; coller et **tester la clé** sans rien importer ; importer **tout / 12 mois / depuis une date** avec bouton **Arrêter** ; résumé, synchro, oublier). Aide « Si ça ne marche pas » dépliable. La date d'expiration est **déclarée par l'utilisateur** (Garmin ne la communique pas), stockée dans `altyo_garmin_personal_exp_<id>` (effacée avec le compte) ; rappel à l'ouverture de l'appli à 7 jours de l'échéance ou après. Code : `GarminPersonalPanel.tsx` (réécrit), `garminPersonal.ts` (`testGarminKey`, `expiryWarning`, `signal` d'arrêt), `App.tsx`. Tests : 8 + 4. **Non vérifié dans le navigateur** (panneau masqué en mode démo) ni avec une vraie clé.
- **Fonction** (Profil › Montres & Apps › Garmin › « Historique complet par clé personnelle ») : l'utilisateur crée sa clé sur Garmin Connect web, la colle dans l'appli ; l'appli échange la clé contre un jeton (24 h), liste ses séances (50 par page, récentes d'abord), télécharge le fichier d'origine de chacune (.zip contenant le .fit), le convertit avec l'importeur existant, ignore les séances déjà présentes (départ ±2 min) et garde le nom de la séance. Ensuite, à chaque ouverture de l'appli (toutes les 5 min au plus), seules les nouvelles séances sont lues. Code : `garminPersonal.ts`, `GarminPersonalPanel.tsx`.
- **Sources** : doc officielle Garmin lue le 15/12/2026 (page Personal API, FAQ, Swagger OAS3 1.0.0 : routes `/activitylist-service/activities/search/activities`, `/download-service/files/activity/{id}`, jeton par `POST …/personalapitoken-service/personal-api/personal-api-key/token` avec `Authorization: ApiKey …`).
- **Conditions Garmin** : « available for personal use… not intended for commercial applications serving multiple end users » ; clé valable 30 j / 90 j / 180 j / 1 an, renouvellement par l'utilisateur ; pas de jeton de rafraîchissement. La clé est stockée localement (`altyo_garmin_personal_key_<id>`), jamais dans l'espace de travail, la sauvegarde JSON ni le cloud ; effacée avec le compte.
- **Non vérifié** : aucun appel réel à Garmin (pas de clé) ; format exact de la réponse du jeton (texte brut ou JSON gérés), profondeur d'historique et limites de débit non documentées, appel natif via CapacitorHttp non essayé sur téléphone. Tests : réponses Garmin simulées (jeton, pages, 429, doublons), panneau. Aucune fonction `garmin-*`, aucun jeton ni callback touchés ; aucun déploiement nécessaire.

## V4.24.0 — générateur de plan, Activités, Records & Bilan, sauvegarde discrète

- **Générateur de plan** : « Objectif précis » et « Limitations » retirés ; objectif en distance + D+ (saisis ou lus dans un GPX) ; niveau réel des 4 dernières semaines + garde-fou +10 % (`planLevel.ts`) ; progression prudente/standard/ambitieuse ; séances de renforcement hebdomadaires avec exercices par sport (`strengthSessions.ts`), exercices visibles dans le calendrier. Non fait : assistant en 3 étapes, gabarits, D+ par séance.
- **Activités** : onglets Journal / Cartes / Records & Bilan ; Cartes regroupe Replay 3D, Chaleur, Temps (aucune fonction carto retirée) ; journal compact (recherche, filtre de sport, mois avec totaux, mini-tracé tiré de la trace GPS, 50 lignes puis « Afficher plus ») ; fiche de sortie en écran dédié (3 chiffres, carte, sections repliables, actions) ; menu « Ajouter » (importer, saisie manuelle, enregistrer) — le bouton Importer du bandeau n'est plus affiché dans Activités. Fichiers : `journal.ts`, `ActivityJournal.tsx`.
- **Records & Bilan** : période 4/8/12 semaines, 4 chiffres clés, barres prévu/réalisé cliquables (vert 80–120 %, ambre sinon), anneau de régularité (séances validées / prévues sur les semaines terminées) + série dans la cible, courbe et tendance du D+, records en cartes par sport avec badge « Nouveau » (< 30 jours). Calculs dans `stats.ts` (`bilanStats`, `weekPct`, `isRecentRecord`) ; la semaine en cours est exclue des taux et de la tendance. Ordre de l'écran : carte « Cette semaine » (séances validées, temps sur prévu, km, D+, jours L–D avec prévu en pointillé, répartition par sport, forme, partage en image 9:16 — le panneau a quitté l'onglet Forme), 3 records récents, puis période/bilan, puis « Records de tous les temps » (visible, puces de sport, ancienneté de chaque record) avant le bilan période. Non fait : courbe d'évolution d'un record dans le temps.
- Le bandeau de sauvegarde de l'Accueil est retiré (composant `BackupReminder` conservé, non affiché). Une pastille ambre apparaît sur le bouton Profil quand une sauvegarde est due (jamais faite ou > 30 jours) ; le nom accessible devient « Profil, une sauvegarde est à faire ». La ligne d'état et le bouton d'export restent dans Profil. Le report « Plus tard » n'a plus d'usage visible.
- Tests : 51 fichiers, 338 tests. Vérifié dans le navigateur (démo, mobile 375 px), pas sur téléphone.

## V4.23.0 — calendrier du Plan : prochaine séance, à venir, semaine / mois / année

- **Plan › Agenda** devient un écran en trois blocs (`src/components/PlanCalendar.tsx`, logique pure dans `src/lib/planCalendar.ts`) : « Ma prochaine séance » (descriptif, allure ou puissance cible, durée, charge, bouton Valider), « À venir » (les 3 séances suivantes) et « Calendrier » avec le sélecteur Semaine / Mois / Année.
- **Semaine** : 7 jours avec la zone de chaque séance (✓ si validée), numéro de semaine ISO, séances et heures prévues / validées. **Mois** : grille du lundi au dimanche, pastilles de zone. **Année** : 12 mois à partir du mois affiché, barre de volume (heures prévues), « — » si rien n'est planifié, objectif daté si le programme en a un ; toucher un mois ouvre sa grille. Flèches ‹ › pour changer de période.
- Toucher un jour (semaine, mois) ou une ligne « À venir » affiche son détail en haut ; un jour sans séance le dit (« Aucune séance prévue ce jour. ») avec un bouton pour revenir à la prochaine séance. La vue choisie est mémorisée (`localStorage`, clé `altyo.planCalView`, défaut Mois).
- Les journées de repos (`status: 'rest'`) ne comptent pas comme séances. Les séances passées restent dans « Séances passées » sous le calendrier. Aucune séance n'est modifiée, aucune donnée inventée : les totaux viennent des durées planifiées.
- Tests : `planCalendar.test.ts` (grille, semaine ISO, mois, totaux, année) et `planCalendar.test.tsx` (affichage, validation, vues, jour vide, année).
- Non fait : pas de test sur téléphone réel ; pas de glisser-déposer des séances d'un jour à l'autre ; pas de vue Semaine détaillée heure par heure.

## V4.22.0 — générateur de plan : distance, créneaux exacts, VMA et seuil

- **Distance** : curseur « Distance par semaine » pour la course, le trail, le vélo de route et le gravel (le volume en heures reste pour les autres sports). La distance pilote les durées à l'allure de référence du sport (6,2 min/km en course et trail, 2,4 min/km à vélo : constantes de `performance.ts`, déjà utilisées avant), avec l'équivalent en heures affiché.
- **Retirés** : « Niveau actuel » et « Équipement disponible » (champs devenus facultatifs dans `TrainingProgram`).
- **Créneaux exacts** (`src/lib/planSlots.ts`) : pour chaque jour, case à cocher + début + fin. Les séances tombent sur ces jours et à l'heure du début (`startTime`, affichée « à 18:00 » dans l'agenda), sans dépasser la durée du créneau ; les durées sont réparties au prorata des créneaux et la sortie longue du catalogue va sur le créneau le plus long. Moins de créneaux que de séances voulues : le plan en a autant que de créneaux, et l'écran le dit. Contrôles : fin après début, 25 min minimum, un seul créneau par jour. Sans créneau, comportement précédent.
- **Calculer ma VMA, mon seuil, ma FTP** (Plan › Séances types, `ThresholdCalculators`) : test de 6 min (VMA = distance en m / 100), test de 30 min (allure de seuil et FC de seuil, protocole Friel), test de 20 min (FTP = 95 % de la puissance moyenne). Valeurs enregistrées dans le profil (`vmaKmh`, `ftpWatts`, `thresholdPaceSecKm`, `thresholdHr`) ; valeurs absurdes refusées.
- **Séances types et plan** : chaque séance affiche l'allure cible (course, trail : pourcentages de VMA par zone, autour du seuil mesuré pour la zone 4) ou la puissance cible (vélo : pourcentages de FTP, Coggan), repères indicatifs. Sans référence : « Calculez votre VMA/FTP », jamais de valeur inventée.
- Non fait : pas de test sur téléphone réel ; les pourcentages par zone sont des conventions courantes, à ajuster avec de vraies séances ; plusieurs créneaux le même jour non gérés.

## V4.21.0 — accueil en deux versions, questions de profil, replay ×200

- **Accueil** : carte « Votre semaine » (phrase selon la charge, barre heures faites / objectif, séances, distance, dénivelé positif sur 7 jours). Deux versions à comparer, au choix dans Profil › Mon Profil › « Accueil : phrase du jour » : **B** sobre (2 variantes par situation, tournées selon le jour) et **C** ton du coach (suit le style de coaching du profil). Logique dans `src/lib/homeSummary.ts` : 7 situations (peu d'historique, surcharge, objectif atteint, prudence, frais, charge basse, régulier) tirées des seuils du moteur de charge (ACWR 1,3 / 1,5), aucun chiffre inventé. Choix conservé dans l'espace de travail (`homeVersion`) et la sauvegarde JSON.
- **Première connexion** : écran de 4 questions facultatives (année de naissance, poids, taille, genre), une seule fois, jamais en démo, avec « Passer ». Champs ajoutés à `AthleteProfile` (locaux : `syncProfileToCloud` n'envoie que ses colonnes explicites, rien ne part au serveur ni à Gemini). Éditables dans Mon Profil. FC max indicative 220 − âge affichée sous l'année de naissance, sans changer les calculs. Les comptes existants verront l'écran une fois.
- **Replay** : vitesses ×10, ×50, ×200 (×1 retiré).
- Non fait : choix définitif entre B et C (à trancher après test), pas de test sur téléphone réel.

## V4.20.0 — carte simplifiée, thème Ardoise (lot 1 du chantier cartographie)

- **Carte & Replay 3D** : carte plein écran avec boutons flottants (3D/2D, Fond, Guidage), choix de la sortie en haut, fiche en dessous (altitude, pente, distance, vitesse, fréquence cardiaque) et replay ×1 / ×10 / ×50 avec profil cliquable. Options rangées dans un bloc replié (couleur de la trace avec légende, parcours de guidage, fantôme, points d'intérêt).
- **Retirés** : recherche de tronçon (dont Overpass/OpenStreetMap), seuils de tranches de pente, ombrage du soleil, panneau caméra, réglages relief/inclinaison/orientation (valeurs fixes 1,35 / 62° / 20°).
- **Fonds automatiques** (`src/lib/basemaps.ts`) : « Plan » ou « Photo » au choix, fournisseur selon le lieu de la sortie. France (contour simplifié + Corse et outre-mer) : Plan IGN / Photo IGN. Ailleurs : plan OpenStreetMap via OpenFreeMap (style vectoriel, sans clé) / satellite Esri. Le serveur public tile.openstreetmap.org et OpenTopoMap ne sont plus utilisés. La carte de l'historique suit la même règle.
- **Parcours de guidage** (`src/lib/guide.ts`) : import d'un GPX, tracé rose en pointillés, 10 parcours max, stockés dans l'espace de travail (`guides`) et inclus dans la sauvegarde JSON. Pas de suivi en direct ni d'alerte de sortie de parcours (lot 3).
- **Thème Ardoise** remplace Sommet : palettes `slate` et `emerald` de `tailwind.config.js` (neutres ardoise, accent cyan), fond CSS, exports image. Les couleurs de données (pente, cardio) restent inchangées.
- À valider hors de ce poste : licence Esri sans clé (à l'étranger), disponibilité d'OpenFreeMap, rendu sur téléphone réel. Aucun fichier Garmin ni SQL touché.

## V4.19.0 — ergonomie (lots 1 et 2 de l'audit du 15/12/2026)

- **Agenda** : trié par date (la liste source ne l'était pas), « à venir » d'abord, passé replié avec le nombre de séances non validées ; dates en français (« mer. 16 déc. »), phases lisibles (« Développement »). L'accueil montre désormais la séance planifiée la plus proche (avant : la première de la liste, parfois la 2e en date). Code : `lib/agenda.ts`.
- **Tactile** (`index.css`, seulement si `pointer: coarse`) : boutons, listes et résumés d'au moins 44 px, texte « text-xs » à 13 px au lieu de 12 ; les commandes MapLibre sont exclues. Les 31 textes en 10–11 px n'ont pas été agrandis.
- **Navigation** : onglet « Forme & Coach » → « Forme » (le libellé était coupé) ; changer d'onglet remonte en haut de page ; titre de la page sans « V4.6 » ; bouton d'import du bandeau → « Importer » (nom accessible complet conservé).
- **Panneaux repliés par défaut** : Partager en 9:16, Mémoire du coach, Matériel et usure (résumé = compteur). « Données de la montre » reste ouvert.
- **Profil** : ligne d'état de la sauvegarde (jamais / il y a N jours) avec bouton « Exporter une sauvegarde » sur les trois sous-vues, pastille ambre sur « Objectifs & Backup » quand elle est due. Sous-vues inchangées (non-régression e2e).
- Non fait : détail de séance en écran dédié, premier lancement guidé, annulation des actions destructives (lot 3) ; regroupement des actions en haut d'Activités (le bouton d'import est déjà compact et partout visible).
- Tests : agenda(4) ; suite : 37 fichiers, 225 tests. e2e Playwright adapté (« Forme ») mais non exécuté (Playwright absent). Aucun fichier Garmin, aucune migration.

## V4.18.0 — carte de l’historique et replay fantôme

- **Carte de l’historique** (Activités › « Carte de l’historique » ; `historyMap.ts`, `HistoryMapView.tsx`) : carte MapLibre 2D avec choix du fond (réutilise les fonds existants, Topo par défaut), filtres Sport et Année.
  - **Carte de chaleur** : un tracé par sortie rééchantillonné tous les ~25 m, la couleur dépend du nombre de sorties distinctes passées au même endroit (1 / 2 / 3–5 / 6+, cellules ~30 m avec tolérance de bruit GPS). Limité aux 800 sorties les plus récentes avec GPS (avertissement affiché).
  - **Carte du temps** : curseur de date + Lecture/Pause (12 s pour tout l’historique) ; cumul affiché (sorties, km, D+) ; rouge = 30 derniers jours, bleu = plus anciennes ; liseré blanc sous les traces pour la lisibilité sur tous les fonds.
- **Replay fantôme** (Carte & Replay 3D, « Comparer avec une 2e trace » ; `ghost.ts`) : point bleu qui rejoue l’autre sortie avec ses vraies heures GPS, et écart affiché (avance / retard) à distance parcourue égale. Refusé avec la raison écrite si les deux sorties ne sont pas le même parcours (départs/arrivées > 300 m, longueur ±15 %, écart > 120 m sur plus de 10 % du tracé) ou si l’une n’a pas d’heures GPS sur chaque point. Aucune donnée inventée.
- Correctif : l’image du bilan hebdomadaire affichait la clé technique de l’état de récupération (« recuperation ») ; elle affiche maintenant un libellé lisible.
- Aucune migration SQL, aucune fonction serveur modifiée, aucun fichier Garmin touché.
- Tests ajoutés : ghost(8), historyMap(14), historyMapView(7), ghostUi(4), historyPerf(1). Suite : 36 fichiers, 221 tests (3 passages consécutifs identiques) + tests serveur node ; tsc propre.
- Vérifié dans un vrai navigateur (Vite + MapLibre/WebGL + tuiles IGN réelles, bureau et mobile 375 px) avec 15 sorties de test : chaleur, temps (curseur, Lecture/Pause), filtres, changement de fond, fantôme (point bleu, signe de l’écart, refus), export PNG/vidéo 9:16 (mp4 lisible, 720×1280).
- **Non vérifié** : sur un vrai téléphone (WebGL, enregistrement vidéo, performances) ; la carte de chaleur sur 800 grosses sorties prend ~3 s sur PC (plus sur téléphone) ; conditions d’usage des fournisseurs de tuiles non relues.

## V4.17.0 — rappel de sauvegarde, séance du jour, bilan hebdomadaire

- **Rappel de sauvegarde** (`backupReminder.ts`, `BackupReminder.tsx`, Accueil) : bandeau si des séances existent et qu'aucune sauvegarde JSON n'a été exportée depuis 7 jours (ou jamais) ; « Plus tard » reporte de 3 jours. La date est celle du dernier export lancé (le téléchargement ne confirme pas que le fichier est rangé). Stockage local de l'appareil, hors de la sauvegarde.
- **Notification « séance du jour »** (`dailyReminder.ts`, `ReminderPanel.tsx`, Profil › Objectifs & Backup) : plugin `@capacitor/local-notifications` 6.x (nouvelle dépendance, permission POST_NOTIFICATIONS fournie par son manifeste). Une notification par jour planifié sur 14 jours, à l'heure choisie (7 h 30 par défaut), reprogrammée à chaque ouverture ou changement du plan ; désactivée par défaut, autorisation demandée à l'activation. Passé 14 jours sans ouvrir l'appli, les rappels s'arrêtent. Aucun serveur.
- **Bilan hebdomadaire 9:16** (`weeklySummary.ts`, `WeeklySharePanel.tsx`, Accueil) : image PNG, semaine du lundi au dimanche (cette semaine ou la précédente), km, durée, D+, séances, durée par jour, trois sports principaux, état de récupération (« indisponible » si non calculable). Aucune position GPS. Rien sans séance.
- Aucune migration SQL, aucune fonction serveur modifiée, aucun fichier Garmin touché.
- Tests ajoutés : backupReminder(6), dailyReminder(10), weeklySummary(5). Suite : 31 fichiers, 186 tests ; tsc propre.
- Non vérifié : affichage réel d'une notification sur téléphone (icône par défaut du plugin, comportement selon les économies de batterie du constructeur), enregistrement du PNG dans le WebView.

## V4.16.0 — lot C du cahier des charges V2.3 (mémoire du coach, matériel, export 9:16, propositions)

- **Propositions du coach en quatre blocs** : situation initiale, modification proposée, justification, conséquences (`coachingEngine.ts`: `applyProposalToSession`, `describeConsequences`). L'application d'une proposition passe par la même fonction que l'aperçu des conséquences. Le libellé « -20 % de durée (passage en Z2) » est devenu « -20 % de durée » : le code n'a jamais changé la zone (écart libellé/comportement antérieur).
- **Mémoire du coach** (`coachMemory.ts`, `CoachMemoryPanel.tsx`, onglet Forme › coach) : préférences, contraintes, blessures, consignes ; locale, dans la sauvegarde JSON, jamais synchronisée. Seuls les éléments actifs partent vers Gemini (type + texte, 20 × 200 caractères au plus), avec compteur visible. Elle ne modifie jamais un plan. **`supabase/functions/gemini-coach/index.ts` modifiée : à redéployer par l'utilisateur** (`supabase functions deploy gemini-coach`) ; avec l'ancienne version l'appli fonctionne, la mémoire est simplement ignorée.
- **Suivi du matériel** (`gear.ts`, `GearPanel.tsx`, Profil › Mon Profil ; sélecteur dans le détail d'une séance) : cumul calculé à l'affichage, rattachement explicite (`gearId`, synchronisé via la colonne `extra` existante) sinon matériel par défaut du sport à la date ; alertes à 80 % et 100 % d'un seuil fixé par l'utilisateur, aucune sans seuil. Liste locale + sauvegarde JSON.
- **Export 9:16** (`exportMedia.ts`, `MediaExportPanel.tsx`, détail d'une séance) : image PNG et vidéo ≈ 13 s de la trace seule sur fond sombre (pas de fond de carte). Masquage du départ et de l'arrivée coché par défaut (100 à 1000 m, 300 m par défaut) : les points sont retirés avant le dessin et le cadrage. MediaRecorder : mp4 si l'appareil le permet, sinon webm. Fichier créé sur l'appareil, rien n'est envoyé.
- Aucune migration SQL. Aucun fichier Garmin touché (fonctions `garmin-*`, jetons, flux de retour). Seule fonction serveur modifiée : `gemini-coach`.
- Tests ajoutés : proposals(4), coachMemory(5), geminiMemory(2), gear(8), gearUi(3), exportMedia(10). Suite : 28 fichiers, 165 tests ; tsc propre ; tests Node strava/garmin/garminPush OK.
- Non vérifié : rendu et enregistrement vidéo sur téléphone (WebView), codec réellement disponible, appel réel à Gemini avec la mémoire, interface sur petit écran.

## V4.15.0 — lot B du cahier des charges V2.3 (course cible, calques, segments)

| # | Changement | État | Preuve |
|---|---|---|---|
| B1 | Course cible : import d'un GPX (Objectifs › « Course cible »), distance, D+/D- (altitude lissée), altitudes min/max/moyenne, répartition des pentes, découpage plat/montée/descente, points clés du GPX, besoins d'entraînement par règles citant leur chiffre (côte, excentrique ; proprioception seulement si vous cochez « terrain technique »), boutons Accepter (crée une séance planifiée à la date choisie) / Refuser. GPX sans altitudes : « indisponible », aucun besoin déduit. **La course reste sur l'appareil** (+ sauvegarde JSON) : les objectifs ne sont pas synchronisés au cloud dans ALTYO (constaté : seule la lecture existe) | ✅ synthétique / ⬜ aucun vrai GPX de course | `targetRace.test.ts` (10), `raceUi.test.tsx` (4) |
| B2 | Calques de carte : tranches de pente configurables (10/20/30 % par défaut, sur la trace), points d'intérêt saisis au marqueur (source + date) et points clés des GPX de courses, ombrage du relief selon la direction du soleil à la date/heure choisies (hauteur du soleil non modélisée ; orientation des versants colorée non faite) | ✅ calculs / ⬜ rendu carte jamais vu sur téléphone | `mapLayers.test.ts` (soleil, seuils, types) |
| B3 | Carte → profil : toucher la trace place le curseur du profil (le sens profil → carte existait) ; le clic sur le profil utilise maintenant le même axe que le dessin ; profil coloré avec la même métrique que la trace ; nouvelle métrique vitesse ascensionnelle (m/h, seulement avec de vraies heures) ; donnée absente = gris, au lieu de la couleur de pente | ✅ calculs / ⬜ interaction carte non essayée | `replaySync.test.ts` (6) |
| B5 | Recherche de tronçons (ex. côte à 15 % sur 400 m) : dans vos traces (pente mesurée, durée à votre allure d'alors si chronométrée) et sur les sentiers OpenStreetMap proches via Overpass (clic explicite, centre de la carte envoyé à overpass-api.de, pente ESTIMÉE avec le relief affiché, seulement les sentiers entièrement visibles à l'écran, vue 3D requise) | ✅ avec faux serveur / ⬜ jamais appelé en vrai, relief MapLibre non vérifié | `segmentSearch.test.ts` (9) |

Reporté : B4 hors-ligne (licences des fonds de carte à vérifier). Non touché : fonctions `garmin-*`, jetons, `oauth-callback`, `.env`. Aucune migration SQL dans ce lot.

## V4.14.0 — lot A du cahier des charges V2.3 (charge, ski de randonnée, triathlon)

| # | Changement | État | Preuve |
|---|---|---|---|
| A1 | Moteur de charge déterministe `src/lib/loadEngine.ts` : TRIMP d'Edwards (zones de FC), CTL/ATL en vraies moyennes mobiles exponentielles (42 j / 7 j), TSB, ACWR (28 j d'historique requis), monotonie et tension de Foster. Plus aucune valeur par défaut (`|| 40`, planchers à 10 supprimés) : donnée absente = « — » / « Indisponible ». Les chiffres CTL/ATL affichés changent donc par rapport à la V4.13 | ✅ code et tests / ⬜ non essayé sur téléphone | `loadEngine.test.ts` (14), `watchCoach.test.ts` |
| A2 | Carte « État de forme et de récupération » à 3 états (Normal / Prudence / Récupération recommandée) avec signaux utilisés et données manquantes ; « Indisponible » sous 2 signaux. Remplace l'anneau chiffré (base 82/80 inventée) | ✅ / ⬜ téléphone | `loadEngine.test.ts`, `panels.test.tsx` |
| A3 | Ski de randonnée : sport `ski_touring` (FIT alpine/cross-country + sous-sport backcountry), phases montée/transition/descente/pause détectées depuis la trace, durée, distance, D+/D-, VAM m/h, pente moyenne et maximale, correction manuelle (type, fusion). **Seuils initiaux jamais calibrés sur une vraie sortie** (constantes `SKI` de `skiTouring.ts`). Les sorties de ski reçues de Garmin/Strava arrivent en « autre endurance » : choisir « Ski de randonnée » dans le détail de la séance | ✅ synthétique / ⬜ aucun fichier réel | `skiTouring.test.ts` (8) |
| A4 | Triathlon / duathlon / multisport : regroupement à l'affichage (disciplines différentes enchaînées à ≤ 20 min), transitions mesurées sur les vraies heures, TRIMP par discipline ; sans heure connue, rien n'est inventé. Un fichier FIT multisport n'importe toujours que sa première session | ✅ synthétique / ⬜ aucune vraie course | `multisport.test.ts` (7) |
| A5 | Colonne `extra jsonb` sur `altyo_activities` (migration `20261218_altyo_v414_activity_extra.sql`, aussi dans `INSTALL_SQL_EDITOR.sql`) : conserve FC max, calories, effet d'entraînement, cadence, heure de départ, phases de ski corrigées, perdus jusqu'ici au rechargement depuis le cloud. Sans la migration, l'envoi retombe sur l'ancien format (rien n'est perdu) | ✅ / ⬜ migration à exécuter | `cloudExtra.test.ts` |

Non touché : fonctions `garmin-*`, `wearables-oauth`, tables de jetons, flux `com.altyo.outdoor://oauth-callback`, `.env`, mappeurs serveur (`mapGarminSport`, `_shared/strava.ts`).
Limites connues : calories des séances importées de GPX = formule approximative (`distance*62 + D+*0.4`), hors lot A ; lots B (carte, GPX objectif, hors-ligne) et C (mémoire coach, usure matériel, export 9:16) non commencés.

## V4.12.0–V4.13.0 — connexion et réception Garmin

| Lot | Contenu | État | Preuve |
|---|---|---|---|
| G1 | Fonction `wearables-oauth` réécrite pour Garmin seul (spec officielle « OAuth2.0 PKCE Specification ») : démarrage authentifié (état + code_verifier gardés côté serveur, table `oauth_states`, usage unique, 10 min), retour GET sans jeton, échange du code, identifiant Garmin + permissions, jetons dans `wearable_connections`, retour à l'appli par `com.altyo.outdoor://oauth-callback?garmin=…`. Déconnexion et effacement de compte suppriment l'inscription chez Garmin (obligation Garmin) | ✅ code, tests purs / ⬜ non déployé, non essayé avec Garmin | `garmin.test.mjs` (vecteur RFC 7636), `signIn.test.ts`, tsc ; fonction non vérifiée par Deno (absent) |
| G2 | Réception des séances Garmin (V4.13.0) : webhook `garmin-webhook` (PUSH « Activity Details », réponse 200 immédiate, contrôle des adresses IP publiées par Garmin, utilisateur reconnu par son identifiant Garmin), boîte `garmin_inbox`, `garmin-sync` (lots de 10, confirmation au tour suivant : rien de perdu si coupure), conversion en activités comme Strava (anti-doublons, chiffres de la montre). Pas d'historique (niveau Starter) ; fichiers FIT non utilisés (adresse à usage unique) ; séances sans GPS, manuelles ou parentes multisport ignorées | ✅ code et tests / ⬜ non déployé, non essayé avec Garmin | `garminPush.test.mjs` (plages IP, conversion, filtres), `garminSync.test.ts` (25 séances, coupure, doublons), tsc ; fonctions non vérifiées par Deno |

Mise en service (V4.13 en plus) : exécuter aussi `20261217_altyo_v413_garmin_inbox.sql`, déployer `garmin-webhook --no-verify-jwt` et `garmin-sync`, puis déclarer l'adresse `<projet>.supabase.co/functions/v1/garmin-webhook` sur https://apis.garmin.com/tools/endpoints pour « Activity Details » (activée). Avant : `supabase secrets set GARMIN_CLIENT_ID=… GARMIN_CLIENT_SECRET=…`, exécuter la migration `20261216_altyo_v412_garmin_oauth.sql`, `supabase functions deploy wearables-oauth --no-verify-jwt` (et `delete-account`), déclarer chez Garmin l'adresse de redirection `<projet>.supabase.co/functions/v1/wearables-oauth?provider=garmin`, compiler avec `VITE_GARMIN_ENABLED=1`.

## Étape 1 — avancement

| Lot | Contenu | État | Preuve |
|---|---|---|---|
| 1.7 | Test de non-régression navigateur (`npm run test:e2e`) | ✅ terminé | 21/21 réussis |
| 1.1 | Anti-doublons multi-sources (départ ±2 min, distance ±5 %, trace la plus dense gardée) | ✅ terminé | `src/tests/dedup.test.ts` : 50 sorties × 2 sources → 50, 0 doublon ; e2e 21/21 |
| 1.4 | Stockage IndexedDB + migration automatique depuis localStorage | ✅ terminé (navigateur) | `tests-e2e/stockage-500.cjs` : 500 activités × 1000 points conservées ; migration OK. Avant : 0 activité conservée (quota localStorage dépassé). Sur téléphone : non exécuté |
| 1.2 | Import FIT (décodeur `fit-file-parser` 6.2.12, licence MIT, chargé à la demande : 298 Ko hors démarrage ; SDK Garmin retiré sur décision de l'utilisateur) | ✅ terminé | `src/tests/fit.test.ts` (fichier généré par l'encodeur MIT, contrôlé aussi avec le SDK Garmin avant son retrait) + e2e 6c. Vrai fichier de montre : non exécuté |
| 1.6 | Onglet Activités › « Records & Bilan » : prévu vs réalisé sur 8 semaines, records par sport (distance, D+, durée ; meilleurs 1 km / 5 km / 10 km / semi / marathon en course et trail) | ✅ terminé | `src/tests/stats.test.ts` + e2e n°20 ; 500 activités affichées en 0,3 s |
| 1.3 | Import Strava robuste : rien de perdu si arrêt (limite 429, réseau, Strava en panne), reprise au même curseur, activité supprimée/privée passée au lieu de bloquer, bouton « Synchroniser » | ✅ logique testée / ⏸ réel non exécuté | `src/tests/strava-sync.test.ts` (100 activités, Strava simulé avec limite) + `strava.test.mjs`. Protocole réel ci-dessous |
| 1.5 | Enregistrement GPS (Activités › « ● Enregistrer une sortie ») : démarrer / pause / reprise / terminer, brouillon sauvegardé toutes les 30 s et récupéré après fermeture, alerte après 30 s sans position, D+ lissé. Android : plugin `@capacitor-community/background-geolocation` 1.3.2 (MIT), service de premier plan « location » | ✅ navigateur / ⏸ terrain non exécuté | `src/tests/gpsRecorder.test.ts` + `tests-e2e/gps.cjs` (8/8). Manifeste APK vérifié : FOREGROUND_SERVICE_LOCATION, type location, pas d'ACCESS_BACKGROUND_LOCATION. Protocole terrain ci-dessous |
| 1.8 | Version 4.8.0, APK, archive, rapport | ✅ terminé | APK compilé (com.altyo.outdoor 4.8.0) ; aucune clé secrète dans le code embarqué (recherche AIza / service_role / client_secret : 0) |

## Phases A et B — réception automatique des séances (demande « Fait le A et B »)

| Lot | Contenu | État | Preuve |
|---|---|---|---|
| A1 | Synchro automatique à l'ouverture de l'appli et à chaque retour au premier plan (au plus toutes les 5 min) : Strava si connecté, Health Connect si autorisé. Pas en mode Démo | ✅ code / ⏸ réel non exécuté | tsc, e2e 24/24 (0 erreur JS) |
| A2 | Webhook Strava `strava-webhook` : Strava prévient dès qu'une activité est créée ; la trace est récupérée en arrière-plan et rangée dans `strava_inbox`, puis servie à la synchro suivante sans nouvel appel Strava. Révocation de l'accès depuis Strava : jetons supprimés. Chaque événement est vérifié auprès de Strava (les envois de Strava ne sont pas signés) | ✅ logique testée / ⏸ non déployé | `strava.test.mjs` (lecture des événements, boîte de réception utilisée) ; fonctions vérifiées avec `deno check` |
| A3 | Guide « Recevoir automatiquement les séances de votre montre » (Montres & Apps) : montre → Strava → ALTYO | ✅ | e2e 19b |
| B1 | Chaîne Android : AGP 8.9.1, Gradle 8.11.1, compileSdk 36, Kotlin 2.0.21 (exigés par Health Connect 1.1.0). minSdk 22 et targetSdk 34 inchangés | ✅ | APK compilé, badging vérifié |
| B2 | Plugin natif Health Connect (Kotlin) : lecture des séances, distance, FC, trace GPS ; écran d'explication des autorisations | ✅ compilé / ⏸ téléphone non exécuté | APK : 4 autorisations health.READ_* |
| B3 | Carte « Health Connect » › Connecter ; séances importées et fusionnées avec Strava/fichiers par l'anti-doublons ; bouton « Récupérer la trace GPS » sur une séance sans trace | ✅ logique testée / ⏸ téléphone non exécuté | `src/tests/healthConnect.test.ts` (5 tests) |

Toolchain : changement justifié (B1), aucune fonction retirée. Le webhook ne peut pas réveiller le téléphone (pas de notifications push) : les séances apparaissent à l'ouverture d'ALTYO.

## Données de la montre → coach, replay ×50/×100, connexion Google

| Lot | Contenu | État | Preuve |
|---|---|---|---|
| C1 | Chiffres de la montre repris tels quels : FIT (distance, temps chrono, D+/D-, FC moy/max, cadence, puissance, calories, effet d'entraînement aérobie/anaérobie) et Strava (distance, temps en mouvement, D+, FC, cadence, puissance) ; flux Strava cadence + puissance | ✅ | `fit.test.ts`, `altyo.test.ts`, `strava.test.mjs`. Vrai fichier Garmin (trail) : 6,51 km, 2865 s, +194/-207 m, FC 143/167, 557 kcal, effet 3,0/1,7 = résumé de la montre |
| C2 | Zones de FC réelles (en % de FC max : profil, sinon la plus haute relevée par la montre) : répartition sur 7 jours (Forme › Charge & Stats) et carte « Données de la montre » sur chaque séance | ✅ | `watchCoach.test.ts`, e2e 6c |
| C3 | Coach à règles : séance intense (≥ 25 % en Z4-Z5 ou effet d'entraînement ≥ 4) suivie d'une séance intense prévue sous 48 h → récupération proposée ; plus de 35 % de Z3 sur 7 jours → conseil « sorties faciles vraiment faciles » ; FC et zones citées dans l'analyse | ✅ | `watchCoach.test.ts` |
| C4 | Coach Gemini : reçoit FC max, cadence, puissance, calories, effet d'entraînement, minutes par zone et bilan 7 jours (km, h, CTL/ATL/TSB, ACWR, répartition) | ✅ code / ⏸ non exécuté (Gemini non joignable ici) | `deno check` |
| C5 | Replay : vitesses ×50 et ×100 (×1, ×2, ×5, ×10 conservées) | ✅ | e2e 17b |
| C6 | Connexion Google : **déjà présente depuis la v4.7** (bouton « Continuer avec Google »), visible seulement quand l'APK est compilé avec les clés Supabase | ⬜ non exécuté (pas de projet Supabase ici) | fiche de mise en service, étape 1e |
| C7 | Connexion Apple : bouton « Continuer avec Apple » (même mécanisme Supabase que Google), affiché si `VITE_APPLE_SIGNIN=1` à la compilation. Demande un compte Apple Developer (99 $/an) | ✅ code / ⬜ non exécuté | `signIn.test.ts` ; fiche, étape 1f |
| C8 | Connexion Strava : bouton « Continuer avec Strava ». Supabase ne propose pas Strava : la fonction `strava-login` vérifie le code Strava, retrouve le compte ALTYO déjà relié à ce Strava ou en crée un (adresse technique `strava-<id>@strava.altyo.invalid`), relie Strava pour la synchro et renvoie un jeton à usage unique échangé contre une session. Retour Strava protégé par une valeur aléatoire vérifiée | ✅ logique testée / ⬜ non déployé | `signIn.test.ts` (4 tests, dont retour forgé refusé) ; `deno check` |

Décision de l'utilisateur : données de séance seulement (pas de sommeil, FC au repos ni VFC, donc aucune autorisation Health Connect en plus).
Changements justifiés : la répartition des intensités affichait en V4.6 des valeurs fixes (15/45/20/14/6 %), elle est désormais calculée, ou remplacée par un message s'il n'y a pas de FC ; les séances FIT et Strava affichent les chiffres de la montre au lieu du recalcul depuis la trace.

## Thème « Sommet » (template n°1 choisi par l'utilisateur)

| Lot | Contenu | État | Preuve |
|---|---|---|---|
| D1 | Toute l'appli : fond quasi noir, accent vert citron (#C6F432), titres Space Grotesk, texte Inter. Polices embarquées dans l'APK (`@fontsource`, licence OFL) : aucun appel à Google Fonts, fonctionne hors-ligne. Palette remappée dans `tailwind.config.js` (noms `slate`/`emerald` conservés pour ne modifier aucun composant) | ✅ | captures navigateur, 0 erreur JS |
| D2 | Accueil refait selon la maquette : salutation, anneau « État de forme », carte séance en couleur d'accent, tuiles CTL / ATL / TSB, profil de dénivelé et zones de FC de la dernière activité. Toutes les informations et tous les boutons de la V4.6 conservés (valider, agenda, séance manuelle, créer mon programme, 4 indicateurs, ajustement du coach, replay 3D, objectifs) | ✅ | e2e 25/25 |
| D3 | Trace du replay 3D et profil d'altitude dans la couleur d'accent | ✅ | — |

Maquettes : canevas « ALTYO — 3 templates » (claude.ai). Non vérifié sur téléphone réel.

## Tableau final de non-régression (22 fonctions de la V4.6, numérotation de l'audit)

Preuves : « e2e » = `tests-e2e/non-regression.cjs` (23/23), « unit » = `npm test` (28 tests + strava.test).

| # | Fonction V4.6 | V4.8 | Preuve |
|---|---|---|---|
| 1 | Mode Démo isolé | ✅ | e2e |
| 2 | Compte local hors-ligne | ✅ (données désormais en IndexedDB, migration auto) | e2e + `stockage-500.cjs` |
| 3 | Compte en ligne Supabase | ⬜ non exécuté (pas de projet Supabase ici) | — |
| 4 | Navigation 5 onglets + sous-vues | ✅ (+ « Records & Bilan », « Enregistrer une sortie ») | e2e, 0 erreur JS |
| 5 | Cockpit Accueil | ✅ | e2e |
| 6 | Import GPX/TCX | ✅ — **changement justifié** : D+ corrigé sur traces denses (était 0) | e2e + unit |
| 7 | Saisie manuelle | ✅ | e2e |
| 8 | Générateur de plan | ✅ | e2e + unit |
| 9 | Séances types → lendemain | ✅ | e2e |
| 10 | Agenda, validation de séance | ✅ | e2e |
| 11 | Coach adaptatif à règles | ✅ | unit + e2e |
| 12 | Styles de coaching | ✅ | e2e (sélecteur) |
| 13 | Charge & stats | ✅ | e2e + unit |
| 14 | Bien-être | ✅ | e2e |
| 15 | Objectifs | ✅ | e2e + unit |
| 16 | Sauvegarde/restauration JSON | ✅ — **bug corrigé** (nom de fichier) | e2e export + restauration |
| 17 | Carte 2D/3D, replay | ✅ demande de tuiles ; affichage réel ⬜ (hôtes de tuiles bloqués ici) | e2e |
| 18 | Fonds de carte | ✅ | e2e |
| 19 | Panneau des connecteurs | ✅ (+ fichiers .fit, + « Synchroniser » Strava, + Health Connect, + guide montre → Strava) | e2e 19 + 19b |
| 20 | Synchro cloud | ⬜ non exécuté (code modifié : suppression cloud du doublon remplacé) | — |
| 21 | Politique de confidentialité | ✅ mise à jour (localisation, FIT) | — |
| 22 | APK | ✅ compilé ici ; workflow GitHub ⬜ non exécuté | `app-debug.apk` 4.8.0 |

Aucune fonction supprimée.

## Corrections faites en cours d'étape 1

- D+ / D- : le seuil de 0,5 m s'appliquait point à point, donc une montée régulière enregistrée à 1 point/s (montres Garmin, Coros…) donnait un D+ de 0. Le seuil est désormais cumulé depuis la dernière altitude retenue (bug présent en V4.6, révélé par le test FIT). Les D+ des traces peu denses ne changent quasiment pas.
- Import de fichiers : les fichiers illisibles ou sans GPS sont désormais nommés dans le message (ils étaient ignorés en silence).
- Export JSON : le fichier sortait nommé « download » (sans extension) dès que le nom du profil contenait un accent ou une parenthèse (bug présent en V4.6). Nom désormais en ASCII, révocation du lien différée.

- Carte Strava (signalé par l'utilisateur) : le bouton « Importer » ouvrait le sélecteur de fichiers (GPX/TCX = XML) et laissait croire à une récupération Strava. Libellé devenu « Importer un fichier » ; si l'APK est compilé sans `VITE_STRAVA_CLIENT_ID`, la carte affiche « Connexion Strava indisponible : APK compilé sans clé Strava (voir fiche de mise en service) ». Test e2e 19c ajouté (26/26).
- **v4.9.0** (versionCode 49) : le message s'affiche aussi quand l'APK est compilé sans Supabase (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`). Vérifié sur 3 compilations : sans clé → message ; clé Strava seule → message ; Strava + Supabase → pas de message. Rien d'autre de modifié.

## Prérequis RGPD (v4.11.0)

Demande : « Fais les prérequis RGPD dans l'appli » (étape 1 du dossier API Garmin).

| Élément | État | Preuve |
|---|---|---|
| Écran « Vos données, votre accord » avant tout chargement ou synchro d'un compte réel (case à cocher obligatoire, Refuser → retour à la connexion, Mode Démo non concerné). Accord redemandé si la politique change (`PRIVACY_VERSION`). Comptes déjà connectés avant la v4.11 : écran affiché au prochain lancement | ✅ navigateur | e2e 2 et 2b ; `src/tests/account.test.ts` |
| Politique de confidentialité complète : page web autonome `public/confidentialite.html` (servie à `/confidentialite.html` par tout hébergement du dossier `dist`), affichée aussi dans l'appli (écran d'accord et Profil › Politique de confidentialité) | ✅ fichier / ⏸ non hébergée | e2e 2c (HTTP 200). Trois champs à compléter : responsable du traitement, contact, région Supabase |
| Profil › Mon Profil › « Supprimer mon compte et mes données » (saisie de SUPPRIMER) : serveur d'abord, puis téléphone (espace IndexedDB, brouillon GPS, clés Santé Connect et Strava, accord, profil local). Échec serveur → rien n'est effacé | ✅ local / ⏸ serveur non déployé | e2e 22 (plus aucune donnée du compte, connexion refusée ensuite) ; `account.test.ts` (les autres comptes de l'appareil restent intacts) |
| Fonction serveur `supabase/functions/delete-account` : supprime l'utilisateur connecté (lui seul) avec la clé service_role côté serveur, révoque l'accès Strava au mieux | ✅ écrite / ⏸ non déployée | `deno check` OK (supabase-js pris sur npm, esm.sh bloqué depuis l'environnement de développement). Cascade testée sur PostgreSQL 16 avec `INSTALL_SQL_EDITOR.sql` réel : 11 tables, 0 ligne restante pour le compte supprimé, l'autre compte intact |
| PIN des comptes locaux : chiffré (PBKDF2-SHA256, 100 000 itérations, sel aléatoire) ; anciens PIN en clair convertis à la connexion suivante | ✅ | `account.test.ts` ; e2e 2b (PIN absent du stockage, mauvais PIN refusé) |

Hébergement : workflow `pages-confidentialite.yml` (actions officielles configure-pages v6, upload-pages-artifact v5, deploy-pages v5 ; actionlint 1.7.12 OK ; garde-fou testé : page actuelle refusée, copie complétée acceptée). Publie la page seule, pas l'application. Non exécuté sur GitHub (aucun dépôt relié à l'environnement de développement).

Non-régression v4.11.0 : tsc OK ; unitaires 53/53 + strava.test OK ; e2e 30/30 ; gps.cjs 0 échec ; stockage-500 0 échec. Tests e2e gps et stockage-500 : ajout de l'acceptation du consentement après création du compte, rien d'autre.

Limites : l'accord est enregistré sur l'appareil seulement (pas de preuve côté serveur pour les comptes en ligne) ; l'autorisation Santé Connect se retire dans Santé Connect (aucune révocation automatique) ; l'appel de révocation Strava (`/oauth/deauthorize`) vient de ma connaissance de l'API, non revérifié (site Strava bloqué) ; pas de suppression d'une séance isolée (la politique le dit) ; hors https (adresse IP locale en http), la création d'un compte local avec mot de passe est refusée (chiffrement du navigateur indisponible).

## Historique complet Garmin — import de l'export du compte (v4.10.0)

Demande : « récupérer toute l'historique pour chaque utilisateur depuis garmin, coros et suunto » ; option choisie « Import de l'export complet et dossiers API chez les 3 marques » ; puis « on abandonne strava et on se concentre d'abord sur la récupération des données garmin ».

| Élément | État | Preuve |
|---|---|---|
| Profil › Montres & Apps › bouton d'import : accepte aussi un `.zip` (export complet du compte), lu en flux sans tout charger en mémoire, `.zip` imbriqués jusqu'à 3 niveaux, fichiers `.fit` / `.gpx` / `.tcx` | ✅ navigateur | `src/tests/archive.test.ts` (3 tests) ; e2e 6d |
| Séances sans GPS (tapis, home-trainer, renfo) importées avec les chiffres de la montre (durée, distance, kcal, FC) — uniquement via l'export .zip | ✅ | `archive.test.ts` test 1 |
| Fichiers FIT sans séance (suivi quotidien, sommeil, réglages) ignorés et comptés ; fichiers abîmés comptés « illisibles » sans bloquer l'import | ✅ | `archive.test.ts` test 1 |
| Noms de fichiers de l'export (contiennent l'adresse e-mail du compte) jamais repris dans les titres : « Sport du JJ/MM/AAAA » | ✅ | `archive.test.ts` (aucun « @ » dans les titres) |
| Plus de 20 séances : traces allégées à 500 points chacune (distance, durée, D+, FC, kcal = chiffres de la montre, inchangés) | ✅ | `archive.test.ts` test 2 |
| Doublons : même règle que les imports existants (départ ±2 min, distance ±5 %) | ✅ | e2e 6d : « 1 séance ajoutée, 1 déjà présente » |
| Historique importé : pas de recommandation de séance ni de mise à jour des objectifs (`applyActivitiesToGoals` ne filtre pas les dates : 5 ans d'historique auraient rempli les objectifs en cours) | ✅ choix technique | `App.tsx` option `history` |
| Charge : 1 500 séances d'1 h (archive de 58,6 Mo) | ✅ navigateur | Chromium : import en 10,6 s, 1 500 séances / 750 000 points retrouvés après rechargement, 0 erreur JS. Unitaire : 12,7 s |
| Vrai fichier FIT de l'utilisateur (Garmin, product 3110), mis dans un .zip imbriqué | ✅ | 6,51 km, 2 865 s, 557 kcal, FC moy. 143, 1 055 points (fichier gardé hors du projet) |
| Vrai export complet Garmin, sur téléphone | ⏸ non exécuté | Protocole ci-dessous |

Bibliothèque ajoutée : `fflate` 0.8.3 (MIT), version figée. Strava : code conservé mais plus prioritaire (API désormais réservée aux abonnés), aucune fonction supprimée.
Non-régression v4.10.0 : tsc OK ; unitaires 48/48 + strava.test OK ; e2e 27/27 ; gps.cjs 0 échec ; stockage-500 0 échec ; APK compilé ; recherche de secrets dans l'APK : 0 (le seul motif trouvé, `sb_secret_`, est le test de préfixe de la bibliothèque Supabase, pas une clé).

Dossier API Garmin (lot E2, document, aucun code) : https://claude.ai/artifact/PLf6W4zELAKKZMEoD5NzZ9 — formule Starter visée (gratuite, 1 000 utilisateurs, sans historique : l'import .zip le couvre) ; conditions Garmin lues seulement par résumés de recherche (sites Garmin bloqués depuis l'environnement de développement). Prérequis avant code : structure porteuse, site et politique de confidentialité publics, consentement RGPD, suppression de compte, décision Gemini.

## Décisions de l'utilisateur

- Lecture FIT : SDK Garmin (licence « usage interne », diffusion interdite) remplacé par `fit-file-parser` (MIT). Aucun code sous licence Garmin dans l'appli ni dans les tests.

## Limites connues

- Connexion Strava : un compte créé avec Strava n'a pas d'e-mail réel (pas de récupération par e-mail ; Strava suffit pour se reconnecter). Si plusieurs comptes ALTYO ont relié le même Strava, « Continuer avec Strava » ouvre le plus récemment relié. Mécanisme (generateLink + verifyOtp) conforme aux types de supabase-js 2.120, non vérifié sur un vrai projet Supabase. Charte graphique des boutons Strava et Apple non vérifiée (sites bloqués).

- Zones de FC : sans FC max dans le profil, la FC max utilisée est la plus haute relevée par la montre, souvent inférieure à la vraie : les zones paraissent alors trop hautes. Renseigner la FC max dans Profil. Cadence affichée telle que fournie (FIT et Strava : par jambe en course, à doubler pour des pas/min).
- Synchro cloud : seules la FC moyenne, la puissance et la charge sont enregistrées en ligne (colonnes existantes de `altyo_activities`) ; calories, FC max, cadence et effet d'entraînement restent sur le téléphone.

- Health Connect : Android 9 minimum (les téléphones Android 5 à 8 gardent l'appli, sans Health Connect). Les traces GPS écrites par une autre appli demandent un accord par séance (bouton « Récupérer la trace GPS ») et ne sont jamais lisibles en arrière-plan. Première synchro : 30 derniers jours (limite Health Connect sans l'autorisation d'historique). Une séance Health Connect sans trace et la même séance Strava avec trace ne sont fusionnées que si leurs distances diffèrent de moins de 5 %. Play Store : déclaration des données de santé obligatoire dans la Play Console (documentation Android vérifiée).
- Webhook Strava : le format des événements et la commande d'abonnement viennent de ma connaissance de l'API Strava, non revérifiée (site Strava bloqué depuis l'environnement de développement). À contrôler lors du protocole ci-dessous.

- GPS : sur Android 13+, si l'utilisateur refuse les notifications, l'enregistrement fonctionne mais la notification n'est visible que dans le gestionnaire de tâches (documentation Android vérifiée). L'enregistrement depuis le navigateur s'arrête à la mise en veille. À l'arrêt, aucune position n'arrive (filtre de 5 m) : le message « aucune position depuis 30 s » peut s'afficher sans réelle perte de signal. La durée enregistrée est le temps total ; le temps en mouvement n'est affiché que pendant l'enregistrement.
- Play Store : déclarer le type de service de premier plan « location » dans la Play Console (Règles › Contenu de l'application), obligatoire pour les applis ciblant Android 14 (documentation Android vérifiée).

- Import FIT : un .zip (« Exporter l'original » ou export complet du compte) est désormais lu directement. Un fichier .FIT isolé sans GPS (tapis, home-trainer) n'est toujours pas importé ; il l'est s'il arrive dans un .zip.
- Export complet Garmin : chemin de demande et structure du .zip (`DI_CONNECT/DI-Connect-Uploaded-Files/UploadedFiles_*.zip`) connus par ma documentation, non revérifiés (site Garmin bloqué depuis l'environnement de développement) ; l'import parcourt tout le .zip, donc un autre rangement fonctionne aussi. Vitesse sur téléphone non mesurée (attendre nettement plus que les 10 s du navigateur de test). Synchro cloud : l'envoi de milliers de séances d'un coup vers Supabase n'est pas découpé en lots ; non testé (Supabase injoignable depuis l'environnement de développement).

- Stockage : sur Android, les données IndexedDB de la WebView sont conservées tant que l'utilisateur ne vide pas les données de l'application (pas de vérification possible sur la documentation Capacitor, site bloqué depuis l'environnement de développement). Test sur téléphone réel : non exécuté. La sauvegarde JSON reste le filet de sécurité.

- Cloud : la table `altyo_activities` garde une contrainte d'unicité sur l'empreinte V4.6 (`user_id, track_hash`), qui ignore l'heure. Deux boucles identiques le même jour avec exactement le même nombre de points se confondraient dans le cloud (cas rare, déjà présent en V4.6). En local, la nouvelle règle les distingue.

## Protocole à exécuter par l'utilisateur — import Strava réel (lot 1.3)

Prérequis : fonctions `strava-oauth` et `strava-sync` déployées, compte Strava avec au moins 100 activités sur les 90 derniers jours (sinon le test porte sur ce qui existe).
1. Profil › Montres & Apps › Strava › « Connecter » puis autoriser. Résultat attendu : « Import Strava : N activité(s)… » puis un bilan.
2. Si le message indique « Limite de requêtes Strava atteinte », attendre 15 min puis « Synchroniser ». Répéter jusqu'à « Strava synchronisé ».
3. Vérifier : Activités › Journal, nombre d'activités GPS = nombre d'activités GPS dans Strava sur la période ; aucune en double (Records & Bilan › distances cohérentes).
4. Relancer « Synchroniser » : attendu « 0 nouvelle(s) activité(s) ».
Noter réussi / échoué avec captures d'écran.

## Protocole à exécuter par l'utilisateur — GPS terrain 60 min (lot 1.5)

Sur un téléphone Android réel, APK de cette version :
1. Réglages Android › Applis › ALTYO › Batterie : « Non restreinte » (sinon certains fabricants, comme Xiaomi, Huawei ou Samsung, coupent les services en arrière-plan).
2. Activités › « ● Enregistrer une sortie » › Démarrer. Accepter la localisation (« Pendant l'utilisation de l'appli ») et les notifications. Attendu : notification « ALTYO enregistre votre sortie ».
3. Verrouiller l'écran, téléphone en poche, marcher ou courir 60 min sur un parcours connu (distance et D+ de référence connus). Inclure une pause de 5 min (bouton Pause puis Reprendre) et un passage sans réseau ou en sous-bois si possible.
4. Terminer. Comparer distance, durée et D+ avec la référence (montre ou carte IGN). Écart acceptable : distance ±3 %, D+ ±15 % (altitude GPS de téléphone).
5. Vérifier sur la carte 3D qu'il n'y a ni trou ni ligne droite anormale.
6. Test de fermeture : démarrer, marcher 2 min, fermer l'appli depuis le gestionnaire de tâches, la rouvrir. Attendu : « Enregistrement interrompu récupéré », reprise possible.
Noter réussi / échoué, avec la distance, le D+, des captures et le modèle de téléphone.

## Protocole à exécuter par l'utilisateur — webhook Strava (lot A2)

Prérequis : table `strava_inbox` créée, `strava-webhook` déployée, abonnement créé (fiche de mise en service, étape 4d).
1. Enregistrer une courte sortie avec la montre ; attendre qu'elle apparaisse dans Strava.
2. Supabase › Table Editor › `strava_inbox` : une ligne doit apparaître dans la minute.
3. Ouvrir ALTYO : la séance apparaît dans le Journal ; la ligne de `strava_inbox` disparaît.
4. Dans Strava, retirer l'accès d'ALTYO (réglages des applications autorisées) : la ligne Strava de `wearable_connections` disparaît.

## Protocole à exécuter par l'utilisateur — Health Connect (lot B)

Téléphone Android 9 ou plus, APK de cette version, appli de la montre réglée pour écrire dans Health Connect.
1. Profil › Montres & Apps › Health Connect › « Connecter » ; accepter Exercice, Fréquence cardiaque, Distance. Attendu : « Health Connect synchronisé : N nouvelle(s) séance(s) ».
2. Ouvrir une séance marquée « Récupérer la trace GPS » ; accepter. Attendu : carte et D+ affichés.
3. Si Strava est aussi connecté : vérifier qu'une même sortie n'apparaît qu'une fois.
4. Fermer ALTYO, enregistrer une nouvelle séance avec la montre, rouvrir ALTYO après sa synchro dans l'appli montre : elle doit arriver seule.
Noter réussi / échoué, le modèle de téléphone et de montre.

## Protocole à exécuter par l'utilisateur — historique complet Garmin (v4.10.0)

1. Sur un ordinateur, compte Garmin › gestion des données › « Exporter vos données » ; attendre l'e-mail de Garmin et télécharger le .zip (chemin non revérifié, site bloqué).
2. Copier le .zip sur le téléphone (câble, Drive…), sans le décompresser.
3. ALTYO › Profil › Montres & Apps › carte Garmin › « Importer » › choisir le .zip. Attendu : compteur « Lecture de l'export… » puis « Export importé : N séance(s) ajoutée(s)… ».
4. Activités › Journal : la séance la plus ancienne et la plus récente sont présentes ; une séance déjà reçue par Santé Connect n'apparaît qu'une fois.
5. Fermer et rouvrir ALTYO : tout est toujours là.
Noter réussi / échoué, la taille du .zip, le nombre de séances et la durée de l'import.

## Protocole à exécuter par l'utilisateur — RGPD (v4.11.0)

1. Compléter les trois champs surlignés de `public/confidentialite.html` (responsable, contact, région Supabase), puis publier la page avec le workflow `.github/workflows/pages-confidentialite.yml` (GitHub Pages, lancement manuel seulement ; refuse de publier tant qu'un champ « À compléter » reste). Dépôt privé avec un compte GitHub gratuit : GitHub Pages n'y est pas disponible (documentation GitHub vérifiée) → petit dépôt public séparé contenant seulement ce fichier et la page. Après remplissage, recompiler l'APK pour que la copie affichée dans l'appli soit à jour.
2. Déployer la fonction : `supabase functions deploy delete-account` (aucun nouveau secret : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase).
3. Téléphone, APK v4.11 : ouvrir ALTYO → l'écran « Vos données, votre accord » doit s'afficher une fois ; Refuser → retour à la connexion ; Accepter → appli normale.
4. Avec un compte en ligne de test (pas votre compte principal) : Profil › Mon Profil › « Supprimer mon compte et mes données » → taper SUPPRIMER. Attendu : retour à la connexion ; dans Supabase › Authentication › Users, le compte a disparu ; Table Editor › altyo_activities : plus aucune ligne de ce compte.
Noter réussi / échoué.

## Lancer les tests

```
npm test                      # unitaires (Vitest) + fonctions Strava
npm run build && npx vite preview --port 4180 &
npm run test:e2e              # non-régression navigateur (Playwright requis)
```
