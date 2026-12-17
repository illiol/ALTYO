# ALTYO V3.0 — Cahier des charges

**Application Android de coaching sportif, cartographie 2D/3D et analyse d'entraînement**
*Go beyond yourself. Your journey. Your progress. Your limits.*

| | |
|---|---|
| **Version** | 3.0 — brouillon pour validation |
| **Date** | 15/12/2026 |
| **Remplace** | CDC V2.2 (consolidé) et correctif V2.3 |
| **S'appuie sur** | `ANALYSE_ALTYO.md` (audit du prototype HTML et du projet Android V2.2) |
| **Plateforme** | Android natif (Kotlin, Jetpack Compose) — `minSdk 26`, `compileSdk/targetSdk 36` |
| **Objectif n°1** | Une application **stable**, qui n'affiche **que des données réelles ou explicitement étiquetées**, avec cartographie et entraînement **avancés, personnalisables, ergonomiques et modernes** |

**Légende des exigences.** Priorité : **[M]** indispensable · **[S]** souhaitable · **[C]** optionnel. Version cible : **R1** (stable) · **R2** (coaching & 3D) · **R3** (écosystème). Chaque exigence porte un identifiant (`M1-03`) repris dans les tests d'acceptation (annexe G).

---

## Sommaire

1. Contexte, vision, objectifs
2. Périmètre, principes directeurs, utilisateurs
3. Exigences fonctionnelles (modules M0 à M17)
4. Interface, ergonomie, personnalisation
5. Exigences non fonctionnelles (mesurables)
6. Architecture technique cible
7. Licences, conditions et dépendances externes
8. Stratégie de qualité et de tests
9. Plan de livraison (lots, jalons, estimations)
10. Risques et mitigations
11. Décisions ouvertes
12. Annexes A à I

---

## 1. Contexte, vision, objectifs

### 1.1 Contexte
ALTYO est une application de coaching intelligent pour le trail, extensible au multisport et au ski de randonnée. Deux cahiers des charges (V2.2, V2.3), un prototype web et un projet Android initial existent. L'audit (cf. `ANALYSE_ALTYO.md`) montre que le projet Android actuel ne compile pas, n'implémente ni GPS réel, ni carte, ni persistance effective, ni IA, et que plusieurs règles de qualité des CDC sont violées par le code. Le présent document sert de **référence unique** pour une reprise structurée.

### 1.2 Vision
> Comprendre le **parcours**, le **relief**, les **capacités de l'athlète** et sa **récupération**, puis **comparer le prévu et le réalisé** pour adapter l'entraînement — dans une application fiable même sans réseau, sans montre, sans compte.

**Boucle de valeur (différenciateur)** :
1. importer le GPX de sa course ; 2. analyser montées, descentes, pentes ; 3. générer un plan calibré sur son niveau et ses disponibilités ; 4. trouver des segments d'entraînement adaptés ; 5. les visualiser en 2D/3D ; 6. enregistrer ou importer la sortie ; 7. analyser trace et physiologie ; 8. rejouer l'effort en 3D ; 9. comparer prévu / réalisé ; 10. adapter la suite **après validation de l'utilisateur**.

### 1.3 Objectifs mesurables
| ID | Objectif | Indicateur |
|---|---|---|
| OBJ-1 | Stabilité | ≥ 99,5 % de sessions sans crash ; 0 séance GPS perdue lors des tests terrain (cf. §5.1) |
| OBJ-2 | Vérité des données | 0 donnée affichée comme mesurée sans source ; test automatique « installation vierge = aucune donnée » |
| OBJ-3 | Cartographie | Carte 2D hors-ligne fiable (R1) ; relief 3D et replay synchronisé (R2) |
| OBJ-4 | Entraînement | Plan calibré sur un GPX de course, adaptable avec validation, versionné, réversible (R1/R2) |
| OBJ-5 | Ergonomie | Enregistrement utilisable à une main, avec gants, en plein soleil ; 4 thèmes + couleurs dynamiques ; personnalisation des tableaux de bord et champs |
| OBJ-6 | Souveraineté utilisateur | Fonctionnement 100 % local ; export et suppression totale des données |

---

## 2. Périmètre, principes directeurs, utilisateurs

### 2.1 Dans le périmètre
Android natif ; **sports de la R1 : trail et running** (décision du 15/12/2026) ; **R3 : renforcement structuré, vélo, natation, triathlon, ski de randonnée** ; en R1, tout autre sport reste **enregistrable et importable comme « activité générique »** (M2-13) ; enregistrement GPS ; import/export GPX/TCX/FIT ; analyse topographique et de charge ; plans et calendrier ; cartographie 2D/3D hors-ligne ; coach conversationnel ; connecteurs réellement accessibles ; médias 9:16.

### 2.2 Hors périmètre (explicite)
iOS (prévu plus tard via un moteur Kotlin pur réutilisable) ; Wear OS / application montre ; réseau social, classements, segments communautaires ; évaluation du risque avalanche ou de la sécurité d'un itinéraire ; diagnostic médical ; paiement et abonnements actifs ; synchronisation multi-appareils (R3, facultative).

### 2.3 Principes directeurs (opposables)
| # | Principe | Traduction vérifiable |
|---|---|---|
| P1 | **Stable avant riche** | Aucune fonctionnalité n'est ouverte à l'utilisateur tant que sa définition de « terminé » (§8.6) n'est pas remplie |
| P2 | **Aucune donnée fictive** | Types nullables pour toute mesure ; pas de valeur par défaut numérique pour une grandeur physiologique ou GPS ; données de démonstration isolées (§3.1 M0-08) |
| P3 | **Moteur déterministe ≠ IA** | Les calculs de charge, zones, dénivelé, validation des plans sont du code testé. L'IA reformule, explique et **propose** ; ses propositions sont validées par le moteur puis par l'utilisateur |
| P4 | **Offline-first** | GPS, historique, analyses, plans, cartes préchargées fonctionnent sans réseau |
| P5 | **Provenance partout** | Toute donnée porte source, horodatage, méthode, fiabilité (mesuré / importé / saisi / estimé / indisponible) |
| P6 | **Pas de promesse non tenue** | Un connecteur n'est « connecté » qu'avec un jeton valide et une première synchronisation réussie ; le hors-ligne n'est annoncé qu'après vérification d'affichage réel |
| P7 | **Vie privée par conception** | Permissions minimales, consentements granulaires, minimisation vers l'IA, export/suppression |
| P8 | **Personnalisable** | Seuils, zones, champs, thèmes, unités, ton du coach : réglables, persistés, réversibles |
| P9 | **Sécurité sportive** | Pas de diagnostic, règles de prudence (douleur), pas de validation d'itinéraire (ski de rando, haute montagne) |

### 2.4 Utilisateurs types
| Persona | Besoin principal | Modules clés |
|---|---|---|
| **Léa**, 38 ans, trailer, prépare un 45 km / 2 500 m D+ | Plan calibré sur le GPX de sa course, segments de côtes à 15 %, estimation des passages | M3, M5, M6-M8, M9 |
| **Marc**, 45 ans, reprise, **sans montre** | Enregistrer avec le téléphone, comprendre sa charge, rester prudent | M1, M4, M5 |
| **Julien**, 33 ans, ski de randonnée | Phases montée/descente/transition, vitesse verticale, trace sur carte hors-ligne | M1, M3, M6, M12 |
| **Sophie**, 29 ans, triathlète, montre Garmin | Importer FIT, charge par discipline, export de séances | M2, M4, M11, M12 |

*Hypothèse de travail :* le développeur n'est pas nécessairement un ingénieur Android confirmé (V2.3 §1). Chaque lot livre donc commandes Windows exactes, fichiers concernés et résultats attendus.

---

## 3. Exigences fonctionnelles

### 3.1 M0 — Socle, profil et paramètres *(R1)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M0-01 | Onboarding en ≤ 4 écrans : sports, objectif (facultatif), unités, thème. Aucun compte requis | M | R1 | Premier lancement → écran d'accueil vide utilisable en < 60 s, sans réseau |
| M0-02 | **Profil sportif** : âge/date de naissance, sexe (facultatif, sert au TRIMP), niveau, expérience, disciplines, volume et D+ habituels, disponibilités, matériel, préférences, FC max/repos, zones FC/allure/puissance | M | R1 | Chaque champ peut rester « non renseigné » ; la liste des données manquantes est affichée, jamais remplacée |
| M0-03 | Zones : saisie manuelle, **import** (fichier) ou **estimation proposée** (jamais appliquée sans validation) | M | R1 | L'estimation affiche méthode, données d'entrée, fiabilité |
| M0-04 | Paramètres persistés (DataStore) : thème, taille de texte, unités (km/mi, m/ft, allure/vitesse), seuils de pente, mode économie d'énergie | M | R1 | Relancer l'application restaure l'état exact |
| M0-05 | Langues FR (défaut) et EN ; aucune chaîne en dur | M | R1 | Lint « HardcodedText » = 0 |
| M0-06 | Permissions **au moment du besoin** avec écran d'explication, refus géré partout | M | R1 | Refuser une permission ne bloque que la fonction concernée (test AT-24) |
| M0-07 | Écran « État du système » : permissions, optimisation batterie, stockage, versions, journal exportable | S | R1 | Export ZIP des journaux sans donnée personnelle |
| M0-08 | **Mode démonstration** : jeu d'essai réaliste dans une base **séparée**, bandeau permanent « Données de démonstration », bouton de suppression | M | R1 | Installation vierge = 0 activité ; désactiver la démo supprime toutes ses données (test AT-02) |
| M0-10 | **Distribution privée par APK signé** (phase actuelle : le porteur et ses proches, ≤ 20 appareils) : APK de release signé avec une clé **persistante** (fichier de clé hors dépôt, sauvegardé en 2 endroits ; sa perte interdit toute mise à jour) ; `applicationId` constant ; `versionCode` strictement croissant ; version et date de build affichées dans « À propos » ; installation par « sources inconnues » documentée ; **aucune dépendance à Google Play pour fonctionner** | M | R1 | Un APK installé sur 3 téléphones se met à jour **par-dessus** la version précédente sans perte de données (AT-26) |
| M0-09 | Sauvegarde/restauration locale chiffrée (fichier) et **export complet** (JSON + GPX/FIT originaux) | S | R1 | Restauration sur un autre téléphone sans perte (comparaison de sommes de contrôle) |

### 3.2 M1 — Enregistrement GPS d'activité *(R1 — module le plus critique)*

**Objectif :** ne jamais perdre une sortie, même écran éteint pendant plusieurs heures, application tuée ou téléphone redémarré.

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M1-01 | **Service de premier plan** de type `location` ; démarrage uniquement depuis l'interface après obtention de la localisation précise ; notification persistante avec temps, distance, boutons Pause/Reprendre/Stop | M | R1 | Enregistrement actif écran éteint 3 h sur 3 appareils de référence |
| M1-02 | **Machine à états** : `IDLE → ARMING (attente de fix) → RECORDING ⇄ PAUSED (manuel/auto) → FINISHED`, plus `RECOVERABLE` pour une séance interrompue | M | R1 | Transitions couvertes par tests unitaires ; aucun état impossible |
| M1-03 | **Écriture durable** : chaque point entre dans une file puis dans Room (mode WAL) par lots ≤ 2 s ; compteur de séance et `lastPointAt` mis à jour à chaque lot | M | R1 | Kill du processus pendant l'enregistrement → au plus **2 s** de points perdus (AT-03) |
| M1-04 | **Reprise après interruption** : au lancement, détecter toute séance `RECORDING` orpheline ; proposer *Reprendre / Enregistrer telle quelle / Supprimer* ; ne rien supprimer sans choix | M | R1 | Redémarrage du téléphone puis ouverture de l'application → séance récupérée (AT-04) |
| M1-05 | **Points bruts conservés intégralement** (lat, lon, altitude, précision horizontale/verticale, vitesse, cap, horodatage UTC + horloge monotone, fournisseur). Le filtrage produit des **drapeaux**, jamais des suppressions | M | R1 | Comptage points bruts = points reçus |
| M1-06 | **Filtrage des points aberrants** (calcul dérivé) : précision > seuil (défaut 50 m, réglable), vitesse impossible pour le sport, saut de position. Raison stockée | M | R1 | Trace 1 Hz immobile → 0 m de distance ajoutée (AT-05) |
| M1-07 | Gestion **pause manuelle et automatique** (seuil par sport, désactivée par défaut en trail/ski de rando) ; temps écoulé et temps en mouvement séparés | M | R1 | Pause 5 min → temps en mouvement inchangé |
| M1-08 | **Pertes de signal** : trou signalé et tracé en pointillé ; aucune interpolation silencieuse ; option « combler en ligne droite » **étiquetée estimée** | M | R1 | Tunnel de 2 min → trou visible, distance mesurée ≠ distance estimée |
| M1-09 | **Altitude** : stocker l'altitude GNSS **au-dessus du niveau moyen de la mer** (conversion par le modèle de géoïde ou `getMslAltitudeMeters()` sur Android 14+ ; l'altitude brute d'Android est par rapport à l'**ellipsoïde WGS84**, jusqu'à ~50 m d'écart en France) ; stocker la pression si capteur présent | M | R1 | Écart d'altitude au point de départ connu < 15 m (hors fix dégradé) |
| M1-10 | Modes d'échantillonnage : *Précision* (1 Hz), *Équilibré* (adaptatif 1–3 s), *Économie* (5 s) | S | R1 | Consommation relevée par mode (§5.2) |
| M1-11 | **Écran d'enregistrement** : 1 à 8 champs configurables par page, plusieurs pages, verrouillage tactile, gros boutons, haut contraste, arrêt par appui long | M | R1 | Utilisable avec gants (cible tactile ≥ 56 dp) |
| M1-12 | Séance **manuelle** (sans GPS) : durée, distance saisie ou estimée, RPE, sport ; distance étiquetée *saisie/estimée*, **jamais minimale artificielle** | M | R1 | Une activité de 3 min / 12 m reste de 12 m |
| M1-13 | Guide **autorisations constructeur** (optimisation batterie) : ouvrir l'écran système de dérogation, lien vers une aide ; ne pas requérir la permission de localisation en arrière-plan | M | R1 | Revue de conformité Play OK |
| M1-14 | Contrôle d'espace disque au démarrage (≥ 100 MB), alerte en cours si écriture impossible, tampon mémoire borné | M | R1 | Simulation disque plein → alerte, aucune corruption |
| M1-15 | Capteurs Bluetooth LE : FC (service 0x180D), vitesse/cadence (0x1816), puissance (0x1818) | S | R2 | Ceinture FC appairée, valeurs stockées par point avec source `BLE_HR` |
| M1-16 | Alertes sonores/vibration/TTS : tours, zone FC, écart de trace (> 30 m, réglable) | S | R2 | Configurables, désactivables |
| M1-17 | Sauvegarde automatique GPX dans le stockage privé à l'arrêt (filet de sécurité) | S | R1 | Fichier présent et valide |
| M1-18 | Reprise **sans GPS** (mode avion) : séance continue avec fix GNSS (GNSS n'exige pas de réseau) | M | R1 | AT-07 |
| M1-19 | Détection des **appareils sans services Google** : repli sur `LocationManager` | C | R2 | — |

### 3.3 M2 — Import, export, historique des activités *(R1)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M2-01 | Import **GPX 1.1** (trk, rte, wpt, extensions FC/cadence/température) en **flux** (pas de regex), validation, rapport d'erreurs lisible | M | R1 | GPX de 10 Mo (~100 000 points) importé en < 5 s sans dépassement mémoire |
| M2-02 | Import **TCX** | M | R1 | Jeu de fichiers de référence |
| M2-03 | Import **FIT** (SDK Garmin, licence à vérifier §7) : records, laps, sessions, appareil, sport | M | R1 | Fichiers Garmin/COROS/Suunto de référence |
| M2-04 | Sélection par le sélecteur de fichiers système et **« Ouvrir avec ALTYO »** pour `.gpx/.tcx/.fit` | M | R1 | Intent filters testés depuis le gestionnaire de fichiers |
| M2-05 | **Détection de doublons** : même sport, début à ±120 s, distance à ±3 %, emprise ≥ 90 % ; fusion proposée, **jamais automatique** ; sources conservées | M | R1 | AT-11 |
| M2-06 | **Conservation de l'original** : fichier source et hash stockés ; traces corrigées séparées | M | R1 | Ré-export = octets identiques |
| M2-07 | **Export** GPX 1.1, TCX et FIT d'une activité ou d'un parcours, via le partage Android | M | R1 | Fichier ré-importé donne les mêmes totaux (± tolérance documentée) |
| M2-08 | Distinction **distance mesurée / estimée / importée / calculée** sur chaque activité | M | R1 | Champ `distanceKind` obligatoire |
| M2-09 | Historique : liste, filtres (sport, date, source), recherche, tri, suppression avec confirmation | M | R1 | — |
| M2-10 | Nettoyage des aberrations proposé (avec aperçu avant/après), annulable | S | R1 | Annulation restitue l'état précédent |
| M2-11 | Recalage altimétrique par MNT **facultatif** : altitude enregistrée + altitude corrigée + méthode + source conservées ; jamais d'écrasement silencieux ; **recalculable** | M | R1 | AT-12 |
| M2-12 | Import par lot (dossier) | S | R2 | 100 fichiers sans blocage de l'interface |
| M2-13 | **Activité générique** : tout sport hors trail/running (vélo, ski de rando, natation, renforcement…) peut être enregistré (M1) ou importé avec distance, durée, D+/D−, FC, trace et carte ; **aucune analyse spécifique** (pas de GAP, pas de détection de phases, pas de charge propre au sport) ; la charge sRPE/TRIMP reste calculable ; étiquette « analyse spécifique à venir » | M | R1 | Import d'un FIT de vélo et d'un GPX de ski de rando : affichés et exportables, sans métrique inventée |

### 3.4 M3 — Analyse topographique et dénivelé *(R1)*

Algorithmes en annexe B (B.1 à B.6, B.12).

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M3-01 | Pipeline d'altitude **documenté et versionné** : sélection de source, rejet de valeurs aberrantes, lissage, D+/D− par **hystérésis** ; identifiant de méthode stocké (`HYST_3M_V1`) | M | R1 | Trace bruitée à D+ connu : écart ≤ 5 % (AT-13) |
| M3-02 | Jamais de D+ déduit de la distance (« D+ = distance × k ») | M | R1 | Revue de code |
| M3-03 | Indicateurs de parcours : distance, D+, D−, altitude min/moy/max, pente moyenne et maximale, profil complet | M | R1 | Valeurs recalculables à l'identique |
| M3-04 | **Répartition des pentes** en classes **configurables** (défaut 10 / 20 / 30 %), par sport, persistées ; non présentées comme seuils universels | M | R1 | Changement de seuil → recalcul < 1 s |
| M3-05 | **Segmentation** en montées, descentes, portions plates ; chaque montée : longueur, D+, pente moyenne/max, difficulté | M | R1 | Paramètres de détection réglables |
| M3-06 | **Vitesse ascensionnelle (VAM)** par montée | M | R1 | Vecteur de test |
| M3-07 | **VAP/GAP** (Minetti) uniquement sur segments de **course** ; segments de marche signalés, non convertis | M | R1 | Vecteurs de test (annexe B.5) |
| M3-08 | **Technicité du terrain** : estimée à partir de tags OSM (surface, `sac_scale`, `trail_visibility`) **lorsqu'ils existent**, sinon « inconnue » ; jamais déduite du seul GPX | S | R2 | Mention de la source et de la date |
| M3-09 | **Points clés** : sommets, cols, ravitaillements, refuges, points d'eau, barrières horaires, départ/arrivée ; saisis, importés (waypoints GPX) ou issus d'une source nommée ; **provenance et date affichées** | M | R1 | POI sans source = non affiché |
| M3-10 | **Temps de passage estimés** selon un modèle paramétré par l'athlète, avec **fourchette** (optimiste / attendu / prudent) ; absent si l'allure de référence est inconnue | M | R1 | AT-14 |
| M3-11 | Comparaison de parcours similaires ; records personnels par distance/segment | S | R2 | — |
| M3-12 | Recalcul de toutes les activités lorsqu'une méthode change (version de calcul) | S | R1 | Les anciennes valeurs restent consultables |

### 3.5 M4 — Charge, récupération, performance *(R1)*

Formules et vecteurs de test : annexe B.7 à B.10.

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M4-01 | **Charge sRPE** (durée × RPE CR10) | M | R1 | `90 min × 7 = 630 UA` |
| M4-02 | **TRIMP de Banister** avec coefficient selon le sexe déclaré ; absent si FC repos/max/moyenne inconnues | M | R1 | `60 min, FC 150/50/190 → 108,1 (H)` |
| M4-03 | Charge à la puissance (NP, IF, TSS) pour le vélo | S | R3 | — |
| M4-04 | **Charge hebdomadaire/mensuelle**, volume, D+, répartition des intensités | M | R1 | Agrégation **par date** (jamais par index) |
| M4-05 | **Monotonie et contrainte** (Foster) ; indéfinies si écart-type nul | M | R1 | `[300,0,450,0,600,0,150] → 0,953 / 1430` |
| M4-06 | **ACWR** glissant 7/28 jours (ou EWMA) ; **indisponible** avant 21 jours d'historique ; présenté comme indicateur, jamais comme prédicteur de blessure | M | R1 | Séries synthétiques à ratio connu |
| M4-07 | **Readiness en 3 niveaux** (Normal / Prudence / Récupération recommandée) avec **explication des signaux utilisés, de leur fraîcheur et des données manquantes** ; **« indisponible » si moins de 2 signaux indépendants récents** ; pas de score initial implicite | M | R1 | Profil vide → « indisponible » (AT-15) |
| M4-08 | Signaux : sommeil, VFC, FC repos, fatigue déclarée, charge récente, douleurs ; **lignes de base personnelles** (28 j) quand ≥ 14 valeurs | M | R1 | Écarts par rapport à la base affichés |
| M4-09 | **Règles de prudence douleur** (annexe B.10) appliquées avant toute proposition d'entraînement | M | R1 | Douleur ≥ 7/10 → aucune séance intense proposée (AT-16) |
| M4-10 | **Débrief post-séance** : difficulté (RPE), fatigue, plaisir, sensations, douleur (localisation, intensité, évolution), qualité, commentaire libre ; rattaché à la séance choisie | M | R1 | Charge calculée avec la **durée réelle** |
| M4-11 | **Prévu / réalisé** : distance, durée, D+, intensité, allure, FC, puissance, intervalles, objectifs, écarts **calculés** | M | R1 | Aucun texte d'écart codé en dur |
| M4-12 | Efficience FC/allure et dérive cardiaque en trail | S | R2 | — |
| M4-13 | Formules, hypothèses et **limites** consultables dans l'application | M | R1 | Écran « Méthodes de calcul » |
| M4-14 | Mention permanente « indicateur sportif, pas un diagnostic médical » | M | R1 | Présent sur chaque écran de readiness |

### 3.6 M5 — Plans d'entraînement, calendrier, séances *(R1 simple → R2 complet)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M5-01 | **Types de plans** : running, trail, distance précise, course avec GPX, reprise, progression, maintien, multisport (R3), préparation triathlon (R3) | M | R1/R3 | Générateur par paramètres, pas de gabarit figé par jour |
| M5-02 | **Moteur de plan déterministe** (annexe B.11) : phases (base, développement, spécifique, affûtage), progression **bornée et paramétrable** (pas de « +10 % universel »), semaines de décharge, espacement des séances intenses, plafonds de sortie longue | M | R1 | Tout plan généré passe le **validateur** (100 %) |
| M5-03 | **Calibrage sur course GPX** : caractéristiques du parcours (D+/km, part des pentes fortes, descente cumulée, altitude, technicité connue) → accents de travail (côtes, excentrique, appuis…) ; séances adaptées au niveau **réel** | M | R2 | Règles traçables par identifiant (`rationaleRuleIds`) |
| M5-04 | **Séances structurées** (échauffement, blocs, répétitions, récupération, retour au calme) avec cibles : allure, FC, puissance, **pente**, RPE, durée | M | R1 | Éditeur de séance avec aperçu graphique |
| M5-05 | **Calendrier** semaine/mois, glisser-déposer, disponibilités, semaines de repos, objectifs/courses | M | R1 | Déplacer une séance recalcule les contraintes |
| M5-06 | **Adaptation dynamique** (séances manquées, fatigue, douleur, RPE, FC, allures, charge, récupération, disponibilité, objectif) | M | R2 | Chaque déclencheur → proposition |
| M5-07 | **Proposition = différentiel** : situation initiale, modification, raisons, conséquences, limites, **avant/après** ; Accepter / Refuser / Modifier | M | R1 | Rien n'est appliqué sans action |
| M5-08 | **Régénération sans perte** : séances réalisées, activités liées, anciennes versions conservées ; seules les séances futures changent ; **retour arrière** fiable | M | R1 | AT-17 |
| M5-09 | Aucune amélioration automatique d'allure de référence sur simple case cochée ; évolution basée sur observations suffisantes et explicables | M | R2 | Règle de fiabilité (≥ N sorties comparables) |
| M5-10 | Export des séances structurées en **fichier FIT workout** (vérifier l'import par la montre cible avant d'annoncer la compatibilité) | S | R3 | Test sur ≥ 1 montre réelle par marque annoncée |
| M5-11 | Bibliothèque de séances (côtes, seuil, VMA, sortie longue, descente, renforcement, proprioception, mobilité) éditable | S | R2 | Séances de l'utilisateur sauvegardables |
| M5-12 | Bilan de fin de cycle (charge, respect du plan, progression, points à corriger) | S | R2 | Calculé, non rédigé en dur |

### 3.7 M6 — Cartographie 2D et hors-ligne *(R1)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M6-01 | Moteur : **MapLibre Native Android** (rendu vectoriel/raster, hors-ligne par paquets locaux) | M | R1 | Carte fluide sur appareils de référence |
| M6-02 | **Fonds** au choix, changeable à tout moment : vectoriel, topographique, satellite *(uniquement si la licence l'autorise)* ; attribution affichée | M | R1 | Chaque fond a une fiche de licence (§7) |
| M6-03 | Affichage de traces : activités passées, parcours, trace cible ; **colorisation selon la pente** ou une métrique (vitesse, FC, allure, altitude) | M | R1 | Légende cohérente avec les classes configurées |
| M6-04 | **Suivi de trace** (navigation) : position GPS, orientation, alerte de sortie de parcours | S | R1 | Alerte à > 30 m (réglable) |
| M6-05 | **Calque de pentes** sur le relief (classes configurables) | S | R2 | Non présenté comme évaluation de risque avalanche |
| M6-06 | **Exposition** : orientation des versants, ombrage, position du soleil à date/heure choisies (calcul astronomique local) | S | R2 | Heure modifiable, rendu mis à jour |
| M6-07 | POI avec **provenance + date** ; ajout manuel ; import GPX waypoints | M | R1 | — |
| M6-08 | **Régions hors-ligne** : sélection d'une emprise + niveaux de zoom + couches (fond, relief) ; **estimation de taille avant** ; téléchargement avec pause/reprise, progression, espace de stockage vérifié ; suppression | M | R1 | AT-18 : carte + trace + relief accessibles en mode avion |
| M6-09 | **Vérification post-téléchargement** : échantillon de tuiles lues localement avant de proclamer « disponible hors-ligne » | M | R1 | Statut « Vérifié » seulement après contrôle |
| M6-10 | Gestion des erreurs de chargement (tuile absente, quota, réseau) sans écran blanc | M | R1 | Remplacement par tuile « indisponible » |
| M6-11 | Mode 2D économe automatique si batterie faible ou température élevée | S | R2 | — |
| M6-12 | Dessin/édition d'un itinéraire (points, glisser, profil instantané) | S | R2 | Export GPX |

### 3.8 M7 — Relief 3D et replay *(R2 — conditionné par le spike 3D)*

**Critères d'acceptation du spike 3D (2 semaines, avant tout développement du module).** Sur une **trace réelle** ≥ 25 km / ≥ 1 500 m D+ et un MNT réel, sur **2 téléphones de référence** (milieu de gamme + entrée de gamme) :

| # | Critère | Seuil |
|---|---|---|
| S3D-1 | Relief fidèle au MNT (exagération réglable, comparaison visuelle avec une référence) | Pas d'artefact majeur |
| S3D-2 | Tracé **drapé** sur le relief sans traversée du sol | 100 % de la trace visible |
| S3D-3 | Caméra : zoom, inclinaison 0–85°, rotation 360°, suivi | Fonctionnel |
| S3D-4 | Fluidité en lecture | Médiane ≥ 30 FPS ; 5ᵉ centile ≥ 20 FPS |
| S3D-5 | Mémoire | < 600 Mo |
| S3D-6 | Hors-ligne (tuiles + MNT locaux) | Fonctionne en mode avion |
| S3D-7 | Premier rendu depuis le cache | < 3 s |
| S3D-8 | Chauffe/batterie sur 10 min de lecture | Mesurées et documentées |

**Décision** : *Go* MapLibre Native (option A) ; sinon *Go* vue 3D en WebView MapLibre GL JS (B) ; sinon rendu dédié (D). L'option commerciale (C) n'est retenue que sur décision explicite (coût).

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M7-01 | **Navigation 3D** : zoom, inclinaison, rotation 360°, relief, trace, position GPS, caméra dynamique | M | R2 | Critères S3D |
| M7-02 | **Profil altimétrique synchronisé** : déplacer le curseur déplace le point sur la carte ; **inversement**, toucher la carte affiche les valeurs | M | R2 | Latence < 100 ms |
| M7-03 | **Replay 3D** d'une activité : caméra suivant l'athlète, trace animée, vitesse x1…x32, pause, curseur | M | R2 | Lecture fluide et synchronisée |
| M7-04 | Courbes liées au replay : altitude, vitesse, allure, FC, puissance, cadence, VAM ; **trace colorisée** selon la métrique | M | R2 | Métrique absente → courbe masquée, pas de valeur de remplacement |
| M7-05 | **Débrief comparatif 3D** : parcours cible, séance prescrite, activité réelle, zones d'effort, métriques physiologiques superposés | S | R2 | — |
| M7-06 | **Dégradation contrôlée** : bascule automatique vers 2D inclinée/2D selon FPS mesurés, mémoire, batterie, température | M | R2 | AT-19 |
| M7-07 | Prévisualisation 3D d'un segment proposé par la synergie (M8) | M | R2 | — |

### 3.9 M8 — Synergie coaching ↔ cartographie *(R2 — fonctionnalité différenciante)*

Principe : à partir d'une séance prescrite (ex. 6 × 4 min à ≈ 15 %), proposer des **segments réels**, expliqués, validés par l'utilisateur.

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M8-01 | Conversion séance → **contraintes de terrain** (pente cible ± tolérance, longueur utile = durée × vitesse de montée attendue, retour de récupération) | M | R2 | Contraintes affichées et modifiables |
| M8-02 | **Source 1 — historique de l'athlète** : fenêtres de ses traces passées qui satisfont les contraintes (réel, hors-ligne, zéro API) | M | R2 | Segment issu d'une activité nommée |
| M8-03 | **Source 2 — bibliothèque de parcours importés** (GPX) | M | R2 | — |
| M8-04 | **Source 3 — réseau de sentiers OSM + MNT** d'une région préchargée (pentes calculées sur MNT, surface/`sac_scale` issus des tags) | S | R3 | Requiert un jeu de données régional prétraité |
| M8-05 | **Score expliqué** : écart de pente à la cible, régularité, longueur disponible, surface connue, distance d'accès, historique de pratique ; critères éliminatoires séparés ; **pas de pourcentage d'« adéquation » opaque** | M | R2 | Décomposition visible pour chaque proposition |
| M8-06 | Propositions multiples comparables ; aperçu 3D ; **choix et validation par l'utilisateur** ; liaison à la séance du calendrier | M | R2 | — |
| M8-07 | **Position GPS utilisée uniquement avec consentement** ; sinon centre de carte choisi | M | R2 | Consentement refusé → recherche manuelle fonctionnelle |
| M8-08 | Avertissement « accès, conditions et sécurité à vérifier sur le terrain » ; aucune garantie de sûreté | M | R2 | Présent sur chaque proposition |
| M8-09 | Autres exemples : sortie longue 25 km / 1 200 m D+, travail de descente, seuil sur terrain roulant, récupération peu accidentée | S | R2 | Gabarits de contraintes dans la bibliothèque |

### 3.10 M9 — Coach conversationnel *(R2)*

**Architecture** : interface de chat → orchestrateur local → **proxy sécurisé** → modèle de langage. Les **outils** (lecture du profil, des activités, de la charge, de la readiness, du plan, de la mémoire ; proposition de modification) s'exécutent **sur l'appareil** ; le modèle reçoit des résumés minimisés. Toute proposition est un objet structuré validé par le **validateur déterministe** avant affichage.

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M9-01 | Conversation libre contextualisée (analyser une sortie, progression, difficulté d'une séance, préparer un trail, adapter la semaine, séance de côtes, comparer deux sorties, objectif) | M | R2 | Jeu de 50 prompts de référence évalué |
| M9-02 | **Aucune clé API dans l'application** ; accès via proxy authentifié (quota par utilisateur, journalisation minimale) | M | R2 | Analyse statique de l'APK : 0 secret |
| M9-03 | **Ancrage numérique** : tout chiffre cité doit provenir d'un résultat d'outil ; contrôle automatique des réponses | S | R2 | Taux de chiffres non ancrés = 0 sur le jeu de référence |
| M9-04 | **Propositions** (modifier/déplacer/réorganiser/créer une séance, modifier un objectif, analyser une compétition, stratégie de course) → `CoachProposal` → validateur → écran avant/après → décision utilisateur | M | R2 | Proposition invalide jamais affichée comme applicable |
| M9-05 | **Mémoire sportive** : objectifs, historique, préférences, consignes, difficultés, sensations, blessures, disponibilités, résultats ; **consulter, corriger, désactiver, supprimer, exporter** ; le coach **propose** d'ajouter, l'utilisateur confirme | M | R2 | Écran « Mémoire du coach » complet |
| M9-06 | **Mode hors-ligne / service indisponible** : message clair ; GPS, historique, calculs, plans, cartes continuent. Suggestions locales **par règles**, étiquetées « Suggestion automatique (règles) », jamais présentées comme IA | M | R2 | Coupure du proxy → 0 régression ailleurs (AT-20) |
| M9-07 | **Garde-fous** : pas de diagnostic ; signaux d'alerte (douleur thoracique, malaise…) → arrêter et recommander un avis médical ; ski de rando/haute montagne → rappels de sécurité, aucune validation d'itinéraire | M | R2 | Jeu de prompts adverses |
| M9-08 | **Contenus importés = données** (titres d'activité, notes) jamais exécutés comme instructions | M | R2 | Test d'injection de prompt |
| M9-09 | **Confidentialité** : consentement dédié ; contexte minimisé (pas de coordonnées brutes, pas d'identité) ; fournisseur configuré sans rétention ni entraînement ; **données Strava exclues** | M | R2 | Revue du contenu des requêtes |
| M9-10 | Abstraction `LlmClient` ; ≥ 2 fournisseurs évalués sur le même jeu de référence avant choix | S | R2 | Rapport comparatif (qualité, latence, coût) |
| M9-11 | Latence : premier jeton < 3 s (réseau correct) ; délai maximal 30 s ; annulation | S | R2 | — |
| M9-12 | Graphiques et tableaux à la demande du coach (rendus par l'application) | C | R2 | — |

### 3.11 M10 — Matériel *(R3)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M10-01 | Chaussures, vélos, capteurs, montres, bâtons/skis/peaux, autres | S | R3 | CRUD |
| M10-02 | Affectation automatique par sport/équipement par défaut ; modifiable | S | R3 | — |
| M10-03 | Kilométrage, D+, durée d'usage cumulés **calculés depuis les activités** ; seuils d'alerte d'usure configurables | S | R3 | Alerte à X % du seuil |

### 3.12 M11 — Connecteurs et intégrations *(R2/R3 — voie « fichier » en R1)*

**États (typage obligatoire)** : `Planned · PendingAccess · Available · Authorizing · Connected(lastSyncAt) · Error(reason)`. L'interface **ne peut afficher « Connecté » que si `lastSyncAt != null`**.

| Plateforme | Voie réelle recommandée | Statut | Prio / Rel. |
|---|---|---|---|
| **Fichiers GPX/TCX/FIT** (toute montre) | Import par sélecteur / « Ouvrir avec » / dossier | Disponible | M / R1 |
| **Health Connect** (Android) | Lecture : sommeil, FC repos, VFC, séances d'exercice ; écriture : séances ALTYO | Disponible (permissions utilisateur) | M / R2 |
| **Strava** | OAuth2 PKCE ; import **des activités de l'utilisateur uniquement** ; aucun usage IA ; respect des quotas et de l'affichage | Disponible sous conditions (accord API) | S / R3 |
| **Garmin Connect** | API Activity/Training **réservée aux partenaires** ; **nouvelles demandes suspendues** : ne pas planifier dessus. Voie réelle : import FIT + Health Connect ; export FIT workout | `PendingAccess` | S / R3 |
| **COROS, Suunto** | API partenaire sur accord | `PendingAccess` | C / R3 |
| **Polar** | AccessLink à étudier (accès développeur) | `Planned` | C / R3 |
| **Fitbit, Amazfit** | Selon accès officiel ; Health Connect en attendant | `Planned` | C / R3 |

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| M11-01 | Architecture commune de connecteurs indépendants : authentification, import d'activités, import de métriques, synchronisation, export de parcours, export de séances | Interface `SportConnector` ; un connecteur en erreur n'affecte pas les autres |
| M11-02 | Jetons stockés **chiffrés** (Keystore) ; jamais en clair ni dans les journaux | Revue de sécurité |
| M11-03 | Synchronisation reprenable après coupure, arrêt, redémarrage, expiration de session | Tests de reprise |
| M11-04 | Déduplication entre sources (M2-05) ; chaque activité conserve sa **source** | AT-11 |
| M11-05 | Connecter / déconnecter / **révoquer et supprimer les jetons** depuis l'application | AT-21 |
| M11-06 | Strava **facultatif**, jamais requis à l'inscription ; connectable plus tard | — |

### 3.13 M12 — Multisport et **ski de randonnée** *(R3, lot 9)*

**Architecture** : chaque sport est un `SportProfile` (données, pas du code dispersé) : indicateurs, types de séances, règles de calcul, modèle de charge, objectifs, recommandations, contraintes. **Les règles d'un sport ne s'appliquent jamais automatiquement aux autres** (la charge de course n'est pas la charge de vélo ou de natation).

| ID | Exigence | Prio | Rel. |
|---|---|---|---|
| M12-01 | Catalogue : running et trail (R1, déjà livrés par M3-M5), puis vélo, natation, renforcement, triathlon, **ski de randonnée** (R3) ; ajout de sports sans refonte du moteur (`SportProfile` = données) ; le sport « générique » de M2-13 est promu en sport complet lot par lot | M | R1/R3 |
| M12-02 | Vélo : vitesse, puissance si dispo, cadence, D+, zones | S | R3 |
| M12-03 | Natation : distance, durée, allure, longueurs, fréquence de nage | S | R3 |
| M12-04 | Renforcement : exercices, séries, répétitions, charge, repos | S | R3 |
| M12-05 | Triathlon : gestion des disciplines, transitions, charge globale **et** par discipline | S | R3 |
| M12-06 | Indoor : FTMS / ERG (Bluetooth) | C | R3 |

**Ski de randonnée — module complet** :

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| SK-01 | Enregistrement GPS dédié (M1) + import GPX/FIT/TCX | M | R3 | — |
| SK-02 | **Détection automatique** des phases **montée / descente / transition / pause** (annexe B.13), **correction manuelle** si la détection est incertaine | M | R3 | Jeu de ≥ 20 traces réelles annotées : concordance ≥ 90 % du temps |
| SK-03 | Indicateurs : D+, D−, altitude min/max/moyenne, **vitesse verticale en montée (m/h)**, durée totale, **temps de montée / de descente / de transition**, pente moyenne et maximale par segment, profil | M | R3 | Vecteurs de test |
| SK-04 | Ne **jamais** considérer toute la durée comme du temps d'effort en montée | M | R3 | — |
| SK-05 | Charge spécifique (durée, dénivelé, intensité, ressenti) ; FC/puissance si disponibles | M | R3 | Modèle documenté |
| SK-06 | Séances : endurance en montée, intervalles en montée, montées longues, régularité, renforcement spécifique, résistance musculaire, travail de descente, sorties longues, récupération | M | R3 | Bibliothèque de séances |
| SK-07 | Historique, cartographie 2D/3D, comparaison de sorties, import d'itinéraires, préparation de sorties | M | R3 | — |
| SK-08 | Conditions (température, météo) **si disponibles et sourcées** | C | R3 | Source, date, zone de validité affichées ; données indisponibles signalées ; jamais extrapolées hors zone |
| SK-09 | **Sécurité** : l'application ne certifie jamais un itinéraire, ne présente pas une analyse de pente ou d'exposition comme évaluation du risque d'avalanche, n'incite jamais à poursuivre en cas de danger | M | R3 | Mention obligatoire sur les écrans carte, itinéraire et coach |

### 3.14 M13 — Médias et partage *(R3)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M13-01 | **Vidéo verticale 9:16** : replay 3D (ou 2D), trace, distance, durée, D+, vitesse moyenne, logo ALTYO, statistiques choisies | S | R3 | Fichier MP4 lisible sur les messageries courantes |
| M13-02 | **Image statique 9:16** (repli) | M | R3 | PNG généré |
| M13-03 | **Zone de confidentialité** : rayon autour du domicile/départ ; points masqués **effectivement** dans le média et dans les exports partagés ; option de rognage début/fin | M | R3 | Le point du domicile est absent du média (test automatique) |
| M13-04 | Export facultatif, aperçu avant partage, partage par la feuille Android | M | R3 | — |

### 3.15 M14 — Confidentialité, sécurité, conformité *(transverse, R1)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M14-01 | **Consentements granulaires** et révocables : localisation, santé (sommeil, VFC, douleurs), connecteurs, IA, télémétrie. Journal des consentements (`UserConsent`) | M | R1 | Révoquer coupe immédiatement la fonction |
| M14-02 | **Permissions minimales** : localisation précise au premier plan avec service ; **pas** de localisation en arrière-plan ; notifications (API 33+) demandées avec explication | M | R1 | Manifeste revu ; justification de chaque permission (annexe D) |
| M14-03 | `allowBackup="false"` (ou règles d'exclusion strictes) ; chiffrement des jetons et des exports de sauvegarde ; base chiffrée (SQLCipher) | M/C | R1 | Revue de sécurité |
| M14-04 | **Export des données** utilisateur (JSON + fichiers) et **suppression** locale totale, avec confirmation ; suppression de compte/données distantes **depuis l'application** si compte créé | M | R1/R3 | AT-22 |
| M14-05 | Données de santé : traitement conforme RGPD (catégorie particulière), base légale = consentement explicite ; politique de confidentialité ; **déclaration Data Safety** Google Play exacte | M | R1 | Documents prêts avant la bêta |
| M14-06 | Aucune clé secrète dans l'APK ; TLS ≥ 1.2 ; épinglage de certificat vers le proxy IA (recommandé) | M | R2 | Analyse statique |
| M14-07 | R8/ProGuard activés en release avec règles testées | M | R1 | Build release testé sur appareil |
| M14-08 | Téléchargement de dépendances et mises à jour de bibliothèques : vérifier les **compatibilités** (SDK, AGP, Kotlin, KSP) avant toute montée de version | M | R1 | Catalogue de versions + build CI |
| M14-09 | Télémétrie et rapports d'incident : **opt-in**, sans coordonnées ni données de santé | M | R1 | Désactivés par défaut |

### 3.16 M15 — Personnalisation *(R1 → R2)*

| ID | Exigence | Prio | Rel. | Critère d'acceptation |
|---|---|---|---|---|
| M15-01 | **Tableau de bord à widgets** : choisir, ordonner, redimensionner (charge, readiness, volume, prochaine séance, progression, alertes, conseils du coach) ; profils par sport | M | R1 | Configuration persistée |
| M15-02 | **Pages d'enregistrement** configurables : 1–8 champs par page, par sport, modèles enregistrables | M | R1 | — |
| M15-03 | **Seuils et zones** : pente, FC, allure, puissance, difficulté des montées, paramètres de détection | M | R1 | Remise aux valeurs par défaut possible |
| M15-04 | **Palette choisie par l'utilisateur** (pas imposée) : sélecteur avec aperçu en direct parmi les 4 thèmes (Alpine Tactical Dark, Glacier Minimal Light, Topo Carbon & Neon, Terrain High-Contrast), chacun en **variante « Prototype »** (identité du HTML) ou **« Android »** ; **couleurs dynamiques** (Material You) ; **couleur d'accent libre** parmi une liste de teintes ; mode automatique (jour/nuit). Thème par défaut : Alpine Tactical Dark. Choix persisté (M0-04) | M | R1 | Chaque combinaison proposée atteint le contraste AA (4,5:1 texte courant, 3:1 grands textes et composants) : un **garde-fou de contraste** refuse ou corrige automatiquement la couleur du texte sur l'accent ; test automatisé sur toutes les paires |
| M15-05 | Échelle de texte (jusqu'à 200 %) et densité | M | R1 | Aucun texte tronqué à 200 % |
| M15-06 | Unités, formats, premier jour de semaine | M | R1 | — |
| M15-07 | **Ton et verbosité du coach** (concis / détaillé, tutoiement/vouvoiement) | S | R2 | — |
| M15-08 | Notifications : types, heures calmes | S | R1 | — |
| M15-09 | Widget d'écran d'accueil (prochaine séance) et tuile rapide « Démarrer » | C | R3 | — |

### 3.17 M16 — Compte, synchronisation, backend *(R3, facultatif)*

| ID | Exigence | Prio | Rel. |
|---|---|---|---|
| M16-01 | Compte **facultatif** ; l'application reste pleinement utilisable sans | M | R3 |
| M16-02 | Synchronisation reprenable : identifiants uniques (UUID v7), horodatage, version, tombstones ; **activités brutes immuables**, conflits résolus par champ (dernier écrit gagne) sauf plans (fusion proposée) ; détection de doublons ; journal d'erreurs | M | R3 |
| M16-03 | API sécurisée ; PostgreSQL/PostGIS ; stockage des traces ; services indépendants (cartographie, calculs, IA) : **la panne du coach ne coupe ni le GPS ni l'historique** | S | R3 |
| M16-04 | Export et suppression côté serveur (droit à l'effacement) ; hébergement UE | M | R3 |

### 3.18 M17 — Modèle économique *(architecture seulement)*

| ID | Exigence | Prio | Rel. |
|---|---|---|---|
| M17-01 | **Toutes les fonctionnalités gratuites pendant la phase de test** ; aucun paywall | M | R1 |
| M17-02 | Couche de **droits (`Entitlement`)** prête pour un freemium futur (3D, replay, hors-ligne, coach selon coûts) mais **désactivée** par drapeau de configuration | S | R1 |
| M17-03 | Aucune restriction commerciale activée sans instruction explicite | M | R1 |

---

## 4. Interface, ergonomie, personnalisation

### 4.1 Principes
Moderne (Material 3, mouvement sobre), **lisible en extérieur** (contraste élevé, grandes cibles), **une réponse par écran** (« que faire aujourd'hui ? »), détails à la demande, états vides/chargement/erreur/hors-ligne/permission refusée **traités sur chaque écran**, aucune fonction non opérationnelle visible (P6).

### 4.2 Navigation proposée
Barre inférieure à **5 entrées** + bouton central d'action :

| Entrée | Contenu |
|---|---|
| **Accueil** | Carte « aujourd'hui » (séance du jour + readiness), tableau de bord à widgets, alertes utiles, dernières activités |
| **Plan** | Calendrier, séances, objectifs/courses, bibliothèque, adaptations proposées |
| **● Enregistrer** (central) | Choix du sport, GPS prêt, démarrage en un geste, reprise de séance orpheline |
| **Carte** | Carte 2D/3D, parcours, couches, régions hors-ligne, synergie, replay |
| **Moi** | Activités, analyses, records, matériel, connexions, profil, zones, réglages, confidentialité |

Le **coach** est accessible depuis toute page (bouton contextuel « Demander au coach » + carte sur l'Accueil) afin de ne pas consommer une entrée de barre. Les 8 espaces de la V2.2 sont conservés comme sections.

### 4.3 Écran d'enregistrement
Gros chiffres (temps, distance, allure/vitesse, D+, FC) ; pages à glissement latéral ; **verrouillage tactile** (appui long pour déverrouiller) ; boutons Pause/Tour/Stop ≥ 56 dp ; arrêt par appui long avec confirmation ; mini-carte et profil optionnels ; mode économie (écran sombre, rendu simplifié) ; retour d'information GPS (précision, satellites) ; thème haut contraste immédiat.

### 4.4 Design system
- **Jetons de design** : la palette n'est **pas figée par la marque, elle est choisie par l'utilisateur** (M15-04). Les deux jeux existants (prototype HTML, projet Android V2.2) sont conservés comme variantes. Corrections de contraste mesurées : texte blanc sur l'orange `#FF5A1F` = 3,12:1 → texte sombre `#0B0F17` (6,15:1) ; texte blanc sur le bleu Glacier `#0284C7` = 4,10:1 → bleu `#0369A1` (5,93:1). Variante « Prototype » : *Alpine Tactical Dark* (fond `#0B0F17`, accent `#FF5A1F`, secondaire `#00E5FF`), *Glacier Minimal Light* (`#F1F5F9`, accent `#0284C7`), *Topo Carbon & Neon* (`#09090B`, accent `#A3E635`), *Terrain High-Contrast* (`#000000`, accent `#FFE600`, échelle de texte ×1,07).
- Typographie : Inter (texte) + police à chiffres tabulaires pour les métriques ; rayons 12–16 dp ; ombres sobres.
- Composants réutilisables : carte métrique, sélecteur de zone, graphique de profil, curseur synchronisé, bandeau de provenance, puce d'état de connecteur, panneau « avant/après » de proposition.
- **Bandeau de provenance** sur toute donnée : icône mesuré/importé/saisi/estimé/indisponible.

### 4.5 Catalogue des écrans
Voir annexe E.

---

## 5. Exigences non fonctionnelles (mesurables)

> Les seuils sont des **cibles initiales à calibrer sur les appareils de référence** (annexe H) ; toute révision est tracée.

### 5.1 Stabilité
| ID | Exigence | Seuil |
|---|---|---|
| NF-01 | Sessions sans crash (bêta) | ≥ 99,5 % |
| NF-02 | ANR perçus | < 0,3 % des sessions |
| NF-03 | Perte de points GPS après arrêt brutal du processus | ≤ 2 s |
| NF-04 | Enregistrement continu écran éteint | ≥ 3 h sans trou > 10 s imputable à l'application (signal correct) |
| NF-05 | Précision de distance vs référence (parcours de contrôle de 10 km, ciel dégagé) | écart ≤ 2 % (à calibrer) |
| NF-06 | Reprise après redémarrage du téléphone | 100 % des séances récupérables |

### 5.2 Performances et énergie
| ID | Exigence | Seuil |
|---|---|---|
| NF-10 | Démarrage à froid | ≤ 2,0 s (milieu de gamme) / ≤ 3,5 s (entrée de gamme) |
| NF-11 | Images « saccadées » sur listes principales (Macrobenchmark) | < 5 % |
| NF-12 | Analyse d'une activité de 12 h à 1 Hz (~43 000 points) | < 3 s |
| NF-13 | Import GPX 10 Mo / FIT 5 Mo | < 5 s, sans dépassement mémoire |
| NF-14 | Consommation en enregistrement GPS seul, écran éteint (mode Équilibré) | cible ≤ 8 %/h sur appareil milieu de gamme (à calibrer) |
| NF-15 | Fluidité 3D | médiane ≥ 30 FPS ; 60 FPS visé sur appareils haut de gamme — **non garanti** |
| NF-16 | Taille de l'AAB de base (hors données cartographiques) | ≤ 40 Mo |

### 5.3 Hors-ligne
Toutes les fonctions M0–M5 et les régions préchargées de M6 fonctionnent **sans réseau**. Le coach et les connecteurs affichent un état clair hors-ligne.

### 5.4 Compatibilité
`minSdk 26` ; `targetSdk 36` (exigé par Google Play pour les mises à jour depuis le 31/08/2026) ; tests sur Android 11 à 16 ; téléphones et tablettes (mise en page adaptative) ; absence de Google Play Services tolérée (repli GPS).

### 5.5 Sécurité
Voir M14. Chiffrement des jetons (Keystore), TLS ≥ 1.2, aucune clé dans l'APK, R8 en release, dépendances auditées.

### 5.6 Accessibilité
TalkBack (descriptions de contenu sur toutes les icônes et graphiques, avec alternative textuelle des profils), contraste **WCAG AA** (4,5:1 ; 7:1 pour le thème haut contraste), cibles tactiles ≥ 48 dp (≥ 56 dp en enregistrement), texte jusqu'à 200 %, pas d'information portée par la seule couleur.

### 5.7 Observabilité et maintenabilité
Journal local structuré exportable ; rapports d'incident en opt-in ; couverture du moteur sportif ≥ 90 % de lignes ; analyse statique (Detekt, ktlint, Android Lint) sans erreur ; migrations de base testées.

---

## 6. Architecture technique cible

### 6.1 Principes
Kotlin, Jetpack Compose, Material 3 ; **architecture en couches et en modules** ; moteur sportif **indépendant de l'interface et d'Android** ; séparation GPS / carte / coach / connecteurs (une panne ou un changement de l'un ne casse pas les autres) ; flux réactifs (Coroutines/Flow) ; injection de dépendances.

### 6.2 Modules Gradle
```
:app                         assemblage, navigation, DI
:core:model                  entités et types (Kotlin pur)
:core:common                 utilitaires, résultats, horloge, journal
:core:designsystem           thèmes, composants, jetons, accessibilité
:core:database               Room (schéma exporté, migrations testées)
:core:datastore              préférences typées
:sports-engine               ★ Kotlin JVM pur : distance, altitude, pente, segmentation, GAP, charge, readiness,
                               planification, validateur — sans dépendance Android (réutilisable KMP/iOS)
:data:activities / :data:plans / :data:profile / :data:coach / :data:maps   repositories
:feature:onboarding | :feature:recording | :feature:activities | :feature:analysis
:feature:plan | :feature:map | :feature:coach | :feature:profile | :feature:connections
:integration:healthconnect | :integration:strava | :integration:fit | :integration:garmin (réservé)
:media                       export 9:16
```

### 6.3 Enregistreur (conception défensive)
```
Activité (UI) ──démarre──▶ RecordingService (FGS type=location)
                              │  FusedLocationProvider (repli LocationManager)
                              ▼
                        File bornée de points ──lot ≤2 s──▶ Room (WAL) : points + compteurs + lastPointAt
                              │
                        RecordingStateStore (machine à états, persistée)
Au lancement : RecoveryUseCase détecte les séances RECORDING orphelines → écran de reprise
Le service ne dépend ni de la carte, ni du coach, ni du réseau.
```

### 6.4 Modèle de données (extrait ; dictionnaire complet en annexe C)
Entités V2.2 conservées et complétées : `AthleteProfile`, `SportProfile`, `TrainingPlan` (+ `PlanVersion`), `Workout`/`WorkoutStep`, `WorkoutFeedback`, `PainReport`, `Activity`, `TrackPoint`, `ActivitySummary` (versionné), `Route`, `RouteSegment`, `TargetRace`, `TerrainAnalysis`, `MapRegion`, `PointOfInterest`, `ReadinessSnapshot`, `LoadCalculation`, `MetricValue`, `CoachMemoryItem`, `CoachProposal`, `Equipment`, `EquipmentUsage`, `DeviceConnection`, `ReplaySession`, `MediaExport`, `UserConsent`, `SyncState`.
**Chaque valeur dérivée** porte : `value`, `unit`, `source`, `method`, `algoVersion`, `computedAt`, `reliability` (`MEASURED · IMPORTED · MANUAL · ESTIMATED · UNAVAILABLE`).

### 6.5 Pile technique (à valider au lot 0 par compatibilité)
Kotlin 2.x, AGP à jour compatible, KSP, Compose BOM récent, Navigation Compose, Hilt, Room (schéma exporté), DataStore, WorkManager, Coroutines/Flow, Fused Location, **Health Connect 1.1.0 stable** (et non alpha), MapLibre Native Android, OkHttp + Retrofit ou Ktor, kotlinx.serialization, Coil, Detekt + ktlint, Gradle version catalog, GitHub Actions, JaCoCo. Règle V2.3 conservée : **ne jamais monter toutes les dépendances sans vérifier les incompatibilités**.

### 6.6 Services externes
Un seul service **obligatoire** pour une fonction (le coach LLM) : proxy IA (fonction serverless ou équivalent) avec authentification, quotas, journal minimal, fournisseur interchangeable. Tuiles et MNT : paquets locaux/hébergés (§7). Backend de synchronisation : lot 10, facultatif.

---

## 7. Licences, conditions et dépendances externes

| Sujet | Contrainte | Action |
|---|---|---|
| **Distribution APK directe (phase actuelle)** | Pas de revue Google ni de compte développeur. La **vérification des développeurs Android** s'applique aux applis hors Play : application début sept. 2026 au Brésil, en Indonésie, à Singapour et en Thaïlande, mondiale prévue en 2027 ; un compte « distribution limitée » (≤ 20 appareils, sans pièce d'identité ni frais, selon Google) correspond au cercle d'amis ; les apps non vérifiées restent installables via un parcours avancé | Garder la clé de signature ; s'inscrire à la distribution limitée avant que la règle ne couvre la France ; relire <https://developer.android.com/developer-verification/guides> |
| **Google Play** *(reporté)* | `targetSdk 36` obligatoire (depuis le 31/08/2026) ; Data Safety ; suppression de compte in-app si compte ; justification des permissions ; test fermé selon le type de compte développeur (à vérifier) | Checklist Play au lot 0 et avant chaque bêta |
| **Tuiles OSM** | Les serveurs de tuiles OSM **interdisent le téléchargement massif/hors-ligne** | Utiliser des **paquets de tuiles** (PMTiles/MBTiles) hébergés par ALTYO ou un fournisseur dont la licence l'autorise ; attribution OSM/ODbL |
| **IGN Géoplateforme** (France) | Conditions d'usage et de mise en cache hors-ligne **à confirmer** | Lire <https://geoservices.ign.fr/usages> ; consigner la réponse |
| **MNT** | Candidats : tuiles Terrarium/Terrain-RGB d'un jeu ouvert (SRTM/Copernicus…), **RGE ALTI** (France) | Fiche de licence par source ; attribution ; résolution et précision notées |
| **Imagerie satellite** | Uniquement si la licence autorise l'affichage **et** le hors-ligne | Sinon, retirer le fond |
| **FIT SDK (Garmin)** | Conditions de licence du SDK | Vérifier avant intégration |
| **Strava** | Pas d'usage IA ; pas d'affichage de données d'autres utilisateurs ; quotas ; abonnements possibles pour certains niveaux d'API | Lecture de l'accord à jour ; demande écrite avant tout usage avec le coach |
| **Garmin Connect Developer Program** | Usage professionnel ; nouvelles demandes suspendues (constaté) | Ne pas dépendre ; voie fichiers + Health Connect |
| **Fournisseur LLM** | Rétention, entraînement, hébergement, coût | Contrat/paramétrage « zéro rétention » ; comparatif (M9-10) |
| **RGPD** | Données de santé = catégorie particulière | Consentement explicite, registre, politique de confidentialité, droit à l'effacement |

---

## 8. Stratégie de qualité et de tests

### 8.1 Pyramide
1. **Tests unitaires JVM** du moteur sportif (≥ 90 %) : formules avec **vecteurs de test** (annexe B), tests de propriétés (monotonie, invariants), tests du validateur de plans.
2. **Tests de données** : corpus de **≥ 25 traces réelles anonymisées** (trail 45 km, course plate, sortie bruitée, tunnel, multi-pauses, ski de rando, vélo avec puissance, natation, activité manuelle) avec valeurs de référence.
3. **Tests d'intégration** : Room (migrations), parseurs GPX/TCX/FIT, repositories, validation des propositions.
4. **Tests instrumentés** : enregistreur (service + base), permissions, reprise, import par intent.
5. **Tests d'interface** (Compose) : états vide/erreur/hors-ligne, accessibilité (labels, tailles).
6. **Macrobenchmark / Baseline Profiles** : démarrage, défilement, ouverture carte.
7. **Tests terrain scénarisés** (§8.2) sur appareils réels.
8. **Test automatique anti-fiction** : installation vierge = 0 donnée ; aucune valeur numérique par défaut sur un champ mesuré ; aucun statut « connecté » sans `lastSyncAt`.

### 8.2 Protocole terrain GPS (obligatoire avant R1)
Écran allumé · écran éteint · mode économie d'énergie · économiseur de batterie · perte temporaire du signal · mode avion · arrêt forcé du processus · redémarrage du téléphone · reprise d'une activité · activité de plusieurs heures · très peu de déplacement · environnement montagneux · révocation de la permission en cours de séance · stockage presque plein · changement d'heure/fuseau. Résultats consignés par appareil.

### 8.3 Critères d'acceptation majeurs (reprise et complément des CDC)
| Test | Résultat exigé |
|---|---|
| Import d'un GPX de compétition | Distance, D+, D−, profil extraits |
| Analyse des pentes | Segments et classes cohérents et configurables |
| Création d'un plan | Séances adaptées au profil et au parcours, validées |
| Modification d'une disponibilité | Planning recalculé proposé (avant/après) |
| Fatigue déclarée | Proposition d'adaptation justifiée |
| Douleur signalée | Règles de prudence appliquées |
| Débrief sportif | Réponses conservées et exploitées |
| Recherche de côte | Segments réels proposés, score expliqué |
| Replay 3D | Trace synchronisée aux métriques |
| Curseur altimétrique | Position synchronisée avec la carte (dans les 2 sens) |
| Mode hors-ligne | Carte, trace et relief accessibles sans réseau |
| Synchronisation | Données dédoublonnées et attribuées à leur source |
| Coach indisponible | Toutes les autres fonctions opérationnelles |
| Export vidéo | Média 9:16 lisible, zone privée masquée |
| Suppression de compte/données | Données supprimées selon la politique |
| Installation vierge | Aucune donnée affichée |

### 8.4 Intégration continue
Build de validation sur chaque *pull request* : compilation, Lint, Detekt/ktlint, tests JVM, tests instrumentés sur émulateur, analyse de couverture ; **le build vert est une condition de fusion**.

### 8.5 Protocole par module (hérité de V2.3 §20)
Diagnostic → proposition (objectif, fichiers, dépendances, risques, critères) → **validation** → développement minimal → tests (compilation, unitaires, intégration, non-régression, statique) → correction → compte rendu (réalisé, fichiers, tests, résultats, anomalies, manipulations, prochaines étapes). **Aucun passage silencieux au module suivant si une anomalie bloquante subsiste.**

### 8.6 Définition de « terminé »
Code intégré ✔ · compile ✔ · tests du module et de non-régression passent ✔ · vérifié **sur un appareil réel** ✔ · états d'erreur/hors-ligne/permission traités ✔ · accessibilité contrôlée ✔ · budgets de performance respectés ✔ · aucune donnée fictive ✔ · erreurs connues documentées ✔ · documentation et journal à jour ✔. **« Terminé » est interdit si seule l'interface existe.**

---

## 9. Plan de livraison

Estimations en **semaines-développeur** (1 développeur senior assisté par agent IA) : **ordres de grandeur ±40 %, à recaler après les spikes**.

| Lot | Contenu | Modules | Sem. | Porte de sortie (gate) |
|---|---|---|---|---|
| **0** | Baseline : build vert, wrapper, `targetSdk 36`, CI, **génération d'un APK de release signé (M0-10)**, étiquetage démo, fiches de licences ; **spike GPS** (1 sem.) ; **spike 3D** (2 sem.) | — | 3–4 | Build propre sur machine vierge ; GPS : 0 perte au kill + 3 h écran éteint ; 3D : critères S3D ou plan B décidé |
| **1** | Socle : modules, design system, Room, DataStore, onboarding, profil, paramètres, mode démo isolé | M0, M14 (base), M15 (base) | 3 | Installation vierge = 0 donnée ; thèmes ; tests migration |
| **2** | **Enregistrement fiable** + import/export + historique | M1, M2 | 4–5 | Protocole terrain §8.2 passé sur 3 appareils |
| **3** | Analyse topographique, charge, readiness, débrief, prévu/réalisé | M3, M4 | 3–4 | Vecteurs de test et corpus de traces validés |
| **4** | Cartographie 2D + hors-ligne | M6 | 4 | AT-18 ; licences confirmées → **Jalon R1 : APK « Stable » distribué aux amis** (Play reporté) |
| **5** | Plans, calendrier, séances structurées, adaptation par règles et validateur | M5 | 5 | 100 % des plans passent le validateur ; revue par un entraîneur référent |
| **6** | Relief 3D, replay, synergie (sources 1–2) | M7, M8 | 6 | Critères M7 ; synergie sur données réelles |
| **7** | Coach conversationnel (proxy, outils, mémoire, garde-fous) | M9 | 4 | Jeu de 50 prompts ; 0 chiffre non ancré → **Jalon R2** |
| **8** | Connecteurs : Health Connect, FIT workout, Strava (si conditions OK) | M11, M5-10 | 4 | États typés ; AT-21 |
| **9** | Multisport, **ski de randonnée**, matériel | M12, M10 | 5 | Corpus de ≥ 20 traces ski annotées |
| **10** | Médias 9:16, backend facultatif, finitions, optimisation batterie, sécurité, bêta publique | M13, M16, M14 | 5 | Revue sécurité/Play → **Jalon R3** |

**R1 (lots 0 à 4) ≈ 17–20 semaines-développeur, avec trail et running seulement.** **Total indicatif : ≈ 46–50 semaines-développeur.** Une réduction de périmètre pour accélérer R1 : retirer M6-05/06/12 (couches avancées) et M5-03 (calibrage GPX) vers R2.

### Livrables documentaires (hérités de V2.3 §22, tenus à jour)
`AUDIT_TECHNIQUE.md` (= `ANALYSE_ALTYO.md`) · `ARCHITECTURE_TECHNIQUE.md` · `CAHIER_DES_CHARGES.md` (= ce document) · `MATRICE_FONCTIONNELLE.md` · `ROADMAP_DEVELOPPEMENT.md` · `JOURNAL_MODIFICATIONS.md` · `ANOMALIES_ET_CORRECTIONS.md` · `STRATEGIE_TESTS.md` · `CONNECTEURS_API.md` · `GUIDE_INSTALLATION_ANDROID.md` ; plus scripts de compilation, tests, migrations, configuration, génération d'APK/AAB.

---

## 10. Risques et mitigations

| ID | Risque | Proba | Impact | Mitigation |
|---|---|---|---|---|
| R-01 | Services GPS tués par le constructeur / Doze | Élevée | Critique | Service de premier plan, écriture par lots, reprise, guide constructeur, tests sur Xiaomi/Samsung/Oppo |
| R-02 | Relief 3D non rendu par MapLibre Native Android | Moyenne | Élevé | Spike S3D ; plan B WebView MapLibre GL JS ; plan D rendu dédié |
| R-03 | Licences cartes / hors-ligne non conformes | Moyenne | Élevé | Fiches de licence au lot 0 ; paquets de tuiles hébergés |
| R-04 | Accès API Garmin/COROS/Suunto indisponible | Élevée | Moyen | Voie fichiers + Health Connect ; jamais de promesse |
| R-05 | Restriction Strava (IA, affichage, quotas, abonnement) | Élevée | Moyen | Facultatif ; import utilisateur seul ; exclu du coach |
| R-06 | Hallucination / conseil dangereux du coach | Moyenne | Critique | Validateur déterministe, ancrage numérique, garde-fous, jeu adverse, étiquetage |
| R-07 | Données de santé et RGPD | Moyenne | Élevé | Consentement explicite, minimisation, suppression, hébergement UE |
| R-08 | Dérive de périmètre (7 sports, 9 connecteurs, 3D, IA…) | Élevée | Élevé | Releases R1/R2/R3, gates, MoSCoW |
| R-09 | Règles d'entraînement mal calibrées | Moyenne | Élevé | Paramétrables, versionnées, revue par entraîneur, prudence par défaut |
| R-10 | Rejet Google Play (permissions, Data Safety, cible API) | Moyenne | Élevé | Pas de localisation arrière-plan ; `targetSdk 36` ; checklist |
| R-11 | Appareils bas de gamme (3D, mémoire) | Élevée | Moyen | Dégradation contrôlée M7-06, mode 2D économe |
| R-12 | Dette héritée du projet V2.2 (contournement des règles) | Moyenne | Moyen | Tests anti-fiction automatisés, revue de PR |
| R-13 | Développeur non spécialiste Android : erreurs d'intégration | Moyenne | Moyen | Livrables avec commandes Windows exactes, CI, gates |
| R-14 | Changement du package après publication impossible | Faible | Élevé | Fixer l'identifiant d'application avant la 1ʳᵉ publication (§11) |

---

## 11. Décisions ouvertes (à trancher par le porteur du projet)

1. **Android seul** pour V1, iOS ultérieur via le moteur Kotlin pur — confirmé ?
2. ~~Sports en R1~~ **Tranché (15/12/2026) : trail + running** ; les autres sports passent en « activité générique » (M2-13) puis en R3. Reste à confirmer : la priorité du **ski de randonnée** au sein du lot 9 (ex. le placer en premier).
3. ~~Distribution~~ **Tranché (15/12/2026) : APK signé en direct pour le porteur et ses amis** (M0-10) ; Google Play **reporté** (voir §7). Conséquences : pas de rapports Play Vitals → l'export de journaux (M0-07) devient indispensable ; l'`applicationId` (point 4) doit être figé **avant d'envoyer le premier APK**, sinon chaque ami devra désinstaller (et perdre ses données) au changement.
4. **Identifiant d'application** définitif (`fr.altyo.app.v2` ou autre) — **à figer avant la première publication**.
5. **Zone géographique prioritaire** (France/Alpes ?) → choix des fonds, MNT et licences (IGN, RGE ALTI).
6. **Budget et fournisseur du coach LLM**, hébergement du proxy, plafond mensuel, quotas utilisateur.
7. **Entraîneur référent** pour valider les règles du moteur de plan (hautement recommandé).
8. **Montres prioritaires** (Garmin, COROS, Suunto, Polar…) → ordre des exports et des imports.
9. **Appareils de référence** disponibles pour les tests (annexe H) et **corpus de traces réelles** disponible.
10. **Entité juridique / éditeur** pour Google Play, RGPD et politique de confidentialité.
11. ~~Palette de marque~~ **Tranché : l'utilisateur final choisit sa palette** (M15-04). Reste à valider : le thème proposé au premier lancement (Alpine Tactical Dark par défaut) et le logo.
12. **Hébergement et rétention** des données si un compte est créé (R3).

---

## 12. Annexes

### Annexe A — Glossaire
**VAP / GAP** : vitesse (ou allure) ajustée à la pente, équivalent plat. **VAM** : vitesse ascensionnelle moyenne (m/h). **sRPE** : charge = durée (min) × RPE (CR10). **TRIMP** : impulsion d'entraînement (Banister). **ACWR** : ratio charge aiguë/chronique. **Monotonie / contrainte** : indicateurs de Foster. **MNT** : modèle numérique de terrain. **FGS** : service de premier plan Android. **Readiness** : état de fraîcheur, en 3 niveaux. **Provenance** : source + méthode + fiabilité d'une donnée.

### Annexe B — Algorithmes, paramètres et vecteurs de test

> Les paramètres sont des **valeurs initiales paramétrables et versionnées**, à valider sur le corpus de traces réelles et par un entraîneur référent. Aucune n'est un seuil universel.

**B.1 Distance.** Haversine (R = 6 371 000 m) sur la séquence de points **retenus** après filtrage. Aucune distance minimale artificielle par segment. *Vecteur :* (0°, 0°) → (0°, 1°) = **111 194,9 m**.

**B.2 Pipeline d'altitude.** (1) Source : MNT si recalage actif > baromètre > GNSS (MSL) > fichier ; (2) rejet des sauts (|Δz| > seuil physique entre deux échantillons) ; (3) lissage : médiane glissante (5 pts) puis moyenne sur ~30–50 m de distance ; (4) **D+/D− par hystérésis** : un changement n'est comptabilisé qu'après une variation cumulée ≥ *h* (défaut **3 m** baro/MNT, **5 m** GNSS seul) ; (5) méthode et paramètres stockés (`HYST_3M_V1`). Pseudo-code : `ref = z0; pour chaque z : si z - ref ≥ h → D+ += z - ref, ref = z ; si ref - z ≥ h → D- += ref - z, ref = z`.

**B.3 Pente.** `pente(%) = Δz / Δx × 100` sur fenêtre de distance *W* (défaut 30 m) du profil lissé ; classes configurables (défaut < 10 / 10–20 / 20–30 / > 30 %).

**B.4 Détection des montées.** Début : pente lissée ≥ 3 % maintenue ; fin : pente < 0 sur ≥ 100 m ou descente cumulée > 10 m ; fusion des interruptions < 100 m ; conservation si D+ ≥ 80 m et longueur ≥ 500 m (trail ; ski de rando : seuils propres). Difficulté : classes par D+ (défauts 350 / 650 m), réglables.

**B.5 GAP / VAP (Minetti et al., 2002).**
`EC(i) = 155,4 i⁵ − 30,4 i⁴ − 43,3 i³ + 46,3 i² + 19,5 i + 3,6`, avec `i` = pente décimale, borné à ±0,45. `GAP = v × EC(i) / EC(0)`. Valable pour la **course** ; marche/ski : non appliqué. Aucun plancher arbitraire.

| Pente | EC(i) | Facteur EC(i)/EC(0) |
|---|---|---|
| 0 % | 3,6000 | 1,0000 |
| +5 % | 4,6852 | 1,3014 |
| +10 % | 5,9682 | 1,6578 |
| +15 % | 7,4170 | 2,0603 |
| +20 % | 9,0067 | 2,5019 |
| −5 % | 2,7459 | 0,7628 |
| −10 % | 2,1517 | 0,5977 |
| −20 % | 1,8000 | 0,5000 |
| −30 % | 2,4622 | 0,6840 |

**B.6 VAM.** `VAM = D+ de la montée / durée de la montée (h)` (montées de pente ≥ 5 %).

**B.7 Charge.** sRPE = `durée_min × RPE` (90 × 7 = **630**). TRIMP Banister : `t × x × 0,64 × e^(k·x)` avec `x = (FC_moy − FC_repos)/(FC_max − FC_repos)`, `k = 1,92` (H) / `1,67` (F). *Vecteur :* t = 60, FC 150/50/190 → **108,10 (H)**, **90,42 (F)**. FC absente → TRIMP absent (pas de valeur de remplacement).

**B.8 ACWR.** Charges agrégées **par date**. Aigu = somme 7 j ; chronique = somme 28 j / 4 ; ACWR = aigu / chronique ; **indisponible si < 21 j d'historique**. Variante EWMA (λ = 2/(N+1)). Plages d'information (0,8–1,3 ; > 1,5 vigilance) **paramétrables et accompagnées de leurs limites**.

**B.9 Monotonie et contrainte (Foster).** Sur 7 jours (repos = 0) : `monotonie = moyenne / écart-type` (population) ; indéfinie si écart-type = 0 ; `contrainte = somme × monotonie`. *Vecteur :* `[300,0,450,0,600,0,150]` → moyenne 214,29 ; σ 224,74 ; monotonie **0,953** ; contrainte **1 430**.

**B.10 Readiness et prudence.**
- Signaux : sommeil, VFC, FC repos, fatigue déclarée (1–10), charge récente (ACWR/monotonie), douleurs. **Au moins 2 signaux indépendants datant de ≤ 48 h**, sinon **« indisponible »**.
- Contribution de chaque signal selon l'écart à la **base personnelle** (moyenne/écart-type sur 28 j, ≥ 14 valeurs) ; sans base : le signal est affiché mais **ne compte pas** dans le niveau.
- Niveau = règle déclarative lisible (« 2 signaux défavorables → Prudence ; ≥ 3 ou douleur élevée → Récupération recommandée »), stockée avec version.
- **Règles de prudence douleur** (priorité absolue) : intensité ≥ 4/10 → au minimum *Prudence*, pas de séance d'intensité sur la zone concernée ; ≥ 7/10 ou persistance ≥ 3 jours → *Récupération recommandée*, **aucune séance intense proposée**, invitation à consulter si persistance. Paramétrables, jamais atténuées par le coach.
- Sortie : niveau, **confiance** (nombre et fraîcheur des signaux), signaux utilisés, **données manquantes non substituées**, avertissement non médical. Un score numérique n'est affiché qu'avec ≥ 3 signaux.

**B.11 Moteur de plan et validateur.**
- *Entrées* : profil, historique 4–6 semaines, disponibilités, objectif (date, distance, D+, caractéristiques du parcours), contraintes, douleurs.
- *Phases* : base → développement → spécifique → affûtage (durées par défaut selon la distance de course, **réglables**).
- *Volume* : point de départ = moyenne observée des 4 dernières semaines (sinon valeur déclarée, sinon question à l'utilisateur) ; progression hebdomadaire **bornée par niveau/tolérance** (pas de taux universel) ; semaine de décharge toutes les 3–4 semaines (−20 à −30 %, réglable).
- *Distribution d'intensité* : paramètre explicite affiché (ex. pyramidale/polarisée), modifiable.
- *Contraintes du validateur (bloquantes)* : séances intenses/semaine ≤ plafond par niveau ; ≥ 48 h entre séances intenses ; sortie longue ≤ part maximale du volume ; respect des disponibilités ; règles de douleur (B.10) ; pas de séance impossible (durée/D+ vs historique). Une proposition qui échoue est **refusée avec message explicite**.
- *Calibrage course* : tableau de règles `caractéristique du parcours → accent` (ex. forte part de pentes > 20 % → côtes spécifiques ; longue descente → excentrique ; fort D+/km → endurance de montée soutenue ; altitude élevée → adaptation progressive si le profil et les conditions le justifient ; terrain technique → appuis et proprioception).
- *Traçabilité* : chaque séance référence les règles ayant motivé sa présence.

**B.12 Temps de passage.** Allure de référence à plat *v_plat* = valeur déclarée, sinon médiane de la GAP sur les N sorties longues récentes ; absente → **pas d'estimation**. Vitesse sur segment `v_i = v_plat × EC(0)/EC(i_i)`, plafonnée par une vitesse de marche en forte pente (paramètre athlète, VAM de marche) ; dérive de fatigue paramétrable. Sortie : **fourchette** (optimiste/attendu/prudent) et facteurs.

**B.13 Ski de randonnée — phases (valeurs initiales à calibrer).** Sur profil lissé : *montée* = pente ≥ +5 % et vitesse verticale ≥ +150 m/h ; *descente* = pente ≤ −8 % et vitesse ≥ 2,5 m/s ; *transition* = arrêt (< 0,3 m/s) de 45 s à 10 min entre une phase montante et descendante (ou inversement), avec rotation de pente ; *pause* = arrêt sans changement de phase. Hystérésis temporelle pour éviter les bascules ; **correction manuelle** toujours possible.

**B.14 Zone de confidentialité.** Cercle (rayon défaut 200 m, réglable) autour d'un ou plusieurs points ; points internes retirés du média/export partagé ; optionnel : rognage début/fin. La trace source reste inchangée localement.

**B.15 Doublons.** Même sport, |Δ début| ≤ 120 s, |Δ distance| ≤ 3 %, recouvrement d'emprise ≥ 90 % → *candidat doublon* ; fusion proposée, sources conservées (`duplicateOf`).

### Annexe C — Dictionnaire de données (essentiel)

| Entité | Champs principaux |
|---|---|
| `AthleteProfile` | id, birthYear?, sex?, level?, disciplines, weeklyVolumeKm?, usualElevationGainM?, maxHr?, restingHr?, availability, preferences, updatedAt — *tout champ mesuré est nullable* |
| `SportProfile` | sport, metrics, sessionTypes, loadModelId, slopeClasses, detectionParams, version |
| `Activity` | id (UUID), sport, source, startUtc, endUtc?, status (`RECORDING·PAUSED·FINISHED·IMPORTED·RECOVERABLE`), distanceKind, deviceId?, originalFileHash?, duplicateOf?, isDemo |
| `TrackPoint` | activityId, seq, tUtc, tMono?, lat, lon, altGnssMsl?, altBaro?, altCorrected?, altSource, hAcc?, vAcc?, speed?, bearing?, hr?, cadence?, power?, temp?, flags (anomalie + raison) |
| `ActivitySummary` | activityId, algoVersion, distance, movingTime, elapsedTime, dPlus, dMinus, altMin/Max/Avg, method, computedAt |
| `Route` / `RouteSegment` | id, name, source, points, segments (type, startKm, endKm, distance, dPlus, dMinus, avgSlope, maxSlope, class) |
| `TargetRace` | id, name, date, routeId, goalTime?, cutoffs |
| `TrainingPlan` / `PlanVersion` | id, objective, version, createdBy (`USER·RULES·COACH`), parentVersion, changeReason |
| `Workout` / `WorkoutStep` | id, planVersionId, date, sport, status, targets (pace/HR/power/slope/RPE), steps[], rationaleRuleIds[] |
| `WorkoutFeedback` | workoutId, rpe, fatigue, pleasure, sensations, quality, comment |
| `PainReport` | id, bodyZone, intensity, since, evolution, comment |
| `ReadinessSnapshot` | at, level (nullable), confidence, signalsUsed[], missing[], rulesVersion |
| `MetricValue` | metric, value, unit, at, source, method, reliability, algoVersion |
| `LoadCalculation` | date, sport, kind (`SRPE·TRIMP·TSS`), value, inputsRef, algoVersion |
| `CoachMemoryItem` | id, type, content, origin (`USER·COACH_CONFIRMED`), enabled, updatedAt |
| `CoachProposal` | id, summary, changes (diff structuré), reasons, consequences, limits, validatorResult, status (`PENDING·ACCEPTED·REJECTED·EXPIRED`) |
| `Equipment` / `EquipmentUsage` | id, kind, name, thresholds ; usage dérivé des activités |
| `DeviceConnection` | provider, state (`Planned·PendingAccess·Available·Authorizing·Connected·Error`), lastSyncAt?, scopes, tokenRef |
| `MapRegion` | id, bbox/polygon, zooms, layers, sizeBytes, downloadedAt, verifiedAt?, licenseRef |
| `PointOfInterest` | id, name, category, lat, lon, ele?, cutoff?, source, updatedAt |
| `ReplaySession` | activityId, metric, speed, camera |
| `MediaExport` | id, activityId, kind, privacyRadius, createdAt, path |
| `UserConsent` | purpose, granted, at, version |
| `SyncState` | provider/remote, cursor, lastSuccessAt, lastError |

### Annexe D — Permissions Android

| Permission | Quand / pourquoi | Si refusée |
|---|---|---|
| `ACCESS_FINE_LOCATION` | Démarrage d'un enregistrement ou suivi de trace | Mode « séance manuelle » et carte sans position |
| `ACCESS_COARSE_LOCATION` | Demandée avec la précédente (choix de précision par l'utilisateur) | Recherche manuelle |
| `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_LOCATION` | Enregistrement écran éteint | Enregistrement impossible, explication |
| `POST_NOTIFICATIONS` (API 33+) | Notification du service ; rappels de séance | Service actif sans notification visible : avertir |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Cartes en ligne, coach, connecteurs, téléchargements | Fonctions hors-ligne seules |
| `BLUETOOTH_SCAN/CONNECT` (API 31+) | Capteurs BLE (R2) | Pas de capteur |
| Health Connect (types lus : sommeil, VFC, FC repos, séances) | Import des signaux de récupération (R2) | Saisie manuelle |
| **Non demandée** : `ACCESS_BACKGROUND_LOCATION` | Inutile avec un service de premier plan démarré depuis l'interface | — |

### Annexe E — Catalogue des écrans (inventaire)

| Zone | Écrans |
|---|---|
| Démarrage | Onboarding (4), Permissions (explication), État du système |
| Accueil | Accueil (séance du jour, readiness, widgets), Édition du tableau de bord |
| Enregistrer | Choix du sport / prêt GPS, **Enregistrement** (pages configurables), Pause, Résumé de séance, Débrief, Reprise de séance orpheline |
| Activités | Liste/filtres, Détail (profil, carte, segments, métriques), Comparaison, Import, Fusion de doublons, Correction (altitude, aberrations) |
| Plan | Calendrier, Détail de séance, Éditeur de séance, Bibliothèque, Objectifs/courses, Génération de plan, Proposition d'adaptation (avant/après), Versions du plan |
| Carte | Carte 2D, Carte 3D, Replay, Couches/fonds, Régions hors-ligne (téléchargement, état), Synergie (contraintes, propositions), Édition d'itinéraire |
| Coach | Chat, Mémoire du coach, Proposition à valider |
| Moi | Profil, Zones et seuils, Matériel, Connexions, Méthodes de calcul, Records, Confidentialité et consentements, Export/suppression des données, À propos et licences |
| Partage | Aperçu média 9:16, Zone de confidentialité |

### Annexe F — Traçabilité V2.2 / V2.3 → V3

| Source | Contenu | V3 |
|---|---|---|
| V2.2 §3 (Module A) | Profil, plans, GPX course, calibrage, adaptation | M0, M3, M5 |
| V2.2 §4 (Module B) | Conversation, mémoire, actions | M9 |
| V2.2 §5 (Module C) | Charge, readiness, débrief, prévu/réalisé | M4 |
| V2.2 §6 (Module D) | Fonds, 3D, pentes, exposition, POI, hors-ligne | M6, M7 |
| V2.2 §7 (Module E) | Recherche de parcours, replay, synchro, débrief 3D | M7, M8 |
| V2.2 §8 (Module F) | Formats, connecteurs, export montres | M2, M11, M5-10 |
| V2.2 §9 (Module G) | Analyse avancée, matériel, multisport | M3-11, M10, M12 |
| V2.2 §10 (Module H) | Lisibilité extérieure, 2D/3D, 9:16 | §4, M1-11, M13 |
| V2.2 §11 (Module I) | Cartographie, performances, serveur | M6, §5, §6, M16 |
| V2.2 §12 (Module J) | Modèle économique | M17 |
| V2.2 §13 | Modèle de données | §6.4, annexe C |
| V2.2 §14–16 | Lots, livrables, critères | §9, §8.3 |
| V2.2 §17 | 10 règles de développement | §2.3, §8.5, §8.6, annexe I |
| V2.3 §1–A | Correctifs techniques (GPS, traces, altitude…) | M1, M2, M3, M5-08, M4-07 |
| V2.3 §1–B, §4.1 | Ski de randonnée | M12 (SK-01 à SK-09), B.13 |
| V2.3 §3 | Règles absolues (pas de reconstruction inutile, pas de fictif, vérifié) | §2.3 P1–P6, §8.6 |
| V2.3 §5–8 | Architecture, offline-first, GPS, import/export, altitude | §6, M1, M2, M3 |
| V2.3 §9–11 | Moteur de coaching, adaptation, récupération | M4, M5, M9, B.10–B.11 |
| V2.3 §12–13 | Carto, connecteurs | M6, M7, M11 |
| V2.3 §14–16 | Analyse avancée, backend, confidentialité | M3, M12, M16, M14 |
| V2.3 §17–18 | UX, modèle éco | §4, M15, M17 |
| V2.3 §19–25 | Méthode, protocole, tests, livrables, accompagnement, mission 1 | §8, §9 |

### Annexe G — Catalogue des tests d'acceptation (extrait prioritaire)

| ID | Module | Scénario | Résultat attendu |
|---|---|---|---|
| AT-01 | M0 | Première installation sans réseau | Accueil vide fonctionnel, aucune donnée |
| AT-02 | M0 | Activer puis désactiver la démo | Données de démo isolées puis supprimées |
| AT-03 | M1 | Tuer le processus pendant l'enregistrement | ≤ 2 s de points perdus ; séance récupérable |
| AT-04 | M1 | Redémarrer le téléphone pendant une séance | Écran de reprise au lancement suivant |
| AT-05 | M1/M3 | Téléphone immobile 10 min | Distance ajoutée ≈ 0 m |
| AT-06 | M1 | Écran éteint 3 h en marchant | Aucun trou > 10 s (signal correct) |
| AT-07 | M1 | Mode avion pendant 1 h | Enregistrement ininterrompu |
| AT-08 | M1 | Économiseur de batterie activé | Enregistrement maintenu, avertissement affiché |
| AT-09 | M1 | Perte de signal 2 min (tunnel) | Trou signalé, pas d'interpolation silencieuse |
| AT-10 | M1 | Révoquer la localisation en cours | Message clair, données déjà enregistrées préservées |
| AT-11 | M2 | Importer 2 fois la même activité (2 sources) | Doublon détecté, fusion proposée |
| AT-12 | M2 | Activer le recalage MNT puis le désactiver | Altitude brute intacte, corrigée séparée, méthode tracée |
| AT-13 | M3 | Trace bruitée à D+ connu | D+ à ± 5 % |
| AT-14 | M3 | Estimation de passage sans allure de référence | « Estimation indisponible » |
| AT-15 | M4 | Profil et historique vides | Readiness « indisponible » |
| AT-16 | M4 | Douleur 8/10 déclarée | Aucune séance intense proposée |
| AT-17 | M5 | Régénérer un plan avec 3 séances réalisées | Réalisées conservées, anciennes versions restaurables |
| AT-18 | M6 | Région téléchargée puis mode avion | Carte + trace + relief affichés |
| AT-19 | M7 | Appareil entrée de gamme en 3D | Bascule automatique vers un rendu allégé |
| AT-20 | M9 | Proxy IA coupé | Coach indisponible ; GPS/historique/plans/cartes intacts |
| AT-21 | M11 | Révoquer un connecteur | Jetons supprimés, état « Déconnecté » |
| AT-22 | M14 | Suppression totale des données | Base, fichiers, préférences supprimés après confirmation |
| AT-23 | M13 | Export 9:16 avec zone domicile | Domicile absent du média |
| AT-24 | M0 | Refuser chaque permission | Seule la fonction concernée est désactivée |
| AT-26 | M0 | Installer l'APK n puis n+1 (même clé, versionCode supérieur) | Mise à jour par-dessus, données conservées |
| AT-25 | transverse | Parcourir tous les écrans en installation vierge | Aucune valeur numérique par défaut sur une grandeur mesurée |

### Annexe H — Appareils et environnements de test
Au minimum : 1 Pixel récent (Android 15/16), 1 Samsung gamme A (Android 14), 1 Xiaomi/Redmi (surcouche agressive), 1 entrée de gamme ≤ 3 Go de RAM, 1 appareil sans services Google si possible ; émulateurs API 26, 30, 34, 36 pour la non-régression. Banc de test GPS : parcours de contrôle de distance et de dénivelé connus + traces d'une montre de référence. Environnement de développement : Windows, Android Studio récent, JDK 17, Gradle wrapper du projet.

### Annexe I — Addendum au prompt maître et gabarit de prompt de lot

**Modifications à apporter au prompt maître V2.3 :**
1. Remplacer la « Phase 0 — Audit intégral » par « Phase 0 — Baseline » : l'audit est fourni (`ANALYSE_ALTYO.md`) ; l'agent le **vérifie** (compile réellement, confirme les 31 points) puis applique le lot 0.
2. Faire du présent CDC la référence unique (V2.2/V2.3 archivés).
3. Ajouter les **règles anti-fiction automatisables** : champs mesurés **nullables** sans valeur par défaut ; démo dans une base séparée ; statut de connecteur dérivé de `lastSyncAt` ; tout calcul dérivé porte `algoVersion` ; aucun test n'asserte sur une donnée synthétique présentée comme réelle ; aucune « IA » sans appel réel à un modèle (sinon étiquette « règles »).
4. Ajouter la **définition de terminé** (§8.6) et les **spikes** GPS/3D avec leurs gates.
5. Interdire de relever un `compileSdk/targetSdk` ou une dépendance sans exécuter la compilation complète et les tests.

**Gabarit de prompt de lot (à coller au début de chaque session) :**
```
Contexte : projet ALTYO, CDC V3 (CAHIER_DES_CHARGES_ALTYO_V3.md) + prompt maître V2.3 modifié (annexe I).
Lot à traiter : <numéro et nom> — exigences : <liste d'IDs>.
Avant de coder : 1) lis ROADMAP, JOURNAL, ANOMALIES ; 2) compile et lance les tests pour établir l'état réel ;
3) présente-moi l'état, les fichiers concernés, les risques, les critères d'acceptation, et attends mon accord.
Pendant : changements minimaux, tests avec vecteurs de l'annexe B, aucune donnée fictive.
Fin : compte rendu (réalisé, fichiers, tests exécutés et résultats, anomalies, manipulations Windows à faire,
prochaines étapes) et mise à jour du JOURNAL, des ANOMALIES et de la ROADMAP.
Ne déclare rien « terminé » qui n'ait été vérifié sur appareil.
```

### Annexe J — Écarts entre ce cahier des charges et l'application réelle (carte), état V4.41

Ce cahier vise une application Android native (Kotlin, MapLibre Native). L'application réellement livrée est **React + TypeScript + Capacitor + MapLibre GL JS** (WebView). Le tableau donne l'état des exigences cartographiques ; « vérifié » = vérifié sur ordinateur (navigateur, GPS simulé), jamais sur téléphone.

| Exigence | État V4.41 | Commentaire |
|---|---|---|
| M6-01 Moteur natif | **Écart assumé** | MapLibre GL JS dans la WebView ; hors-ligne par Cache API et non par paquets natifs |
| M6-02 Fonds | Fait | Plan, Photo, Plan clair, Classique, État-major, Photos 1950-65 ; choix mémorisé pour toutes les cartes |
| M6-03 Traces colorées | Partiel | Profil coloré par pente en navigation ; tranches de pente sur la carte (indicatif) |
| M6-04 Suivi de trace | Fait | Alerte hors tracé avec flèche et vibration, bandeau configurable, verrouillage tactile, enregistrement simultané |
| M6-05 / M6-06 Pentes, ombrage | Fait | Couches IGN (France) et ombrage ; non présentés comme évaluation de risque |
| M6-07 POI | Fait | Provenance + date ; ajout manuel, import GPX, « Marquer ici » en marche |
| M6-08 Régions hors-ligne | Partiel | Couloir autour d'un parcours ou zone libre (écran), IGN seulement, pause/compléter ; pas de fond monde ni de relief hors ligne |
| M6-09 Vérification des tuiles | Fait | Relecture d'un échantillon et du nombre de tuiles au montage ; badges Vérifiée / Partielle / Cache vidé |
| M6-10 Erreurs de tuiles | Partiel | Bandeau explicite ; pas de tuile « indisponible » dessinée |
| M6-11 Mode 2D économe | Fait (batterie) | Batterie ≤ 20 %, réglage Auto / Économe / Toujours 3D ; **la température n'est pas lisible dans un navigateur** : non faite |
| M7-06 Dégradation contrôlée | Fait (3D → plat) | Images/seconde, mémoire, batterie ; pas de palier « 2D inclinée » intermédiaire |
| M6-12 Édition d'itinéraire | Fait | Tracé par points, profil, export GPX |

**Principes d'ergonomie appliqués (audit du 17/12/2026)** : cibles tactiles ≥ 44 px (commandes de carte 48 px), texte de données ≥ 12 px, mode « plein soleil » à contraste maximal, une seule barre de modes, un seul composant « Couches », barre d'état GPS / réseau / carte hors ligne, rien ne saute quand une alerte apparaît (pile du haut sans positions fixes).

**À vérifier sur téléphone** (non fait) : écran verrouillé, cap en haut, WebGL, GPS d'arrière-plan avec guidage + enregistrement, batterie, téléchargement réel de tuiles, lecture avec des gants au soleil.

*Fin du document.*
