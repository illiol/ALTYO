# Audit ALTYO — Étape 0 (sans modification)

Date : 14/12/2026. Périmètre : V4.6 d'origine (zip `ALTYO-V4.6-GitHub-Ready`), version de travail **V4.7** (= V4.6 + corrections + apports V7) et V7 (zip `ALTYO-V7-Gemini`).
Règle appliquée : aucun fichier du projet modifié pendant cet audit ; seul ce rapport a été ajouté.

> **Important :** la V4.7 existe déjà. Elle a été produite avant cet audit, à la demande de l'utilisateur, dans une autre conversation. Le cahier des charges considère la V4.6 comme référence figée : le tableau de non-régression ci-dessous compare donc **V4.6 d'origine → V4.7**. Le zip V4.6 d'origine est intact et sert de sauvegarde.

Légende des tests : ✅ réussi (avec preuve) · ❌ échoué · ⛔ bloqué · ⬜ non exécuté.

---

## 1. Architecture

| Élément | Constat |
|---|---|
| Langage / framework | TypeScript, React 18, Vite 5, Tailwind 3 |
| Mobile | Capacitor 6 (Android uniquement), plugins `@capacitor/app`, `@capacitor/browser` (ajoutés en V4.7) |
| Carte | MapLibre GL 4.7.1, relief via les tuiles Terrarium (AWS) |
| Données | `localStorage` d'abord (hors-ligne), synchronisation optionnelle avec Supabase (PostgreSQL + RLS) |
| Backend | Edge Functions Supabase (Deno) : `strava-oauth`, `strava-sync`, `gemini-coach` (V4.7) ; `wearables-oauth`, `wearables-webhook` (V4.6, ébauches non fonctionnelles) |
| Tests | Vitest + jsdom (8 tests) + 1 test Node pour la conversion Strava |
| CI | GitHub Actions : tests → build web → `cap sync` → APK debug (+ release signée si secrets) |
| Taille | `App.tsx` = environ 2 400 lignes (monolithe) ; bundle JS de 1,33 Mo (dont MapLibre, environ 0,8 Mo) |

## 2. Inventaire des fonctionnalités et non-régression

### 2.1 Fonctions de la V4.6 (référence)

| # | Fonction (V4.6) | V4.6 d'origine | V4.7 | Preuve V4.7 |
|---|---|---|---|---|
| 1 | Mode Démo isolé | ✅ | ✅ (+2 séances, dont 1 « aujourd'hui ») | test unitaire + parcours navigateur |
| 2 | Compte local hors-ligne (e-mail + code) | ✅ | ✅ inchangé | code identique |
| 3 | Compte en ligne Supabase (e-mail/mot de passe) | ⬜ jamais testé | ⬜ (pas de projet Supabase disponible) | — |
| 4 | Navigation 5 onglets + sous-vues | ⚠️ risque de plantage (`SPORTS_CATALOG.map` sur un objet) | ✅ | les 15 écrans parcourus sans erreur JS |
| 5 | Cockpit Accueil (séance du jour, forme /100, ACWR, alertes) | ✅ | ✅ | capture |
| 6 | Import GPX/TCX (splits, D+, km-effort, empreinte) | ✅ (tests en échec : environnement) | ✅ | test unitaire |
| 7 | Saisie manuelle d'activité | ✅ | ✅ inchangé | code identique |
| 8 | Générateur de plan multi-semaines périodisé | ✅ | ✅ (identifiants de séance → UUID) | test unitaire |
| 9 | Bibliothèque de séances types → ajout au lendemain | ✅ | ✅ (identifiant → UUID) | parcours navigateur |
| 10 | Agenda, validation de séance | ✅ | ✅ | parcours navigateur |
| 11 | Coach adaptatif à règles (recommandation acceptée/refusée) | ✅ | ✅ inchangé | test unitaire |
| 12 | Styles de coaching (5) | ✅ | ✅ | capture |
| 13 | Charge & stats (CTL/ATL/TSB/ACWR) | ✅ (test faux, daté) | ✅ | test unitaire |
| 14 | Bien-être (fatigue, sommeil, courbatures…) | ✅ | ✅ inchangé | parcours navigateur |
| 15 | Objectifs + mise à jour automatique | ✅ | ✅ | test unitaire |
| 16 | Sauvegarde/restauration JSON | ✅ | ✅ inchangé | code identique |
| 17 | Carte 2D/3D, replay, comparaison de 2 traces, couleur par pente/FC/vitesse | ❌ **fond de carte jamais affiché** (rendu bloqué) | ✅ rendu débloqué, demande de tuiles prouvée | test navigateur : 22 tuiles de fond + 9 de relief demandées |
| 18 | Fonds Topo / OSM / Satellite | ❌ (voir 17) | ✅ + Plan IGN et Photo IGN | idem (affichage réel ⬜ : hôtes bloqués ici) |
| 19 | Panneau des 13 connecteurs montres (import fichier + guide d'export) | ✅ import fichier ; ❌ boutons OAuth inopérants | ✅ import fichier ; bouton OAuth réservé à Strava (seul circuit complet) | code |
| 20 | Synchronisation cloud activités/séances/profil | ❌ séances rejetées ou dupliquées, erreurs masquées | ✅ code corrigé, ⬜ non testé en réel | — |
| 21 | Politique de confidentialité intégrée | ✅ (EN, centrée sur Garmin) | ✅ (FR, conforme aux fonctions réelles) | — |
| 22 | Export de l'APK via GitHub | ❌ **tests en échec → aucun APK** | ✅ | `npm test` OK, APK compilé localement |

**Fonctions retirées par la V4.7 : aucune.** Diff complet : `App.tsx` −7 / +133 lignes, et les 7 lignes retirées sont les corrections ci-dessus. Seule exception de comportement : les boutons « OAuth » des marques autres que Strava ont été masqués. Ils ouvraient une adresse de retour invalide (`https://localhost/oauth/callback`) et ne pouvaient pas aboutir. → **À valider par l'utilisateur.**

### 2.2 V7 et V4.6 : les fonctions « perdues »
La V7 (générée par Gemini) était une **réécriture minimale** de 17 fichiers : un écran, la carte 3D, une connexion Google, un bouton Strava, un Garmin factice et une analyse Gemini. Elle avait perdu **toutes** les fonctions 1 à 22 ci-dessus sauf la carte. La V4.7 repart de la V4.6 et reprend les 3 apports utiles de la V7 : Strava (réécrit), Gemini (réécrit et sécurisé), Google (réécrit). → La perte de fonctions signalée par l'utilisateur venait de la V7, et elle est résorbée.

## 3. Bugs et fonctions incomplètes

### Corrigés en V4.7 (déjà livrés)
1. 4 tests sur 7 en échec, donc aucun APK produit par la CI (environnement jsdom absent, test daté en dur, compte démo trop pauvre, arrondi).
2. `SPORTS_CATALOG.map` sur un `Record` : plantage de 5 listes déroulantes.
3. Synchronisation des séances : identifiants `sess_…` envoyés vers une colonne `uuid`, d'où un rejet ou une insertion sans identifiant (doublons) ; erreurs `supabase-js` jamais contrôlées.
4. Carte : `easeTo` avant l'événement `load` avec relief, ce qui bloque la file de rendu MapLibre (« Attempting to run(), but is already running ») : aucun fond de plan.
5. Script SQL non idempotent : `create policy` échouait à la 2ᵉ exécution (migration 20261213 et branche `altyo_profiles` de la 20261212). Corrigé et **testé deux fois** sur PostgreSQL 16.
6. Vitest exécutait aussi le test Deno, donc la CI échouait.

### Encore présents (à traiter)
| Gravité | Bug / manque | Preuve |
|---|---|---|
| **Haute** | **Doublons entre sources** : l'empreinte = date + nombre de points + coordonnées de départ et d'arrivée. Une même sortie importée en GPX (3 600 points) puis par Strava (allégée à 1 201 points) donne 2 empreintes différentes, donc **2 activités**. | test temporaire exécuté (et supprimé) : `…_3600_…` ≠ `…_1201_…` pour la même distance de 4,91 km |
| Haute | **Pas d'enregistrement GPS** dans l'application (aucun appel de géolocalisation dans le code). | `grep` |
| Haute | **Pas d'import FIT** (format natif Garmin/Coros/Suunto). | `grep` |
| Moyenne | Objectifs et programmes **jamais envoyés** à Supabase (seulement relus) : perdus si on change de téléphone. | `cloudSync.ts` |
| Moyenne | Health Connect : `HealthConnectBridge.kt` n'est **intégré ni au projet Android ni à un plugin Capacitor**. | arborescence |
| Moyenne | Pas de **records personnels** ni de vue « prévu vs réalisé » dédiée. | inventaire |
| Moyenne | Pause/reprise de plan après blessure : `applyUnavailabilityWindow` et `rescheduleSessionWithLoadCheck` existent dans le moteur, mais **ne sont appelées nulle part** dans l'interface. | `grep` |
| Basse | Profils locaux : le « code » est stocké en clair, et les boutons d'accès rapide connectent **sans le demander**. | `AuthGate.tsx` |
| Basse | Code mort : `src/wearables/providers/*` (normaliseurs) et tables `altyo_tracks`, `unified_*`, `altyo_wearable_connections` jamais utilisés. | `grep` |
| Basse | Séances créées avant la V4.7 (identifiants `sess_…`) : restent locales. | `cloudSync.ts` |

## 4. Intégrations : état réel

| Intégration | État | Détail |
|---|---|---|
| Supabase (auth + données) | 🟡 code prêt, ⬜ non testé | script SQL testé ✅ ; aucun projet réel |
| Strava | 🟡 code complet, ⬜ non testé | OAuth mobile → `strava-oauth` (utilisateur lu dans le jeton de session) → `strava-sync` (renouvellement d'accès, 90 jours, 10 activités par appel, curseur). Conversion testée ✅ |
| Gemini | 🟡 code complet, ⬜ non testé | appel serveur uniquement, compte en ligne obligatoire, pas de nom/e-mail/trace envoyés |
| Google (connexion) | 🟡 code complet, ⬜ non testé | PKCE + navigateur système + lien profond |
| Garmin | 🔴 API officielle absente | fonctionne via **Garmin → Strava** ou fichier GPX/TCX (FIT ❌) |
| Health Connect | 🔴 non branché | fichier Kotlin isolé |
| Tredict | 🔴 **absent** | aucune ligne de code ; connecteur MCP vu en début de conversation ≠ intégration dans l'appli |
| Polar, Coros, Suunto, Wahoo, Fitbit, Withings, Oura, Whoop, Ultrahuman | 🔴 import fichier seulement | (hors MVP) |

## 5. Sécurité, RGPD, performance

**Sécurité**
- ✅ Aucun secret dans l'APK. Vérifié : le code ne lit que des variables `VITE_*` publiques par nature (URL et clé anon Supabase, identifiants clients OAuth), et le bundle compilé ne contient aucun motif de clé secrète (`AIza…`, `service_role`, `client_secret`). La CI ne transmet plus que les 3 variables utiles ; les 10 `VITE_*_CLIENT_ID` des autres marques sont encore lues par le code, mais ne servent plus.
- ✅ Clés Gemini et Strava uniquement dans les secrets Supabase ; jetons Strava illisibles par l'appli (politique RLS retirée).
- ✅ Les fonctions vérifient l'utilisateur à partir du jeton de session (V4.6 : `state = userId`, falsifiable).
- ⚠️ `wearables-oauth` (V4.6) reste vulnérable s'il est déployé : il est marqué « ne pas déployer ».
- ⚠️ Inscription sans confirmation d'e-mail recommandée dans la fiche (pour la bêta) : n'importe qui ayant l'APK peut créer un compte.

**RGPD**
- Données de santé (FC, douleurs, sommeil) = catégorie particulière (art. 9) : il faut un **consentement explicite** recueilli dans l'appli. Aujourd'hui il n'y a qu'une politique de confidentialité, **pas d'écran de consentement**. → à ajouter.
- Hébergement Supabase à choisir en UE (instruction dans la fiche).
- Gemini : texte de difficulté potentiellement médical, envoyé à Google. Conditions de l'offre gratuite **non vérifiables** (§7).
- Droit à l'effacement : pas de bouton « supprimer mon compte » → à ajouter.

**Performance**
- Traces allégées à 900 points pour le replay, 1 500 pour l'import Strava : OK.
- Bundle de 1,33 Mo en un seul fichier : charger la carte à la demande (`import()` dynamique) accélérerait le démarrage.
- Tout l'espace de travail est réécrit dans `localStorage` à chaque changement : limite d'environ 5 à 10 Mo, **risque réel au-delà de quelques centaines d'activités avec traces**. → passer à IndexedDB ou au stockage de fichiers Capacitor (étape 1).

## 6. Décision : GPS en arrière-plan

Constat : **il n'existe aucun enregistrement GPS aujourd'hui.** Sur Android, un suivi fiable écran éteint exige un **service de premier plan** (notification permanente), la permission de localisation adaptée et, sur beaucoup de marques (Xiaomi, Huawei, Samsung…), de désactiver l'optimisation de batterie. Le plugin officiel `@capacitor/geolocation` : documentation **non consultable** ici (capacitorjs.com bloqué). À ma connaissance, il ne gère pas l'arrière-plan, mais c'est **à vérifier**.

| Option | Effort | Risque | Impact sur l'existant |
|---|---|---|---|
| **A. Capacitor + plugin communautaire d'arrière-plan** (ex. `@capacitor-community/background-geolocation`, service de premier plan) | 3 à 5 j | Moyen : dépend de la maintenance du plugin et des marques de téléphones | Aucun : les points GPS alimentent le format `TrackPoint` / `ActivityRecord` existant |
| **B. Capacitor + plugin commercial** (ex. Transistorsoft) | 2 à 3 j | Faible techniquement ; **licence payante en production Android** (prix à vérifier) | Aucun |
| **C. Capacitor + plugin natif maison** (Kotlin, `FusedLocationProvider` + service de premier plan) | 7 à 10 j | Moyen : à tester sur appareils réels, maintenance à notre charge | Aucun, contrôle total sur la batterie et le filtrage |
| **D. Passer à React Native / Expo ou Flutter** | 4 à 8 semaines | **Élevé** : réécriture des 2 400 lignes de l'interface et de la carte, régressions | Fort : seule la logique métier (`lib/`) est réutilisable |

**Recommandation : A**, en gardant **C** en repli si les essais terrain échouent. D n'apporte rien sur le GPS qui justifie de réécrire une appli fonctionnelle. Les plugins et leur maintenance n'ont **pas** pu être vérifiés en ligne (GitHub et npm non consultés pour ce point). **→ Décision à prendre par l'utilisateur.**

## 7. Conditions des API

| API | Vérifiée ? | Ce qui a pu être établi |
|---|---|---|
| Strava (accès au-delà d'un athlète, limites, données et IA) | ⛔ **non vérifiable** : strava.com bloqué | À lire par l'utilisateur : strava.com/legal/api (§ IA) et la page « rate limits ». Points connus mais non vérifiés : capacité limitée au propriétaire pour une nouvelle appli ; usage des données avec une IA encadré. **Bloquant possible pour « Gemini + activités Strava ».** |
| Gemini (offre gratuite, quotas, données, RGPD) | ⛔ **non vérifiable** : ai.google.dev bloqué | À lire : ai.google.dev/gemini-api/terms (« Unpaid Services », restrictions UE) et /pricing, /rate-limits. |
| Health Connect | ✅ **vérifiée** (developer.android.com) | Permissions : `READ_EXERCISE`, `READ_HEART_RATE`, et pour les traces GPS `READ_EXERCISE_ROUTES` (pluriel en lecture, d'après le guide des routes ; le tableau des types écrit le singulier, **constante SDK à confirmer**). Lire une trace impose aussi la permission « exercice ». **Les traces créées par une autre appli (Garmin, Samsung…) ne sont pas lisibles en arrière-plan** : il faut une action de l'utilisateur dans l'appli, avec une autorisation ponctuelle. Arrière-plan : `READ_HEALTH_DATA_IN_BACKGROUND` ; plus de 30 jours d'historique : `READ_HEALTH_DATA_HISTORY`. Publication sur Play : **déclaration d'accès obligatoire dans la Play Console** (sinon erreur « special approval »). |
| Google Play (politique Health Connect) | ⛔ support.google.com bloqué | — |
| Garmin (programme développeur) | ⛔ developer.garmin.com bloqué | — |

## 8. Coûts et limites des offres gratuites

⛔ Pages tarifaires **non consultables** (supabase.com, ai.google.dev bloqués). À vérifier par l'utilisateur ; ordres de grandeur connus mais **non vérifiés** :
- **Supabase Free** : base de données de quelques centaines de Mo, quotas d'utilisateurs et d'appels de fonctions largement suffisants pour 50 testeurs, **projet mis en pause après environ 7 jours d'inactivité**, e-mails d'authentification très limités. Pro : environ 25 $/mois.
- **Gemini** : offre gratuite avec quotas journaliers ; données potentiellement utilisées par Google. Offre payante facturée au million de jetons (coût faible pour 50 testeurs).
- **GitHub Actions** : gratuit pour les dépôts publics, quota de minutes pour les privés.
- **Google Play** : 25 $ une fois ; compte personnel récent : test fermé avec 12 testeurs pendant 14 jours avant la production (à vérifier).
- **Tuiles** : IGN Géoplateforme gratuite ; OSM et OpenTopoMap **non destinés à un usage applicatif intensif** (politique d'usage) → privilégier IGN, ou un fournisseur avec clé, au-delà de la bêta.

## 9. Plan détaillé de l'étape 1 (GPS, import, historique)

| Lot | Contenu | Critère d'acceptation | Mode de test |
|---|---|---|---|
| 1.1 Anti-doublons multi-sources | Détection par **heure de départ (±2 min) + distance (±5 %) + sport**, en plus de l'empreinte ; fusion en gardant la trace la plus dense | **0 doublon sur 50 activités issues de 2 sources** (GPX montre + Strava) | test automatique avec jeu de 50 paires générées ✅ possible ici |
| 1.2 Import FIT | SDK officiel Garmin `@garmin/fitsdk` (npm, à vérifier) → même modèle `ActivityRecord` | 10 fichiers FIT réels (Garmin, Coros, Suunto) importés avec distance à ±1 % de l'appli d'origine | automatique sur fichiers fournis par l'utilisateur |
| 1.3 Import Strava robuste | Pagination complète, reprise après la limite de 429 requêtes, journal d'import | **100 activités importées sans erreur** | ⬜ par l'utilisateur (compte Strava réel), protocole fourni |
| 1.4 Stockage local | Migrer `localStorage` → IndexedDB (ou fichiers Capacitor) avec migration automatique des données existantes | 500 activités avec traces sans perte ; données V4.6/V4.7 reprises | automatique |
| 1.5 Enregistrement GPS | Option retenue au §6 ; démarrage/pause/reprise, sauvegarde toutes les 30 s, gestion de la perte de signal, autopause | **sortie de 60 min en arrière-plan écran éteint** : ≤ 1 trou > 30 s, distance à ±3 % d'une montre | ⬜ **protocole terrain pour l'utilisateur** (pas d'appareil ici) |
| 1.6 Historique | Liste filtrable, records personnels (5 km, 10 km, semi, D+ max…), prévu vs réalisé par semaine | records recalculés correctement sur le jeu de test | automatique |
| 1.7 Non-régression | Le tableau §2.1 rejoué intégralement | **100 % des lignes ✅ ou justifiées** | automatique + parcours navigateur |
| 1.8 Suivi | Création de `PROJECT_STATUS.md` | à jour à chaque lot | — |

Ordre proposé : 1.7 (filet de sécurité) → 1.1 → 1.4 → 1.2 → 1.6 → 1.3 → 1.5. Le GPS vient en dernier parce qu'il dépend de la décision §6 et des tests terrain.

---

## Synthèse

**Diagnostic.** La V4.6 est riche (22 fonctions), mais elle **ne pouvait pas produire d'APK** (tests en échec) et sa **carte n'affichait jamais de fond de plan**. Sa synchronisation cloud était défectueuse et ses connecteurs montres n'étaient que des façades. La V7 avait perdu presque tout. La **V4.7** conserve 100 % des fonctions de la V4.6, corrige ces défauts et ajoute Strava, Gemini et Google. Mais **rien de ce qui touche au serveur n'a encore été testé en réel**, faute de projet Supabase et de clés. Manques majeurs pour le MVP : **enregistrement GPS, import FIT, anti-doublons multi-sources, Health Connect, consentement RGPD explicite, suppression de compte, stockage local limité.**

**Recommandation GPS.** Rester sur **Capacitor** avec un plugin d'arrière-plan (option A), et prévoir un plugin natif maison (option C) en repli. Ne pas changer de framework.

**Conditions des API.** Health Connect vérifié. **Strava, Gemini, Google Play, Garmin et les tarifs Supabase ne sont pas vérifiables depuis cet environnement** (hôtes bloqués) : ils doivent être lus par l'utilisateur avant l'étape 1, en priorité la clause IA de Strava, qui conditionne « Coach Gemini sur activités Strava ».

**Étape 1.** Lots 1.1 à 1.8 ci-dessus, dans l'ordre proposé.

**En attente de la validation de l'utilisateur avant toute modification (étape 1).**
