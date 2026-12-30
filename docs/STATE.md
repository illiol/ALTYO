# ALTYO — État du projet

Mis à jour le 30 décembre 2026 · version 6.6.2 · refonte UX sur la branche `refonte-ux`, corrections sur les branches `fiabilite`, `donnees-sures`, `decoupage-app` puis `profil-parametres`.

## Fait

- Connexion Google pour tout compte (application Google en production, choix du compte), comptes locaux et e-mail.
- Coach Gemini en ligne : 3 fonctions Edge déployées automatiquement, modèle de secours en cas de surcharge, messages d'erreur clairs, diagnostic dans Paramètres.
- État de forme : charge (TRIMP, ACWR, monotonie), ressenti, FC de repos et HRV (Health Connect ou saisie).
- Propositions d'adaptation du plan avec historique et validation (accepter / refuser), explication Gemini à la demande.
- Accueil : Votre semaine, séance du jour selon la forme, mot du coach Gemini, journal du jour en 3 touches.
- Séances : déroulé calé sur la durée, cible par bloc (allure, puissance, FC ou sensation), distance par répétition, consignes techniques.
- Avis après séance (trop facile / adaptée / trop dure / pas pu finir) → proposition d'ajustement de la séance suivante.
- Ergonomie : carte en icônes, accueil allégé, liens directs vers les calculs VMA/FTP et la sauvegarde.
- Politique de confidentialité publiée : https://illiol.github.io/ALTYO/confidentialite.html (à republier pour le « mot du coach »).
- Cartographie du projet : `docs/ARCHITECTURE.md`, `docs/STATE.md`, `docs/DECISIONS.md`.
- **Lot 1 (en validation)** :
  - barre du bas Aujourd'hui · Plan · Enregistrer · Journal · Carte, Moi en haut, « Demander au coach » sur Aujourd'hui ;
  - plus aucun texte sous 12 px, vérifié par `src/tests/lisibilite.test.ts` ;
  - contraste AA du thème par défaut vérifié par `src/tests/contraste.test.ts` (gris secondaire éclairci) ;
  - indicateurs de la semaine avec période, tendance ▲▼ % et objectif d'heures ;
  - conditions du jour Open-Meteo (météo, isotherme 0 °C, vent, soleil) après accord, source et heure affichées, lien vers le bulletin avalanche ;
  - bulletin avalanche Météo-France du massif (fonction `bera`, clé API dans le secret Supabase `METEOFRANCE_API_KEY`, valable 3 ans, à renouveler vers décembre 2029) ;
  - badge « Hors ligne » réseau, mouvement réduit respecté, retour haptique ; date du jour en heure locale ;
  - texte courant à 14 px (testé), focus clavier visible, parcours clavier des 5 entrées testé (contrôle e2e 31) ;
  - nouveau compte sans ressenti inventé ; états vides qui proposent une action ; squelettes de chargement (démarrage, carte) ;
  - recherche globale (loupe en haut) : sommets OpenStreetMap, itinéraires, sorties ; fiche sommet (mini-carte de vos traces,
    sorties passées, départs habituels et dénivelé, conditions et bulletin avalanche, lien Géoportail) ;
  - la Carte s'ouvre sur Parcours ; le bouton « + » de la carte ne recouvre plus le contenu.

- **Templates (branche `templates`, en validation)** : 5 habillages complets dans Moi > Paramètres > Apparence (Sentier, Courbes, Crépuscule, Maquette, Ligne de crête) :
  palette et police de titres (`src/themes/*.json`), image de tête avec la séance du jour (`TemplateHero.tsx`), icônes « Crête » et barre flottante
  (`BottomNav.tsx`, `index.css`). La crête est dessinée avec les heures réelles et prévues (`src/domain/weekRidge.ts`). Les thèmes existants ne changent pas,
  Origine reste le thème par défaut. À vérifier sur téléphone : fluidité, barre de gestes Android.

- **Refonte UX/UI (branche `refonte-ux`, en validation)**, d'après le cahier des charges du 24 décembre :
  - tokens dans `src/themes.css` (fond #0B0F14, cartes #151B23, bordures #26303D, champs #11161D, cyan #00D4FF seul, vert #10B981, orange #F59E0B) ; Inter partout ;
  - tutoiement dans toute l'appli et dans les consignes à Gemini, gardé par `src/tests/tutoiement.test.ts` ;
  - composants partagés `SegmentedTabs`, `GpxDropzone`, `SportIconBadge` ; critères vérifiés par `src/tests/refonteUx.test.tsx` ;
  - Aujourd'hui : Ta semaine puis Ma prochaine séance (J-56, zones, un seul bouton plein) ; le « mot du coach » est dans l'écran Coach ;
  - Journal : titre automatique remplacé par le sport, ligne jamais coupée ; Statistiques : valeurs en 26 px, tendance en pilule ;
  - Carte : une rangée d'onglets, la vue et le « + » passent sous la carte, boutons ronds de 48 px ; bandeau des séances sans trace GPS.
  À vérifier sur téléphone : lisibilité en plein soleil, fluidité, appui avec des gants.
- **Fiabilité (branche `fiabilite`, à valider sur le téléphone)** :
  - maquette 3D : plus d'écran vide sans trace GPS ; le relief attend la fin du mouvement de caméra (`enableTerrain`) ; vérifié avec un relief simulé, pas avec les vraies tuiles ;
  - la file d'envoi survit à un stockage plein (copie en mémoire et IndexedDB) ; les séances illisibles de Garmin et Strava sont nommées ;
  - pluriels accordés partout (`src/lib/pluriel.ts`, garde-fou `src/tests/pluriel.test.ts`) ;
  - objectifs : l'échéance se choisit et s'affiche ; courbes et profils suivent les couleurs du thème ; icône du calendrier lisible sur fond sombre ; imports inutilisés retirés.
- **Données sûres (branche `donnees-sures`, à valider sur le téléphone)** :
  - une base illisible à l'ouverture n'est plus prise pour un compte vide (l'historique était alors écrasé) : nouvel essai automatique, puis message « Réessayer » ;
  - une écriture refusée laisse une copie de secours, reprise au démarrage suivant ; si rien ne peut être écrit, l'appli le dit et propose l'export ;
  - stockage plein : la discussion avec le coach, les rapports et la liste des cartes hors ligne prennent la place des données recalculables (`src/lib/localStore.ts`) ;
  - accueil : plus de « Rythme régulier » sans séance depuis 7 jours. Contrôle : `tests-e2e/donnees-sures.cjs`.
- **Découpage d'`App.tsx` (branche `decoupage-app`)** : 3 374 → 1 670 lignes environ. Tous les écrans sont dans `src/features/{aujourdhui,plan,journal,carte,coach,moi}`.
  Le HTML de 99 écrans et états de formulaire est identique avant et après.
  Restent dans `App.tsx` : la navigation, l'import de fichiers et les actions sur le plan.
  Corrigé au passage : année de naissance, taille et poids se saisissent dans Profil ; séance manuelle sans valeurs proposées (FC 145, 8 km, 120 m D+) ; confirmation avant de remplacer
  ses données par une sauvegarde ; saisies faites après minuit datées du bon jour ; objectifs à jour même si deux imports arrivent ensemble.
- **Moi revu (branche `profil-parametres`, à valider sur le téléphone)** :
  - profil envoyé tout seul au compte en ligne (`src/sync/profileQueue.ts`) ; une modification locale n'est plus écrasée par l'ancienne version du serveur. Rejoué avec un faux serveur, coupure réseau comprise ;
  - repères bornés (`src/lib/profileRefs.ts`), objectif d'heures choisi par l'utilisateur ; poids, taille et genre ne sont plus demandés (effaçables s'ils existent) ;
  - Montres : Garmin, Strava et Health Connect avec leur état réel, import de fichier pour les autres marques ;
  - Paramètres : sauvegarde, apparence, rappel, coach IA, compte, diagnostic. Objectifs a son propre onglet ;
  - onglets : même modèle partout, sur deux rangées si le texte du téléphone est agrandi (contrôle 32 de `tests-e2e/non-regression.cjs`).
- **Carte : Plan IGN HD et tracé sur les sentiers (branche `carto-ign-snap`, à valider sur le téléphone)** :
  - fond « Plan IGN HD » (France) dans Couches : plan vectoriel officiel, net à tous les zooms jusqu'à 18,9. Il ne s'enregistre pas hors ligne : garder « Plan » pour ça ;
  - planificateur : entre deux points, le tracé suit le chemin piéton le plus court de l'IGN (`src/lib/pathSnap.ts`, `src/hooks/useRoutePlan.ts`). Point à plus de 150 m d'un chemin, panne ou étranger : ligne droite, dite à l'écran (pastille orange). Case à décocher pour tracer librement ;
  - contrôle : `tests-e2e/trace-sentiers.cjs` avec un faux serveur IGN. Le vrai service et les vraies tuiles n'ont pas pu être appelés depuis l'environnement de travail.
- **Défauts bloquants (branche `corrections-bloquants`, à valider sur le téléphone)**, contrôlés par `tests-e2e/bloquants.cjs` :
  - carte hors ligne : la tuile traversée et ses voisines à tous les zooms ; les cartes déjà enregistrées passent « Partielle » et se complètent d'un bouton ;
  - fichier sans heures : durée, allure et charge « indisponibles » ; les anciennes durées inventées sont listées dans le Journal, retirées seulement sur accord ;
  - objectifs : avancement recalculé depuis les sorties, entre la création et l'échéance (`src/domain/goalProgress.ts`) ;
  - compte en ligne : objectifs, programmes, parcours, points et matériel dans `altyo_extras` (`src/sync/extrasSync.ts`). **Migration `20261225_altyo_v443_extras.sql` à exécuter** ; sans elle, l'écran Compte dit que rien n'est envoyé ;
  - bouton Retour et touche Échap (`src/lib/backStack.ts`) ; noms longs repliés (classe `nom`).
- **Diagnostic et doublons** : `docs/DIAGNOSTIC.md`, `docs/DOUBLONS.md` (quatre lots faits sur la branche `doublons` ; B3 réglé pour les courses sur `courses-et-defis`)
- **Données justes (branche `donnees-justes`)** : dates en jour local, calories de la montre seulement, bien-être sans valeur supposée, date demandée pour un fichier qui n'en a pas (défauts G1, G8, G13, G14).
- **Suppressions (branche `suppressions`)** : supprimer une sortie, une séance prévue ou un programme ; confirmation avant toute suppression ; nouveau programme : remplacer ou garder l'ancien ; sport lu dans le GPX ou le TCX (défauts G2, G4, G5, G9). Contrôle : `tests-e2e/suppressions.cjs`.
- **Saisie et messages (branche `saisie-et-messages`)** : séance saisie à la main sans valeur inventée, dénivelé « indisponible » sans altitude, messages d'erreur en français (défauts G3, G11, G12). Contrôle : `tests-e2e/saisie-messages.cjs`.
- **Confidentialité (branche `confidentialite`)** : données personnelles rangées par compte, suppression complète, texte unique, pas de sauvegarde Google. Contrôle : `tests-e2e/confidentialite.cjs`. 
- **Sauvegarde en ligne (branche `sauvegarde-en-ligne`)** : envoi par lots, historique renvoyé une fois, échec affiché dans Paramètres ; clé Garmin débloquée. **À lancer dans Supabase** : `supabase/migrations/20261226_altyo_v444_droits.sql`, une fois cette version installée. Essayé avec PostgreSQL et PostgREST réels, pas encore avec le projet en ligne.
- **Courses et défis (branche `courses-et-defis`)** : une course se prépare dans Plan › Programme (un seul import du GPX, « Mes courses »), Moi › Défis ne garde que les cumuls. Date de course changée : avertissement et « Refaire le programme » (lien `raceId`, posé à partir de cette version). Les courses déjà créées sont au même endroit dans les données (`goals`). D+ non multiple de 50 : il bloquait la création du plan, corrigé. Contrôle : `tests-e2e/courses-defis.cjs`.
- **Retours du téléphone (branche `retours-telephone`)**, contrôlés par `tests-e2e/retours-telephone.cjs` :
  - replay : la boucle d'images ne passe plus par React, image à 1,5 point par pixel et inclinaison de 50° pendant la lecture, repères non contrôlés, trace mise à jour une fois par seconde ; la lenteur ne coupe plus le relief pendant un replay ;
  - plan : une sortie reçue valide la séance prévue du jour ou de la veille (`src/domain/planMatch.ts`) ; volume réel sur 14 jours, −20 % ou +10 % à valider (`proposeVolume`). Strava passera par le même chemin une fois ses fonctions déployées ;
  - réglages (année de naissance, heures, seuils, thème) dans `altyo_extras` et dans la sauvegarde (`src/lib/accountSettings.ts`) ; politique de confidentialité version 3 : l'accord est redemandé ;
  - fiche de sortie : vitesse à plat, FC moyenne, statistiques de la montre repliées (`src/lib/outingStats.ts`) ; flèche sous la carte (`ScrollCue.tsx`).
- **Programme et trace (branche `programme-et-trace`)**, contrôlés par `src/tests/planCoherence.test.ts` et `tests-e2e/programme-trace.cjs` :
  - programme construit à rebours depuis la course, en semaines du calendrier ; rien la veille, le jour même ni après (`coachingEngine.ts`, règles dans `src/domain/planShape.ts`) ;
  - sortie longue désignée dans le catalogue (`role`), durée et D+ selon la course ; séances intenses plafonnées à la durée de leur modèle ;
  - délai ou volume insuffisant signalé dans l'aperçu ; ancien programme trail signalé dans l'agenda, jamais modifié ;
  - GPS : positions de 30 à 100 m d'erreur gardées et marquées (`acc`) si rien de mieux n'arrive en 10 s ; écran « faible » ou « perdu » après 30 s ; pauses (`pausedMs`) hors durée, distance et D+. Vrai GPS de téléphone non testé.
- **Synchronisation et versions (branche `synchro-et-versions`)**, contrôlés par `src/tests/versions.test.ts` :
  - chaque sortie et chaque séance porte en ligne l'heure de sa dernière modification (`extra.updatedAt`) ; une version inconnue de ce téléphone est reprise, la plus récente gagne (`src/sync/versions.ts`) ;
  - le compte est relu à l'ouverture, au retour du réseau et au retour dans l'appli (1 min au moins entre deux) ; la file d'envoi ne part qu'après une lecture réussie ; seules les séances changées sont envoyées ;
  - les sorties corrigées ne passent d'un téléphone à l'autre qu'une fois `20261226_altyo_v444_droits.sql` exécuté (colonne `extra`) ;
  - version : `package.json` seulement ; `versionCode` = 1000 + numéro de compilation GitHub, affiché dans Moi › Paramètres › Diagnostic ;
  - fonctions serveur mises en ligne depuis la seule branche `fonctions-serveur`.
- **Sécurité (branche `securite`)**, contrôlée par `tests-e2e/confidentialite.cjs` et `src/tests/signIn.test.ts` :
  - MapLibre 5.24 (faille de 4.7.1 corrigée) ; politique de scripts ajoutée à la compilation (`vite.config.ts`) : seuls les scripts livrés avec l'appli s'exécutent ;
  - un compte local demande son mot de passe, à la connexion et avant sa reprise dans un compte en ligne (`LocalUnlock.tsx`) ; ceux d'avant en choisissent un nouveau à la première ouverture ;
  - liaison Strava : code aléatoire à usage unique ;
  - coach IA : 40 demandes par compte et par jour. À activer : script `20261227_altyo_v445_limite_coach.sql`, puis envoi vers `fonctions-serveur` ; sans le script, aucune limite ;
  - 8 tables inutiles : `supabase/SUPPRIMER_TABLES_INUTILES.sql`, à lancer à la main, refuse si une table contient une ligne.
- **Nouvel accueil (branche `accueil-motivation`)**, contrôlé par `tests-e2e/accueil.cjs` et `src/tests/dayChoice.test.ts` :
  - premier écran : séance du jour, « Démarrer », « 30 min faciles » (réversible, champ `replaced`), ressenti en une touche, consigne montagne ;
  - le reste en lignes repliées (`Fold.tsx`) ; le conseil du jour est dans « Voir le détail », et passe devant s'il demande de lever le pied ;
  - séance pas faite : « On la garde ou on l'oublie ? » (`MissedCard.tsx`, mêmes règles que « Recaler mon plan ») ; compte neuf : « Que prépares-tu ? » (`WelcomeCard.tsx`) ;
  - suite du lot 4 (E2, E3, E7 à E12) : « Terminer » en deux temps (`FinishChoice.tsx`) ; onglets de 44 px ; `useModal` (`backStack.ts`) rend la page inerte derrière chaque fenêtre ;
    « Séances types » sur le sport principal, une ligne par séance ; statistiques sans sigle ni chiffre avant 28 jours, d'accord avec l'accueil ; « La même montée » (`climbProgress.ts`) ;
    « Plutôt à vélo / à pied » (`dayChoice.ts`). Parcours : `tests-e2e/suite-lot4.cjs`. Non vérifié : TalkBack et gants sur un vrai téléphone.
- **Fondations (branche `fondations`)** : traces rangées à part (`storage.ts`), un clic écrit 0,19 Mo au lieu de 49,4 Mo avec 600 sorties de 1 000 points ;
  ouverture 0,8 → 0,5 s sur l'ordinateur de test. L'ancien format se range tout seul au premier lancement, tout ou rien. Contrôlé par `tests-e2e/traces-a-part.cjs`.
  Attention : une version plus ancienne réinstallée par-dessus afficherait les sorties sans leur trace (elles restent dans la base).
  `App.tsx` : 1 992 → 1 490 lignes, code déplacé tel quel dans `src/hooks/`. Non vérifié : vraies connexions Strava, Garmin et Santé Connect.
- **Cartes hors ligne complétées (6.3.0, branche `carto-hors-ligne`, à valider sur le téléphone)**, contrôlées par `tests-e2e/hors-ligne.cjs` :
  - une zone enregistrée garde aussi le relief (zooms 8 à 14) : la Maquette 3D et le Replay restent en relief sans réseau ;
  - Replay 3D et Mes traces lisent les cartes enregistrées (avant : seulement Guider et la Maquette) ;
  - les zones de parcours déjà gardées passent « Partielle » : « Compléter » n'ajoute que le relief. Les zones libres d'avant restent sans relief : à réenregistrer ;
  - vérifié avec des tuiles simulées ; taille réelle du relief et fluidité du Replay à mesurer sur le téléphone.
- **Inverser un parcours et revenir au départ (6.3.0, branche `carto-hors-ligne`, à valider sur le téléphone)**, contrôlés par `tests-e2e/retour-depart.cjs` :
  - fiche du parcours : « Inverser le sens du parcours » (départ, D+/D−, profil) ; les cartes hors ligne restent valables ;
  - « Revenir au départ » pendant le guidage et pendant un enregistrement : même guidage, sur le chemin déjà fait, impasses et boucles retirées ; « Reprendre le parcours » revient au parcours suivi ;
  - au départ d'une boucle, l'avancement part de 0 % (il pouvait se placer à l'arrivée).
- **Import GPX (branche `doublons`)** : les points (`wpt`) sont gardés à chaque endroit où l'on choisit un fichier (Carte › Parcours, « + », Journal, Montres, Maquette 3D), même sans nom ou sans trace ; un itinéraire sans trace (`rte`) devient un parcours à suivre. Sur la carte, toucher un point affiche son nom. Contrôlé par `tests-e2e/waypoints.cjs`.

- **Renforcement et nutrition (6.4.0, branche `renfo-nutrition`, à valider sur le téléphone)**, contrôlés par `tests-e2e/renfo-nutrition.cjs` :
  - une fiche par exercice (`src/data/exercises.ts`) : dessin en deux temps, consignes, erreur à éviter, version plus facile et plus dure, repos. Les textes du plan ne changent pas : la fiche est retrouvée par le nom ;
  - « Manger et boire » dans le détail de chaque séance et « À emporter » sur l'accueil dès 1 h 15 (`src/domain/nutrition.ts`) : règles fixes selon durée et intensité, sans poids ni calories ;
  - les deux guides complets sont en bas de Plan › Séances types. Non vérifié : relecture par un préparateur physique et un diététicien.
- **Le coach apprend (6.5.0, branche `coach-apprend`, à valider sur le téléphone)**, contrôlé par `src/tests/learn.test.ts`, `strengthProgress.test.ts` et `tests-e2e/coach-apprend.cjs` :
  - Coach › « Ton point d'étape » (`CheckpointPanel.tsx`, règles dans `src/domain/learn.ts`), résumé en une ligne sur l'accueil : temps de la prochaine course à pied en fourchette, repères mesurés (allure facile, montée, seuil, VMA), une priorité, bilan de la semaine ;
  - repères acceptés : allures et FC des séances, durées et distances du prochain programme. Un point toutes les 4 semaines ; 3 sorties comparables avec FC au moins ;
  - priorité : remplace une séance facile, même durée, réversible ; jamais si la forme est basse ou en affûtage ;
  - renforcement : répétitions et charge notées par exercice (`sets` de la séance), objectif suivant calculé (`strengthProgress.ts`) ;
  - FC cible des séances calculée avec la FC de repos, comme les zones de l'analyse (avant : % de la FC max seule) ;
  - une proposition « ne rien changer » n'attend plus de réponse.
  Non vérifié : vraies sorties et vraies courses (seuils de `LEARN` à ajuster), vélo et ski non couverts.
- **Séance faite sans montre (6.6.2, branche `seance-sans-montre`)** : une séance passée sans sortie reçue déclenche la question sur l’accueil (`MissedCard`). « Oui, sans montre » ouvre la saisie du Journal déjà remplie (durée, effort ressenti), l’ajoute et valide la séance ; « Non » replace, oublie ou allège selon `planRecalibrate`. Contrôlé par `tests-e2e/sans-montre.cjs`.
- **Nom : « ALTYO » partout (6.6.1, branche `nom-altyo`)** : icône Android, titre, en-tête, sans « v6 ». Identifiant `com.altyo.outdoor` inchangé, la mise à jour garde les données ; la version complète reste dans Moi › Réglages.
- **La carte au centre (6.6.0, branche `carte-au-centre`, à valider sur le téléphone)**, contrôlé par `tests-e2e/carte-centre.cjs` et `src/tests/{routePick,climbHistory,usefulPoints,outingCurves}.test.ts` :
  - accueil : un parcours ou une sortie de l'utilisateur qui colle à la séance (`src/lib/routePick.ts`), sur une carte fixe, et « Démarrer avec le guidage » (guidage et enregistrement ensemble, `recordingBridge.askGuide`). Rien quand le conseil est de lever le pied, ni à ski ;
  - fiche d'une sortie (`OutingMap.tsx`, remplace le dessin `TrackHero`) : trace sur la carte, colorée par le cœur ou la pente ; allure ramenée au plat, battements et altitude avec la cible de la séance ; le doigt sur les courbes déplace le point de la carte ;
  - Carte › Mes traces › Montées (`ClimbsView.tsx`, `climbHistory.ts`) : montées refaites, tous les passages ;
  - fiche d'un parcours › Eau, refuges et abris (`UsefulPoints.tsx`, `usefulPoints.ts`) : OpenStreetMap sur demande, date de chaque fiche, gardés hors ligne, annoncés pendant le guidage ;
  - corrigé : la mention « © IGN » manquait sur les cartes d'`AltyoMapCanvas`.
  Déjà faits avant ce lot : légende des pentes par classe, mode plein soleil. Non vérifié : vraies tuiles, vrai serveur Overpass, vrai GPS.
- **ALTYO v6 : templates (branche `v6`, à valider sur le téléphone)**, d'après le canevas « ALTYO – 10 templates complets », contrôlés par `tests-e2e/templates-v6.cjs` :
  - 10 templates (`src/lib/templates.ts`, `src/themes/*.json`) et 15 écrans à présentations multiples (`src/features/templates/`) ; aucun calcul dans les présentations ;
  - sélecteur avec aperçu (`AppearancePanel.tsx`, `PreviewBar.tsx`) ; choix dans le profil, le compte en ligne (`altyo_extras`, réglage `blocks`) et la sauvegarde ;
  - Progrès et Statistiques : l'écran d'origine complet s'ouvre sous la nouvelle présentation.
  Écarts avec les maquettes : menus et tutoiement de l'appli conservés ; carte : chaleur en hexagones ou en lueur et parcours préférés (6.1.0), pente à venir par 500 m, temps par altitude et cercles par lieu (6.2.0) ; pas de consigne de virage (« À droite, 120 m »), de cartes découpées en montée / crête / descente, ni de filtre « Montées » ;
  ni palier à glisser ni « Bloc suivant ». Non vérifié : téléphone réel, vraies tuiles IGN, TalkBack, texte agrandi.

## Reste à faire (prompt « ALTYO premium »)

| Lot | Sujet | Déjà en place | Manque |
|---|---|---|---|
| 1 | Lisibilité et navigation | voir « Fait » | container queries (non nécessaires à ce jour : les grilles suivent la largeur de l'écran sans casser), vérification sur téléphone |
| 2 | Thèmes | 7 thèmes dont Nuit rouge automatique au coucher du soleil et Plein soleil | fichiers JSON, validation de contraste, filigranes topographiques, moteur en Web Worker |
| 3 | Coach explicable | charge, ACWR, forme, zones, ressenti, plan qui s'ajuste, IA qui reformule | conseil au format « conseil · pourquoi · alternative · sources datées · actions », météo et BERA, ressenti 1 à 10 + douleur, jeux de tests par scénario |
| 4 | Carte | fonds IGN/OSM, ombrage, pentes IGN, tuiles hors ligne avec quota | légende des pentes par classes, panneau glissant, taille et date des zones hors ligne, profil synchronisé avec la carte |
| 5 | Structure et qualité | Tailwind compilé, polices embarquées, clés côté serveur, IndexedDB, tests unitaires et e2e | découpage de `App.tsx`, file de synchro hors ligne, stockage sécurisé natif, mesure du bundle |

## Prochaine étape

Lot 5 (branche `lot5-qualite`) fait : file d'attente de synchro, clé Garmin au coffre-fort, budget de taille, dossiers domain/data/sync ; reste : découpage d'App.tsx en features, chiffrement du stockage local, 60 i/s carte à mesurer sur téléphone. Lot 4 (branche `lot4-carte`) fait : panneau glissant sur Mes traces avec profil synchronisé, légende des pentes, espace hors ligne utilisé, état des licences (2 risques à lever avant publication payante). Lot 3 (branche `lot3-coach`) fait : conseil du jour explicable, ressenti 1-10 + douleur, alerte dénivelé, jamais deux séances difficiles d'affilée, charge par ressenti sans FC, zones Karvonen, objectif sommet. À valider sur téléphone ; ensuite lot 4. Lot 2 (branche `lot2-themes`) fait : 5 thèmes au choix + Plein soleil, filigrane par thème, validation du contraste sur tous les thèmes. À valider sur téléphone. Avant : pousser la branche `lot1-lisibilite`, valider le lot 1 sur le téléphone, fusionner dans `main`, puis lot 2 (thèmes : 10 ou 17 concepts à trancher) ou lot 3 (ressenti à trancher).

## Fichiers clés

- `src/App.tsx` : état global et écrans.
- `src/lib/loadEngine.ts`, `coachingEngine.ts`, `sessionSteps.ts`, `feedbackAdjust.ts`, `homeSummary.ts` : calculs du coach.
- `src/lib/theme.ts`, `src/themes.css`, `src/index.css` : thèmes.
- `src/lib/cloudSync.ts`, `cloudServices.ts`, `supabase.ts` : synchronisation et appels serveur.
- `supabase/functions/_shared/gemini.ts`, `gemini-coach/index.ts` : IA.
- `.github/workflows/` : APK, fonctions, page de confidentialité.
