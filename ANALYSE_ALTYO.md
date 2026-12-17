# ALTYO — Analyse complète du dossier existant

**Date :** 15/12/2026 · **Statut :** analyse livrée pour validation · **Document associé :** `CAHIER_DES_CHARGES_ALTYO_V3.md`

---

## 0. Ce qui a été analysé, et comment

| # | Document | Nature | Taille | Lecture |
|---|----------|--------|--------|---------|
| 1 | `Analyse du cahier des charges.pdf` | **CDC ALTYO V2.2** consolidé (fusion Borner / Nolio / RestOrTrain + KAIRN) | 17 p. | Intégrale (PDF image : pages rendues puis lues une à une) |
| 2 | `Analyse du cahier des charges (1).pdf` | **Correctif V2.3** : ski de randonnée, prompt maître de développement, protocole d'audit | 23 p. | Intégrale (idem) |
| 3 | `altyo_v2_2_plateforme_de_coaching_trail_cartographie_3d.html` | **Prototype web** (HTML + Tailwind CDN + JS), 3 213 lignes | 169 Ko | Structure complète + moteur de calcul, parseur GPX, générateur de plan, coach, synergie (lignes 1090-1530, 1765-1925, 2913-2970) ; CSS/thèmes lus |
| 4 | `ALTYO_V2_2_Android_App.zip` | **Projet Android** Kotlin / Compose / Room, 11 fichiers (~60 Ko) | — | **Lecture intégrale de tous les fichiers** |

**Limite à connaître :** je n'ai pas pu compiler le projet (ni SDK Android ni Gradle dans l'environnement). Les erreurs de compilation signalées en §4 sont des erreurs de **syntaxe Kotlin certaines à la lecture** ; le reste est une revue statique. Tout ce qui touche la compatibilité des versions Gradle/AGP doit être confirmé par un vrai build.

---

## 1. Verdict en 10 lignes

1. **La vision est bonne et cohérente** : boucle *importer le parcours → plan calibré → parcours locaux adaptés → sortie → analyse → replay 3D → adaptation validée*. C'est un vrai différenciateur ; aucun concurrent cité n'enchaîne tout.
2. **Les règles de gouvernance des CDC sont excellentes** (pas de donnée fictive, IA qui propose / moteur déterministe qui calcule, validation utilisateur, offline-first, intégrations honnêtes sur leur statut).
3. **Mais ces règles sont violées par le code livré**, y compris par le prototype HTML et par le ZIP Android (§3 et §4).
4. **Le ZIP Android ne compile pas** (2 erreurs de syntaxe, thème XML sans dépendance, pas de `gradle.properties`, pas de wrapper Gradle) et **n'implémente qu'environ 10 à 15 % du CDC**. Il n'y a **ni GPS réel, ni carte, ni persistance effective, ni import de fichier, ni IA, ni connecteur**. Le README décrit comme livrés des éléments qui ne sont pas câblés.
5. **Le prototype HTML est une très bonne maquette d'UX et de logique métier**, pas une base de code : la « 3D » est une projection canvas maison, les parcours de la synergie sont un catalogue codé en dur, plusieurs valeurs par défaut sont inventées.
6. **Ce qui vaut la peine d'être conservé** est petit mais précieux : formules (Minetti, sRPE, TRIMP, monotonie), palettes des 4 thèmes, modèle de données conceptuel, séquencement du CDC, textes de sécurité (ski de rando), protocole de développement.
7. **Le périmètre est le vrai risque** : 7 sports × 9 connecteurs × 3D × IA × backend × export vidéo × iOS ne tiennent pas dans une V1 stable. Il faut une **V1 « stable et utile »** puis des lots.
8. **Trois contraintes externes changent l'architecture** (vérifiées, §5) : Google Play exige `targetSdk 36` depuis le 31/08/2026 (le ZIP cible 35) ; l'accès API Garmin est **gelé** pour les nouvelles demandes ; Strava interdit l'usage de ses données pour l'IA et restreint leur affichage.
9. **Recommandation :** refondation structurée en modules Gradle **en réutilisant** les pièces saines de l'existant, avec un *spike* GPS et un *spike* 3D **avant** d'engager le reste. Ce n'est pas contradictoire avec la règle « ne jamais reconstruire depuis zéro » : il n'y a quasiment rien de fonctionnel à préserver côté Android (§6).
10. Le CDC V3 qui accompagne cette analyse tranche ces points et rend chaque exigence **testable**.

---

## 2. Analyse des cahiers des charges V2.2 et V2.3

### 2.1 Ce que dit chaque document

- **V2.2** : 10 modules (A coaching, B coach conversationnel, C charge/récupération, D carto 2D/3D, E synergie carto-coaching, F GPS/GPX/FIT/connecteurs, G analyse avancée/matériel/multisport, H UX/médias 9:16, I architecture, J modèle économique), modèle de données (24 entités), 8 lots, critères d'acceptation, 10 règles pour partir de KAIRN.
- **V2.3** : ajoute le **ski de randonnée** comme discipline complète (moteur d'analyse propre, phases montée/descente/transition, vitesse verticale, sécurité avalanche), impose **Android natif Kotlin/Compose**, un **prompt maître** (audit d'abord, protocole en 7 étapes, interdiction des fonctionnalités fictives, 10 livrables `.md`), un prompt de reprise de session, et la matrice d'audit *Fonctionnalité / État / Problème / Correction / Priorité / Test*.

### 2.2 Points forts à conserver tels quels

| Point | Pourquoi c'est bon |
|---|---|
| IA = explique et propose ; **calculs = moteurs déterministes testés** | Évite le risque n°1 d'une appli de coaching : des chiffres plausibles mais faux. |
| Toute modification de plan **présentée avant validation** (situation, proposition, raisons, conséquences, limites) | Confiance, traçabilité, conformité. |
| **Provenance, horodatage, fiabilité** sur chaque donnée | Permet de distinguer mesuré / importé / saisi / estimé / indisponible. |
| Altitude brute **et** corrigée conservées, méthode tracée | Indispensable pour un D+ crédible. |
| Connecteurs : distinguer API publique / partenariat / planifié ; **jamais « connecté » sans échange réel** | Honnêteté produit, évite le rejet Play. |
| Ski de rando : **jamais de validation de sécurité d'itinéraire** | Responsabilité juridique et morale. |
| Mode hors-ligne **promis seulement après validation réelle** du téléchargement/stockage/affichage | Évite la promesse non tenable (licences de tuiles). |
| Perf 3D : **cibles mesurées sur appareils identifiés, pas de promesse 60 FPS universelle** | Réaliste. |
| Gratuité totale pendant les tests, architecture prête pour le freemium | Bonne séparation produit / technique. |

### 2.3 Lacunes, ambiguïtés et contradictions à corriger

| ID | Constat | Conséquence | Correction apportée dans le CDC V3 |
|---|---|---|---|
| L1 | V2.2 parle d'**Android et iOS**, V2.3 impose **Android natif** | Périmètre flou, risque de dispersion | V3 = **Android uniquement** ; moteur sportif en module Kotlin pur (réutilisable KMP/iOS plus tard) |
| L2 | V2.2/V2.3 exigent un **backend PostgreSQL/PostGIS** *et* un fonctionnement **local sans compte** | Contradiction apparente, coût élevé | Backend **optionnel et tardif** (lot 9) ; V1 = 100 % local. Seul le **proxy IA** est un service obligatoire pour le coach LLM |
| L3 | **Aucune exigence mesurable de stabilité** (alors que l'objectif prioritaire est « stable ») | Impossible de déclarer « stable » | V3 §5 : objectifs chiffrés (taux sans crash, perte de points GPS, batterie/h, démarrage) + protocole de tests terrain |
| L4 | Les **algorithmes** (périodisation, progression, seuils de prudence, détection de montées) ne sont pas spécifiés : « moteur déterministe » reste un vœu | Chaque développeur réinvente ses règles | V3 §3.5–3.6 et annexe B : règles explicites, paramétrables, versionnées, avec vecteurs de test |
| L5 | **Synergie** (recherche de parcours adaptés) : aucune source de données définie ; le prototype utilise un catalogue fictif | La fonctionnalité phare n'a pas de donnée | V3 M8 : trois sources réelles hiérarchisées (historique de l'athlète → bibliothèque GPX → OSM/DEM), score expliqué, jamais « 98 % d'adéquation » opaque |
| L6 | **3D** : « MapLibre Native ou équivalent à valider » sans critère de décision | Risque d'engager 3 mois sur une techno qui ne rend pas le relief | V3 §3.8 : *spike* avec critères d'acceptation et plan B (§5.4 ci-dessous) |
| L7 | **Cartes hors-ligne** : « OpenStreetMap » comme fond | La politique des serveurs de tuiles OSM **interdit le téléchargement massif / hors-ligne** | V3 : fournisseurs de tuiles packagées (PMTiles/MBTiles), IGN pour la France, licences tracées |
| L8 | **Connecteurs** listés sans état réel d'accès | Garmin gelé, COROS/Suunto sur partenariat, Strava restreint | V3 §3.12 : matrice avec voie réelle (import de fichier, Health Connect) et voie API conditionnelle |
| L9 | **Données de santé** (VFC, sommeil, douleurs) : RGPD art. 9 mentionné mais sans exigences | Risque juridique + Play | V3 §3.15 : consentement explicite granulaire, minimisation vers le LLM, export/suppression, `allowBackup` maîtrisé |
| L10 | **Profil d'utilisation mono/multi-utilisateur** : « plusieurs utilisateurs » (V2.3 §2) vs identifiant `athlete-local` (code) | Modèle de données incompatible | V3 : profil local unique en V1, identifiants UUID, compte optionnel lot 9 |
| L11 | **Ordre des lots** V2.2 : analyse → carto → synergie → coach → connecteurs → multisport | Le **GPS fiable** est en lot 1 mais sans critère ; le ski de rando arrive en V2.3 sans lot | V3 intègre GPS stable en lot 2 et ski de rando en lot 8 |
| L12 | **Nom des fichiers** de livrables (V2.3 §22) : 10 `.md` | Utile mais sans modèle | V3 fournit le gabarit et la liste des artefacts par lot |
| L13 | « **Zones de pente configurables** » (10/20/30 %) | OK, mais le seuil est codé en dur dans le ZIP | Exigence explicite de paramétrage persistant par sport |
| L14 | Estimation des **temps de passage** : formule inexistante dans le CDC | Le ZIP invente `dist/8.2 + alt/2800` | V3 annexe B : modèle paramétré par l'athlète (allure plat, coût Minetti, dérive), incertitude affichée |

### 2.4 Cohérence V2.2 ↔ V2.3

La V2.3 **corrige à bon escient** la V2.2 (ski de rando, audit d'abord, pas de fonctionnalités simulées). Une seule vraie tension : la V2.3 interdit de « remplacer une architecture fonctionnelle par une architecture simplifiée », alors que l'existant n'a pas d'architecture fonctionnelle à protéger (§6). Le CDC V3 **remplace** V2.2 + V2.3 et doit être la seule référence.

---

## 3. Analyse du prototype HTML (V2.2)

### 3.1 Ce qu'il contient

7 onglets : Tableau de bord & Readiness · Analyse GPX · Carto 2D/3D & replay · Plans & calibration · Coach IA & mémoire · Synergie terrain · Écosystème/matériel/9:16. 4 thèmes (Alpine Dark, Glacier Light, Topo Carbon & Neon, Terrain High-Contrast) pilotés par variables CSS ; bouton « jeu d'essai Écrins 45 km » ; mode hors-ligne simulé ; panne IA simulée ; boîte à outils sportive (`SportsMath`) ; parseur GPX/TCX avec lissage d'altitude, filtre de doublons et de sauts GPS ; classes de pente configurables ; détection de montées/descentes ; export 9:16 en canvas avec masquage de zone domicile.

### 3.2 Réel ou simulé ?

| Fonction | Statut | Détail |
|---|---|---|
| Formules Minetti / VAP, sRPE, TRIMP Banister | ✅ réel | Utilisables comme référence (corriger §3.3) |
| Parseur GPX/TCX, lissage 5 pts, filtres doublons/sauts | ✅ réel | Pas de FIT |
| Classes de pente, segmentation montées/descentes, temps de passage | 🟡 partiel | Seuils et formule de temps de passage non justifiés |
| Plan d'entraînement | 🟡 partiel | Gabarits par jour codés en dur (`baseTemplates`), pas de périodisation |
| Coach IA | 🟡 simulé | Réponses par mots-clés (`fatigu`, `côte`, `analyse`…) |
| Synergie / recherche de parcours | ❌ fictif | Catalogue codé en dur (« Côte Forestière de la Draye », « Pic de Morgon »…) avec « 98 % d'adéquation » inventé |
| Cartographie 3D | 🟡 simulé | Projection canvas maison sur terrain synthétique, pas de relief réel ni de tuiles |
| Hors-ligne | ❌ simulé | Bascule d'interface ; aucune donnée téléchargée |
| Connecteurs | 🟡 honnête | Bascule d'interface avec statut disponible / partenaire / planifié |
| Export 9:16 | ✅ réel (canvas) | À porter vers MP4/PNG natif |

### 3.3 Anomalies et incohérences (références aux lignes du fichier)

| Ligne | Anomalie | Règle violée / impact |
|---|---|---|
| 1353-1357 | `speedKmh \|\| 9.5`, `hr \|\| 148`, `power \|\| 245`, `cadence \|\| 168` | **Données physiologiques inventées** quand absentes (CDC §3.1, 17.5) |
| 1184 | Allure plat par défaut 12 km/h si le champ est vide | Valeur par défaut présentée comme réelle |
| 1197-1198 | TRIMP : FC repos 52 / max 188 par défaut ; `durée × 1,1` si FC absente | Valeur fabriquée |
| 1208 | Readiness part de **78/100** | Biais de départ ; masqué ensuite si aucun signal, mais le biais reste |
| 1306 | Charge quotidienne : `acts.forEach((a, idx) => daily[idx % 7] += …)` | Les activités sont réparties **par index**, pas par date → monotonie/contrainte **fausses** |
| 1312-1313 | ACWR = charge 7 j / **1850 codé en dur** | Ratio aigu/chronique **non calculé** (pas de moyenne 28 j) |
| 1162 vs Kotlin | Plancher Minetti **1,8** (HTML) vs **1,2** (Kotlin) | Deux moteurs, deux résultats ; à unifier et à justifier |
| 1888 | « L'écart par rapport au prévu est inférieur à 3 % » écrit en dur | Affirmation non calculée |
| 2921-2942 | Catalogue de parcours fictifs + « % adéquation » | Fonction phare fictive (CDC 3.3, 17.5) |
| 7 | **Tailwind via CDN** à l'exécution | Non reproductible hors-ligne, non utilisable en natif |

### 3.4 Valeur résiduelle

Très utile comme **référence de maquette** (hiérarchie d'écrans, composants, vocabulaire, palettes) et comme **banc d'essai des formules**. À ne pas porter en l'état : il faut réimplémenter nativement et corriger les points ci-dessus.

---

## 4. Audit du projet Android (ZIP V2.2)

### 4.1 Inventaire

```
ALTYO_V2_2/
├─ build.gradle.kts, settings.gradle.kts        AGP 8.5.2 · Kotlin 2.0.0 · KSP 2.0.0-1.0.24
└─ app/
   ├─ build.gradle.kts                          compileSdk/targetSdk 35 · minSdk 26 · Compose BOM 2024.06.00 · Room 2.6.1
   │                                            Health Connect 1.1.0-alpha07 · WorkManager 2.9.1 (non utilisés)
   ├─ AndroidManifest.xml                       INTERNET, localisation fine/grossière/ARRIÈRE-PLAN, FGS location
   └─ src/main/java/fr/altyo/app/v2/
      ├─ AltyoApplication.kt          (9 l.)   expose la base Room — jamais utilisée
      ├─ MainActivity.kt              (394 l.) tout l'UI Compose dans un seul fichier, 4 onglets
      ├─ data/local/AltyoDatabase.kt  (51 l.)  1 entité `activities_log`, version 1
      ├─ engine/DeterministicSportsEngine.kt (310 l.) Minetti, sRPE, TRIMP, monotonie, readiness, GPX
      ├─ model/AltyoModels.kt         (165 l.) 14 classes/enums
      ├─ service/GpsTrackingForegroundService.kt (44 l.) notification seulement
      ├─ ui/theme/AltyoTheme.kt       (60 l.)  4 ColorScheme
      └─ viewmodel/AltyoViewModel.kt  (288 l.) état en mémoire
   └─ src/test/…/DeterministicSportsEngineTest.kt (48 l.) 3 tests
```

Absents : dossier `res/`, `gradle.properties`, `gradlew`, `proguard-rules.pro`, `libs.versions.toml`, injection de dépendances, couche repository, navigation, CI, `strings.xml`.

### 4.2 Matrice d'audit (format V2.3 §24)

Priorités : **P0 bloquant · P1 critique · P2 important · P3 amélioration**.

| # | Fonctionnalité | État actuel | Problème (preuve) | Correction | Prio | Test nécessaire |
|---|---|---|---|---|---|---|
| 1 | Compilation – regex GPX | ❌ ne compile pas | `DeterministicSportsEngine.kt:145` : guillemets non échappés dans `Regex("…lat="([^"]+)"…")` | Supprimer la regex : parser XML en flux (`XmlPullParser`) | **P0** | Build CI + tests parseur |
| 2 | Compilation – UI | ❌ ne compile pas | `MainActivity.kt:206` : `if (x) "3D" : "2D"` (ternaire Java inexistant en Kotlin) | `if (x) "3D" else "2D"` | **P0** | Build CI |
| 3 | Thème XML | ❌ échec de liaison de ressources | `AndroidManifest.xml:18,28` référence `@style/Theme.Material3.Dark.NoActionBar` ; la dépendance `com.google.android.material` est absente et il n'y a pas de `res/` | Ajouter `res/values/themes.xml` (thème parent `android:Theme.Material.NoActionBar` suffit avec Compose) | **P0** | Build |
| 4 | Projet Gradle | ❌ non buildable tel quel | Pas de `gradle.properties` (`android.useAndroidX=true` requis), pas de wrapper | Ajouter wrapper, `gradle.properties`, catalogue de versions | **P0** | Build propre sur machine vierge |
| 5 | Enregistrement GPS | ❌ inexistant | Le service n'appelle jamais de fournisseur de position ; `toggleGpsRecording()` (`ViewModel:84`) inverse un booléen ; aucun service démarré, aucune demande de permission, aucun point stocké | Recorder complet (cf. CDC M1) | **P0** | Tests instrumentés + terrain (écran éteint, kill, reboot) |
| 6 | Persistance | ❌ non câblée | La base Room existe mais n'est utilisée **nulle part** ; tout l'état vit dans un `MutableStateFlow` : un kill de process **efface tout** | Repositories Room + DataStore, reprise de session | **P0** | Test process-death |
| 7 | Données fictives par défaut | ❌ viole la règle 3.3 | `ViewModel:23` : `routeAnalysis = analyzeGpxOrSample("Parcours Trail Cible", null)` → parcours inventé affiché dès le lancement | État vide + invitation à importer ; démo isolée et étiquetée | **P1** | Test « aucun jeu de données sans action utilisateur » |
| 8 | Analyse GPX | ❌ largement fictive | `Engine:159-175` trace synthétique si < 4 points ; `:196-198` « correction MNT » = `sin(i*0.45)*4.5` ; `:200` vitesse codée (2,1/3,4/2,85 m/s) ; `:214` FC `138+pente*1,1` ; `:215` horodatage fixe ; `:222-262` segments aux noms/pentes codés en dur ; `:264-269` POI codés ; `:271-276` temps de passage `dist/8,2 + alt/2800` | Remplacer par un pipeline réel (CDC M3) ; ne jamais produire de valeur absente | **P1** | Tests sur traces réelles anonymisées |
| 9 | Distance | ❌ falsifiée | `Engine:186` : `.coerceAtLeast(50.0)` impose **50 m minimum par segment** → distance gonflée sur traces denses | Distance haversine brute, filtrage explicite des points | **P1** | Test : trace 1 Hz immobile = 0 m |
| 10 | Dénivelé | ❌ bruit non filtré | `Engine:189-193` somme brute des différences point à point → D+ surévalué | Hystérésis/lissage documentés (CDC annexe B) | **P1** | Trace bruitée à D+ connu |
| 11 | Recalage MNT | ❌ perte de données | `ViewModel:118-131` : `toggleMntCorrection` relance l'analyse avec `rawGpxXml = null` → **l'import de l'utilisateur est remplacé par le parcours synthétique** | Séparer « trace » et « calculs dérivés » | **P1** | Test non-régression |
| 12 | Readiness | ❌ trompeuse | `Engine:66` score initial 78 → un profil **vide** affiche « Normal 78/100 » ; la FC repos est « utilisée » sans effet sur le score ; le test (`Test:40-46`) ne vérifie que la liste des données manquantes | Retourner « indisponible » sous un seuil de signaux ; afficher la confiance | **P1** | Test profil vide ⇒ pas de score |
| 13 | Monotonie | ❌ valeur inventée | `Engine:57` : si écart-type ≤ 0,05 → monotonie **2,5** codée | Valeur indéfinie (`null`) + message | **P2** | Test charges constantes |
| 14 | TRIMP | 🟡 formule biaisée | `Engine:48` : le coefficient 1,92 / 1,67 dépend de `avgHr >= restingHr` au lieu du **sexe** ; `hrRatio` est déjà borné à ≥ 0 | Paramètre `sex`/coefficient explicite, TRIMP absent si FC manquante | **P2** | Vecteur de test (annexe B) |
| 15 | ACWR | ❌ absent | Présent seulement dans le HTML (et faux) | Implémenter glissant 7/28 j ou EWMA | **P2** | Séries synthétiques à ratio connu |
| 16 | Coach IA | ❌ pas d'IA | `ViewModel:247-270` : `lower.contains("15")` etc. ; adaptations fixes −25 min / −300 m ; bascule « service IA actif » | Soit coach **à règles étiqueté comme tel**, soit LLM réel via proxy (CDC M9) | **P1** | Tests de contrat + jeu de prompts de référence |
| 17 | Mémoire du coach | ❌ non affichée | `memoryItems` jamais rendu dans `MainActivity` ; aucun CRUD | Écran mémoire consultable/éditable/désactivable/supprimable | **P2** | UI test |
| 18 | Débrief | 🟡 faux | `ViewModel:205` charge calculée sur **60 min codées** ; `MainActivity:334-341` s'applique **toujours à la 1ʳᵉ séance** | Durée réelle de la séance, sélection de la séance | **P2** | Test débrief → charge réelle |
| 19 | Carte | ❌ inexistante | Un `Canvas` trace le profil d'altitude ; les puces 2D/3D, fonds, « exposition solaire » ne changent rien | Moteur cartographique (CDC M6-M7) | **P1** | Spike 3D |
| 20 | Hors-ligne | ❌ drapeau | `toggleOfflineMode` ne fait que changer un texte | Régions téléchargées, licences, vérification d'affichage réel | **P1** | Test avion, 2 zones |
| 21 | Connecteurs | ❌ affichage trompeur | `ViewModel:35` : Health Connect `available = true` sans aucune intégration (règle 17.6) | Statut dérivé de l'état réel (permission + dernière synchro) | **P1** | Test d'état |
| 22 | Export 9:16 | ❌ simple chaîne | `generate9x16ExportSummary` produit une phrase ; `isInsidePrivacyZone` n'est jamais appelée | Rendu image/MP4 réel avec masquage effectif | **P2** | Test : point domicile absent du média |
| 23 | Permissions | ⚠️ risque Play | `Manifest:8` `ACCESS_BACKGROUND_LOCATION` inutile avec un service premier plan démarré depuis l'activité ; pas de `POST_NOTIFICATIONS` (API 33+) | Retirer la localisation arrière-plan ; demander les notifications ; justifier chaque permission | **P1** | Revue Play + test Android 14/15/16 |
| 24 | Sauvegarde Android | ⚠️ vie privée | `Manifest:15` `allowBackup="true"` expose les données santé | `allowBackup=false` ou règles d'exclusion + chiffrement | **P1** | Revue de sécurité |
| 25 | Cible Play | ⚠️ non publiable | `targetSdk 35` ; **API 36 exigé depuis le 31/08/2026** | Cibler 36, traiter les changements de comportement | **P1** | Smoke tests Android 16 |
| 26 | Dépendances | ⚠️ | Health Connect **alpha07** alors que **1.1.0 est stable** (nov. 2025) ; Compose BOM 2024.06 ancien ; WorkManager/Health non utilisés ; `proguard-rules.pro` référencé mais absent (bloquera R8) | Montées de version contrôlées, catalogue Gradle, règles R8 | **P2** | Build release |
| 27 | Architecture | ⚠️ | 1 module, UI en 1 fichier de 394 lignes, pas de DI, pas de navigation, chaînes en dur (FR), pas de a11y | Modularisation + design system (CDC §4 et §6) | **P2** | Lint, tests UI |
| 28 | Base de données | ⚠️ | 1 entité, `exportSchema=false`, aucune migration, aucune trace de points | Schéma complet versionné (CDC §6.4) | **P2** | Tests de migration |
| 29 | Ski de randonnée | ❌ absent | Pas dans `SportDiscipline` | Moteur dédié (CDC M12) | **P2** | Traces réelles de ski de rando |
| 30 | Tests | ⚠️ trop peu | 3 tests ; `Test:36` **valide les POI fictifs** (`assertEquals(4, pois.size)`) | Pyramide de tests (CDC §8) ; supprimer les assertions sur du fictif | **P2** | — |
| 31 | README | ⚠️ trompeur | Annonce « Persistence locale », « Service GPS avant-plan », « recalage MNT » comme livrés | Réécrire avec l'état réel | **P3** | Relecture |

### 4.3 Ce qui est sain (réutilisable)

| Élément | Verdict | Réemploi |
|---|---|---|
| `energyCostSlope` / `computeVapMps` (Minetti 2002) | ✅ formule exacte (polynôme de degré 5) ; vérifié : coût à plat = 3,6 ; +15 % → 7,417 ; −10 % → 2,152 ; minimum ≈ 1,80 vers −20 % | Module `:sports-engine`, avec vecteurs de test ; supprimer le plancher 1,2/1,8 non sourcé |
| `sessionRpeLoad` | ✅ trivial et correct | Repris |
| `computeTrimp` | 🟡 à corriger (sexe) | Repris après correction |
| `evaluateReadiness` | 🟡 structure utile (signaux utilisés / manquants / explication) | Repris, score initial supprimé |
| `classifySlope` (seuils paramétrables) | ✅ | Repris, seuils persistés |
| `haversineMeters`, `isInsidePrivacyZone` | ✅ | Repris |
| `AltyoTheme` (4 palettes) | ✅ base de design tokens | Étendu (typographie, formes, états) |
| Modèles (`AthleteProfile.missingFields()`, `EquipmentItem.wearRatio`) | 🟡 bonne idée, trop plat | Modèle V3 enrichi |
| Test VAP | ✅ | Conservé |

### 4.4 Couverture du CDC (réelle)

| Module CDC | Prototype HTML | Projet Android |
|---|---|---|
| A Plans d'entraînement | 🟡 gabarits | ❌ 3 séances de démo |
| B Coach conversationnel | 🟡 mots-clés + mémoire CRUD | 🟡 mots-clés, mémoire non affichée |
| C Charge / readiness / débrief | ✅ (formules à corriger) | 🟡 fonctions isolées, non reliées aux activités |
| D Carto 2D/3D | 🟡 pseudo-3D | ❌ |
| E Synergie carto-coaching | ❌ catalogue fictif | ❌ |
| F GPS, GPX/FIT/TCX, connecteurs | 🟡 GPX/TCX | ❌ GPS · 🟡 GPX (non compilable) |
| G Analyse avancée / matériel / multisport | 🟡 | 🟡 affichage matériel |
| H UX / médias 9:16 | ✅ canvas | 🟡 palettes · ❌ média |
| I Architecture / perf | n/a | 🟡 squelette |
| Ski de randonnée (V2.3) | ❌ | ❌ |

**Estimation globale du projet Android : 10 à 15 % du périmètre fonctionnel, 0 % du critère « stable »** (il ne démarre pas).

---

## 4bis. Analyse de l'ergonomie et de la modernité

| Axe | Constat | Recommandation |
|---|---|---|
| Navigation | HTML : 7 onglets horizontaux défilants. Android : 4 onglets + puces de thème en tête de liste | Barre à 5 entrées + bouton central « Enregistrer » ; réglages hors flux principal (CDC §4.2) |
| Écran d'enregistrement | Inexistant | Priorité n°1 : gros chiffres, gants, écran verrouillable, pas de menus (CDC M1, §4.3) |
| Densité | HTML très dense (cartes de formules, 6 KPI) | Accueil = 1 réponse « que faire aujourd'hui ? », détails à la demande |
| Thèmes | 4 palettes solides, **mais incohérentes entre HTML et Android** (ex. Alpine : accent orange `#FF5A1F` dans le HTML, bleu `#38BDF8` dans `AltyoTheme.kt`) | **Laisser l'utilisateur choisir sa palette** (CDC M15-04) avec garde-fou de contraste ; conserver les 4 thèmes, ajouter couleurs dynamiques Material You et mode auto ; contraste AA vérifié |
| Personnalisation | Seuils de pente, champs affichés | Étendre : tableaux de bord à widgets, pages de champs d'enregistrement, zones, unités, ton du coach |
| Accessibilité | Aucune (labels, tailles, TalkBack) | Exigence transversale (CDC §5.6) |
| États vides / erreur | Bandeau d'alerte efficace dans le HTML | Généraliser : vide, chargement, erreur, hors-ligne, permission refusée |
| Langue | FR en dur | `strings.xml` FR + EN dès le départ |

---

## 5. Risques et contraintes externes (vérifiés)

| Sujet | Constat vérifié | Conséquence pour ALTYO |
|---|---|---|
| **Cible Play** | Google Play exige **API 36 (Android 16)** pour les nouvelles applis et mises à jour **depuis le 31/08/2026** (extension possible jusqu'au 01/11/2026, déjà échue) — [Google Play Help](https://support.google.com/googleplay/android-developer/answer/11926878?hl=fr) · [developer.android.com](https://developer.android.com/google/play/requirements/target-sdk) | Le ZIP (cible 35) ne pourrait pas être publié : `targetSdk 36` obligatoire |
| **Garmin** | Programme développeur Garmin Connect : accès **réservé à un usage professionnel**, gratuit pour les développeurs approuvés ; l'examen de **nouvelles demandes d'accès API a été suspendu** pendant la refonte du programme ; une API « personnelle » en lecture seule est rapportée par des sources tierces — [Garmin Developers](https://developer.garmin.com/gc-developer-program/overview) · [forum Garmin](https://forums.garmin.com/developer/fit-sdk/f/discussion/435484/developer-onboarding-blocked/2054626) · [the5krunner](https://the5krunner.com/2026/09/14/garmin-developer-api-access-paused/) | **Ne pas bâtir de promesse sur l'API Garmin.** Voie réelle : import de fichiers FIT/GPX + Health Connect ; export de séances en fichier FIT |
| **Strava** | L'accord API interdit l'usage des données Strava pour l'**entraînement de modèles d'IA** ; les données d'autres utilisateurs ne peuvent pas être affichées ; l'inférence par LLM n'est **pas clairement tranchée** ; des abonnements apparaissent pour certains niveaux d'API (juin 2026) — [Accord API Strava](https://www.strava.com/api-agreement) · [forum développeurs](https://communityhub.strava.com/developers-api-7/ai-inference-with-strava-data-is-it-prohibited-under-the-new-api-agreement-13256) | Strava facultatif, **import uniquement pour l'utilisateur lui-même**, **jamais transmis au coach LLM** sans confirmation écrite de Strava |
| **Tuiles OSM** | La politique d'usage **interdit le téléchargement massif / la mise en cache hors-ligne** sur les serveurs de tuiles OSM — [OSMF](https://operations.osmfoundation.org/policies/tiles/) | Le fond « OpenStreetMap » hors-ligne doit venir d'un **fournisseur de paquets de tuiles** ou d'un hébergement propre (PMTiles). Vérifier les conditions IGN sur [geoservices.ign.fr/usages](https://geoservices.ign.fr/usages) (non confirmées ici) |
| **MapLibre 3D** | Le terrain 3D (`raster-dem`) existe sur le Web ; pour **MapLibre Native Android**, le support complet est **non confirmé** : la table de la spécification de style le marque non supporté (issue #252), des contributeurs y travaillent, des forks tiers existent — [spec terrain](https://maplibre.org/maplibre-style-spec/terrain/) · [newsletter mars 2026](https://maplibre.org/news/2026-04-01-maplibre-newsletter-march-2026/) | **Spike obligatoire** avant tout engagement ; plan B prévu (§5.4) |
| **Health Connect** | Version **1.1.0 stable** publiée en nov. 2025 — [Android Developers Blog](https://android-developers.googleblog.com/2025/11/health-connect-jetpack-v110-is-now.html) | Passer de `alpha07` à la version stable |
| **Android 14+ services premier plan** | Un service de type `location` exige la permission de localisation accordée **au démarrage** et un démarrage depuis un contexte autorisé ; fabricants (Xiaomi, Huawei, Samsung…) tuent les services | Conception défensive du recorder (CDC M1), guide « autorisations constructeur » dans l'appli |
| **RGPD / santé** | Sommeil, VFC, douleurs = données de santé ; le LLM reçoit des données personnelles | Consentement explicite, minimisation, pseudonymisation, droit à l'effacement (CDC §3.15) |

### 5.4 Options cartographiques (décision à prendre après spike)

| Option | Relief 3D | Hors-ligne | Coût / licence | Risque |
|---|---|---|---|---|
| **A. MapLibre Native Android** (recommandée par les CDC) | À valider (natif non confirmé) | Oui (paquets de tuiles) | Libre | Le 3D peut manquer ; fork ou attente |
| **B. MapLibre GL JS dans une WebView** pour la seule vue 3D, MapLibre Native pour la 2D | **Oui** (terrain + hillshade) | Tuiles locales via serveur interne | Libre | Perf WebView, complexité de pont, batterie |
| **C. Mapbox Maps SDK Android** | Oui, mature | Oui | Commercial, facturation à l'usage | Dépendance + coûts ; contredit « gratuit pendant les tests » |
| **D. Rendu 3D maison** (OpenGL/Filament sur MNT + texture) | Oui | Oui | Libre | Effort élevé |

**Décision proposée :** *spike* de 2 semaines sur **A**, avec **B** comme repli ; critères d'acceptation dans le CDC §3.8.

---

## 6. Stratégie : refondation structurée plutôt qu'extension

Les CDC demandent de « ne jamais reconstruire depuis zéro ». L'audit montre pourtant que le projet Android :
- ne compile pas, n'a ni GPS ni persistance câblée ni carte ;
- ne contient que ~600 lignes de logique pure réutilisable.

**Position :** appliquer l'esprit de la règle (ne pas perdre ce qui marche, ne pas jeter les décisions déjà prises), pas la lettre. Concrètement :

1. **Conserver** : identifiant `fr.altyo.app.v2` (ou le renommer une seule fois, avant toute publication), moteur déterministe (corrigé), 4 thèmes, modèles, tests existants valides, noms d'entités du CDC §13.
2. **Réécrire** : structure du projet (modules), UI, état, persistance, service GPS, parseurs.
3. **Isoler** la logique sportive dans un module Kotlin **pur JVM** (testable sans Android, portable KMP).
4. **Documenter** la décision dans `ANOMALIES_ET_CORRECTIONS.md` et `ARCHITECTURE_TECHNIQUE.md`.

---

## 7. Plan d'action recommandé (ordre)

1. **Lot 0 – Baseline (1 sem.)** : projet qui compile, CI, wrapper, `targetSdk 36`, étiquetage des données de démo. *Gate : build vert sur machine vierge.*
2. **Spike GPS (1 sem.)** : recorder minimal sur 3 téléphones réels. *Gate : 0 point perdu sur kill + écran éteint 3 h.*
3. **Spike 3D (2 sem.)** : une vraie trace + un MNT sur un téléphone milieu de gamme. *Gate : critères §3.8 du CDC.*
4. Puis lots 1 à 10 du CDC V3 (§9), chacun avec ses critères d'entrée/sortie.

Questions ouvertes à trancher par vous : voir CDC V3 §11.

---

## 8. Sources externes consultées

- Google Play – exigences de niveau d'API cible : <https://support.google.com/googleplay/android-developer/answer/11926878?hl=fr> · <https://developer.android.com/google/play/requirements/target-sdk>
- Garmin Connect Developer Program : <https://developer.garmin.com/gc-developer-program/overview> · <https://developer.garmin.com/gc-developer-program/training-api>
- Garmin – pause des nouvelles demandes (forum) : <https://forums.garmin.com/developer/fit-sdk/f/discussion/435484/developer-onboarding-blocked/2054626>
- Strava – accord API : <https://www.strava.com/api-agreement> · discussion IA : <https://communityhub.strava.com/developers-api-7/ai-inference-with-strava-data-is-it-prohibited-under-the-new-api-agreement-13256>
- OSMF – politique d'usage des tuiles : <https://operations.osmfoundation.org/policies/tiles/>
- IGN – usages : <https://geoservices.ign.fr/usages>
- MapLibre – terrain 3D : <https://maplibre.org/maplibre-style-spec/terrain/> · <https://maplibre.org/news/2026-04-01-maplibre-newsletter-march-2026/>
- Health Connect Jetpack 1.1.0 : <https://android-developers.googleblog.com/2025/11/health-connect-jetpack-v110-is-now.html>

*Les points issus de recherches web (Strava, Garmin, MapLibre) sont des informations évolutives : à reconfirmer sur les pages officielles avant décision.*
