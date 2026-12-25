# Diagnostic des fonctions (étape 1)

Fait le 25/12/2026 sur la branche `diagnostic`, partie de `carto-ign-snap`. **Aucun code de l'appli n'a été modifié.**

Chaque fonction a été utilisée dans l'appli ouverte dans un navigateur, avec un compte rempli, un compte vide, la démo et un compte en ligne branché sur un faux serveur. Le GPS, la météo, les sommets et les tuiles de carte étaient simulés. Données inventées seulement.

États : **marche** (testé, résultat contrôlé) · **cassée** (défaut reproduit) · **en partie** (marche avec un défaut) · **non vérifiable ici**.

## Défauts trouvés

### Bloquants : donnée fausse, perte de données ou risque en montagne

| N° | Fonction | Attendu | Obtenu | Où |
|---|---|---|---|---|
| B1 | Carte hors ligne, réseau coupé | La carte autour du parcours, environ 1 km de chaque côté | Aux zooms 11 à 14, seules les tuiles que le tracé traverse sont gardées. Quand le tracé longe un bord de tuile, la moitié de l'écran est vide contre lui. Le message dit « enregistre la zone » alors qu'elle l'est | `planTiles`, `offlineTiles.ts:32` (`r = z >= 15 ? 1 : 0`) |
| B2 | Import d'un GPX sans heures (parcours exporté, tracé dessiné) | Durée et allure « indisponibles » | Durée inventée à 5:30 /km, puis affichée dans « Faits mesurés » et comptée dans la charge. 6,72 km donnent « 36 min, 5:30 /km » | `gpxParser.ts:163` (`splitDist * 330`) |
| B3 | Avancement des objectifs | Seules les sorties faites après la création et avant l'échéance comptent | Trois sorties de mars à mai 2024 terminent deux objectifs de décembre 2026. Un objectif terminé ne revient jamais en arrière. Un objectif de course « 42 km » avance avec le cumul des sorties | `applyActivitiesToGoals`, `cloudSync.ts:247` |
| B4 | Compte en ligne, second téléphone | « Une copie est conservée » (page de confidentialité) | Seuls le profil, les sorties et les séances partent. Objectif et bien-être ne reviennent pas sur le second téléphone. Dans le code, rien n'envoie non plus les programmes, parcours, points, matériel et mémoire du coach. La consigne de la séance est remplacée par son titre | `cloudSync.ts` : `altyo_goals` est lu, jamais écrit |
| B5 | Bouton Retour d'Android | Ferme la fenêtre ou revient en arrière | Rien (constat tiré du code, à confirmer sur le téléphone) | aucun écouteur `backButton` |
| B6 | Nom long sans espace | Le nom se replie | La page s'élargit et la barre du bas sort de l'écran | `AUDIT_UI.md`, point 2 |

### Gênants

| N° | Fonction | Attendu | Obtenu | Où |
|---|---|---|---|---|
| G1 | Programme créé entre minuit et 1 h (2 h en été) | Séances les mardis, jeudis, samedis choisis | Tout est décalé d'un jour : lundis, mercredis, vendredis, et la première séance est la veille. Correct à 10 h. Même cause pour la date des points marqués, des cartes hors ligne, de la mémoire du coach, des parcours et du nom de la sauvegarde | `coachingEngine.ts:63 et 97` ; `toISOString().slice(0, 10)` ailleurs |
| G2 | Sport d'un GPX importé | Celui du fichier | Toujours le sport principal : une course à pied devient un trail. Le TCX passe par le même chemin (lu dans le code). Le FIT est correct | `App.tsx:503`, `gpxParser.ts` |
| G3 | Séance saisie à la main | Rien d'autre que ce que tu saisis | D− copié du D+, altitudes à 0, « +0 m » sans dénivelé saisi, source « demo ». Le message annonce une analyse du coach qui n'a pas lieu | `ManualActivityDialog.tsx:46-53`, `App.tsx:812` |
| G4 | Supprimer une sortie, une séance prévue ou un programme | Possible | Aucun bouton ni aucun code pour le faire. Une erreur d'import ou de saisie est définitive | absent |
| G5 | Suppressions immédiates | Confirmation | Six boutons effacent sans demander | `AUDIT_UI.md`, point 3 |
| G6 | Fiche d'un parcours, durée | Une durée | Deux durées différentes côte à côte : « 2 h 59 » et « 152 min » | `NavigationView`, `RacePlanCockpitPanel` |
| G7 | Fiche d'un parcours, « Synchroniser », avec un compte local | Un message clair, ou pas de bouton | « Cannot read properties of null (reading 'from') » | `racePlanRepository.ts:93` |
| G8 | Journal bien-être complet | Seulement ce que tu déclares | Qualité du sommeil 4, courbatures 2, hydratation 2,2 L et stress 2 sont enregistrés sans que tu y touches, et servent d'état déclaré | `WellnessForm.tsx:11` |
| G9 | Nouveau programme | Choix : remplacer ou ajouter | Les séances prévues de l'ancien programme restent et s'ajoutent aux nouvelles, sans avertissement | `App.tsx:830` |
| G10 | Allure par kilomètre | 5:25 /km | « 5.42 min/km » | `ActivitySheet.tsx:95-96` |
| G11 | Trace sans altitude | Dénivelé « indisponible » | « +0 m » | `ActivitySheet.tsx:54` |
| G12 | Messages d'erreur | En français, avec quoi faire | « Invalid login credentials », « Failed to fetch », « Edge Function returned a non-2xx status code » | `AuthGate`, `ConditionsCard`, `cloudServices.ts:183` |

### Mineurs

| N° | Constat | Où |
|---|---|---|
| M1 | « 1 h 60 » pour 7 190 s | `routePlanner.ts:113`, même calcul dans `weeklySummary.ts:45` |
| M2 | Point au lieu de la virgule : « 9.4 km/h », « 0.64 km », « 7.5 h », « 15.2 km » | plusieurs écrans |
| M3 | Dates techniques : « 2026-12-05 » dans Temps, « 2026-12-24 » dans Hors ligne, « 2026-12-04 » dans l'analyse | plusieurs écrans |
| M4 | « Rejoins le parcours vers le ouest » | `NavigationView.tsx:570` |
| M5 | Pourcentages sans portée : « +2 824 % », « en hausse de 2224 % » quand la période d'avant est presque vide | Statistiques, Progrès |
| M6 | Boutons de zoom annoncés en anglais (« Zoom in ») | cartes |
| M7 | Image de partage 9:16 en 1080 × 1918 au lieu de 1920 | `ShareCardModal` |
| M8 | « connexion internet.. Rien n'a été effacé » (deux points) | suppression du compte |

### Suite donnée

Corrigés sur la branche `corrections-bloquants`, un commit et un test chacun : B1 à B6, et G1 pour le programme. B5 reste à confirmer sur le téléphone, B4 demande d'exécuter la migration `20261225_altyo_v443_extras.sql`.

Trouvés pendant les corrections, non corrigés :

| N° | Constat | Où |
|---|---|---|
| G13 | Calories estimées à 62 kcal par km, affichées sous « Données de la montre » même sans montre | `gpxParser.ts` (`calories`) |
| G14 | Un fichier sans heures est daté du jour de l'import et compte dans les kilomètres de la semaine et les objectifs | `gpxParser.ts` (`date`) |

G6 et G7 sont réglés sur la branche `doublons` (Plan de course retiré).

Corrigés ensuite sur la branche `donnees-justes` :

- **G1** : jour local partout. L'empreinte d'une sortie garde le jour universel, pour ne pas créer de doublon en ligne. Une sortie déjà enregistrée au mauvais jour (partie entre minuit et 1 h, 2 h en été) garde sa date.
- **G8** : le journal bien-être n'enregistre que les champs remplis, et reprend la saisie de l'accueil au lieu de l'écraser. Les anciennes saisies ne sont pas retouchées : rien ne distingue une valeur choisie d'une valeur proposée.
- **G13** : calories de la montre ou rien. Les anciennes calories calculées sont reconnues à leur formule et masquées, pas effacées.
- **G14** : un fichier sans date demande le jour de la sortie, ou devient un parcours à suivre. Les sorties déjà datées du jour de l'import sont listées dans le Journal. Dans une archive `.zip`, ces fichiers sont laissés de côté et comptés.

Corrigés ensuite sur la branche `suppressions` :

- **G2** : le sport est lu dans le GPX (`trk > type`) ou le TCX (`Activity Sport`) ; s'il manque ou n'est pas reconnu, sport principal du profil. Les sorties déjà importées ne changent pas.
- **G4** : supprimer une sortie (sa fiche), une séance prévue (Agenda), un programme (Plan › Programme › Mes programmes). Une sortie supprimée ne revient ni par le compte en ligne ni par la montre ; un import à la main la ramène.
- **G5** : confirmation avant chaque suppression.
- **G9** : s'il reste des séances à venir, un nouveau programme demande de remplacer l'ancien ou de garder les deux.

Corrigés ensuite sur la branche `saisie-et-messages` (plus aucun défaut gênant ouvert) :

- **G3** : une séance saisie à la main ne garde que la saisie. Plus de D− recopié ni d'heure de départ inventée (9 h) ; source « manual ». Les anciennes saisies ne sont pas modifiées, leur D− recopié n'est plus exporté.
- **G11** : altitude inconnue = « indisponible » ou « — » dans la fiche, l'accueil, les cartes, les images, l'export CSV et les faits envoyés au coach. Un trou d'altitude dans une trace n'ajoute plus de montée. Un « 0 » de D+ saisi à la main est affiché comme inconnu.
- **G12** : tous les messages d'erreur passent par `errorText` : cause et quoi faire, en français. Un texte anglais inconnu reste visible comme « détail technique ».

Défauts mineurs, réglés sur la branche `defauts-mineurs` : M1 et M8 l'étaient déjà (branches `doublons` et `saisie-et-messages`). M2 : dernier point décimal retiré (effet d'entraînement). M3 : dates en clair partout, « 5 déc. 2026 ». M4 : « vers l'ouest ». M5 : pas de pourcentage au-delà du triple, la période d'avant est alors presque vide. M6 : boutons des cartes annoncés en français. M7 : image de partage en 1080 × 1920 et 1080 × 1350 exacts, vérifié sur les fichiers enregistrés.

## Fonctions testées

| Écran | Fonction | État |
|---|---|---|
| Compte | Créer un compte local, consentement, refus, mauvais mot de passe, déconnexion | marche |
| Compte | Mode démo isolé | marche |
| Compte | Connexion en ligne (faux serveur) | marche (G12 corrigé) |
| Compte | Suppression : échec du serveur, puis succès | marche, rien n'est effacé en cas d'échec |
| Compte | Compte en ligne : envoi, panne, reprise au retour du réseau | marche pour sorties, séances et profil (B4) |
| Compte | Retrouver ses données sur un second téléphone | **cassée** (B4) |
| Aujourd'hui | Ta semaine, prochaine séance, raccourcis | marche |
| Aujourd'hui | Conseil : ajouter au plan, pourquoi, pas aujourd'hui, réafficher | marche |
| Aujourd'hui | Valider avec note, douleur et avis ; appliquer la proposition | marche (séance suivante de 60 à 50 min) |
| Aujourd'hui | Bien-être rapide | marche |
| Aujourd'hui | Conditions du jour, serveur en panne | marche (G12 corrigé) |
| Aujourd'hui | Accueil d'un template | marche |
| Plan | Calendrier semaine, mois, année | marche |
| Plan | Export .ics | marche (fichier relu, 49 événements) |
| Plan | Recaler mon plan | marche |
| Plan | Créer un programme sur des créneaux | oui (G1 et G9 corrigés) |
| Plan | Aperçu : avancer, reculer, retirer, valider | marche |
| Plan | Séance type ajoutée au lendemain | marche |
| Plan | Calculateurs VMA, seuil, FTP | marche (16,5 km/h ; 5:00 /km ; 238 W) |
| Enregistrer | Démarrer, pause, reprise, perte du signal, fermeture forcée, terminer | marche |
| Enregistrer | GPS refusé | marche, message clair |
| Journal | Recherche, filtre, fiche | marche |
| Journal | Import FIT, ZIP Garmin, doublons, fichiers abîmés ou vides | marche |
| Journal | Import GPX | oui (B2, G2 et G11 corrigés) |
| Journal | Séance manuelle | oui (G3 corrigé) |
| Journal | Changer le sport d'une sortie | marche |
| Journal | Image et vidéo 9:16 | marche (vidéo lisible, 720 × 1280) |
| Journal | Progrès, records, bilan partagé, statistiques, aides | marche (M5) |
| Journal | Supprimer une sortie | oui (ajouté, G4) |
| Carte | Import GPX, KML, GeoJSON, TCX, fichier abîmé ; refaire une sortie | marche |
| Carte | Planifier avec suivi des sentiers, ligne droite, panne | marche avec un faux serveur IGN |
| Carte | Navigation : avancement, hors tracé, point marqué, verrou, fin | marche (M4) |
| Carte | Télécharger, vérifier, supprimer une carte hors ligne ; zone visible | marche |
| Carte | Lire la carte sans réseau | **cassée** (B1) |
| Carte | Plan de course « Synchroniser », compte local | **cassée** (G7) |
| Carte | Maquette 3D, points remarquables | marche |
| Carte | Bilan, Replay 3D (lecture, vitesse, couleurs, point) | marche |
| Carte | Chaleur, Temps, filtres | marche (M3) |
| Carte | Partager la carte 3D | marche (M7) |
| Carte | Recherche d'un sommet, fiche, en faire un objectif | marche avec un faux serveur |
| Moi | Repères, valeurs absurdes refusées | marche |
| Moi | Matériel, usure, alerte sur l'accueil | marche |
| Moi | Créer un objectif, course cible depuis un GPX | marche |
| Moi | Avancement des objectifs | **cassée** (B3) |
| Moi | Sauvegarde et restauration (parcours et matériel compris), fichier abîmé | marche |
| Moi | 12 thèmes, suivre le téléphone | marche |
| Coach | Styles, mémoire, propositions | marche |
| Coach | Journal bien-être complet | en partie (G8) |
| Coach | Discussion Gemini : réponse, quota, fonction absente, panne | marche avec un faux serveur (G12 corrigé) |

Tests existants, relancés sur le même code : 33/33 contrôles de non-régression, 8/8 sur le tracé, et aucun échec sur stockage plein, GPS et données sûres.

## Non vérifiable ici

- Vraies tuiles et vrai itinéraire IGN, vraie météo, vrai bulletin avalanche.
- Vrai Gemini : l'analyse de séance n'a pas été validée, mon faux serveur ne rend pas la bonne forme de réponse.
- Garmin, Strava et Health Connect avec un vrai compte.
- Bouton Retour, rappels, GPS écran verrouillé, partage Android : il faut le téléphone.
- Fantôme du replay et phases de ski : mes traces inventées n'ont pas d'heures sur chaque point.
- Compilation Android.
