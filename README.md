# ALTYO v6 — Coach Sportif Intelligent Multisport & Cartographie 2D/3D

Application mobile hybride (React + TypeScript + Tailwind + MapLibre GL 3D + Capacitor Android + Supabase).

## Nouveautés v6 (templates)
- **10 templates** dans Moi › Paramètres › Apparence : Topographie, Relevé, Carbone, Fibre, Glacier, Sérac, Obsidienne, Calcaire, Filon, Névé. Les habillages et thèmes d'avant restent disponibles.
- **Aperçu** dans toute l'appli avant d'enregistrer, puis choix suivi par le compte et la sauvegarde.
- **Personnalisation écran par écran** : 15 écrans, chacun avec ses présentations et l'affichage « Classique ».
- **Nouveaux calculs** : volumes par mois, année comparée à la précédente au même jour, évolution du meilleur passage sur 10 km.
- **Carte de chaleur** (6.1.0) : hexagones ou traces lumineuses selon le template, niveaux adaptés au nombre de sorties, et « Tes parcours préférés » (parcours refaits au moins deux fois).
- **Hors ligne et retour** (6.3.0) : relief gardé avec la carte, inverser un parcours, revenir au départ par le chemin fait.
- **Carte du temps** (6.2.0) : temps par altitude ou cercles par lieu, avec le matin, l'après-midi et le soir ; la chronologie d'origine reste à un bouton.
- **Pente à venir** (6.2.0) : pendant le guidage, pente des 3 prochains kilomètres par 500 m.
- Ajouter un template : `docs/ARCHITECTURE.md`, section « Templates v6 ».

## Nouveautés V4.42 (forme, coach Gemini, connexion)
- **État de forme** : FC de repos et HRV comparées à votre référence personnelle (saisie dans le journal du jour, ou lues dans Health Connect).
- **Adaptation du plan** : les propositions du coach tiennent compte de l'état de forme et citent les données qui les motivent ; bouton « Expliquer avec le coach Gemini ».
- **Paramètres › Diagnostic** : serveur, compte, session et test du coach IA ; reprise d'un compte local dans un compte en ligne.
- **Fiabilité** : appel Gemini commun aux 3 fonctions serveur, erreurs en clair, compilation bloquée si les secrets Supabase manquent, déploiement automatique des fonctions Gemini.

## Nouveautés V4.39 à V4.41 (carte et navigation)
- **Mode plein soleil**, boutons à 48 px, bouton « Moi », centre de carte sur la dernière position connue.
- **Une seule barre de carte** (Parcours · Sortie · Historique), un seul composant « Couches », fond mémorisé.
- **Hors ligne vérifié** : cartes enregistrées relues dans le cache, écran « Cartes hors ligne », pause/compléter, zone libre (écran).
- **Guidage** : bandeau à 3 mesures au choix, profil des 5 prochains km coloré par pente, prochaine côte, verrouillage tactile, « Marquer ici », **Naviguer + enregistrer** avec un seul GPS.
- **Mode économe** : le relief 3D passe à plat si la batterie est faible ou si la carte ralentit.
- Détail et limites : `PROJECT_STATUS.md` (sections V4.39 à V4.41 et « Architecture de la carte ») ; écarts avec le cahier des charges : Annexe J.

## Nouveautés V4.6 (Ergonomie, Performance & Fluidité)
- **Navigation mobile ergonomique en 5 onglets fixes** (`Accueil`, `Plan`, `Activités`, `Forme & Coach`, `Profil`) avec sous-vues claires et zone tactile sécurisée (`safe-area-inset`).
- **Moteur cartographique 2D/3D unifié MapLibre GL** : bascule instantanée Relief 3D / Carte 2D, décimation intelligente des traces denses (900 pts max) et lecture fluide 60 FPS via `requestAnimationFrame`.
- **Cockpit Accueil** : séance du jour à valider en un geste, score d'état de forme (`/100`), alertes du Coach IA, saisie manuelle d'activité et bouton **Replay 3D** direct.
- **Synchronisation hybride & Backup JSON** : stockage hors-ligne immédiat, synchronisation cloud Supabase automatique dès que les secrets sont renseignés, mise à jour automatique des objectifs et export/restauration `.json`.

## Compilation APK sur GitHub Actions
1. Déposez l'intégralité du contenu de ce dépôt à la **racine** de votre dépôt GitHub (`package.json` et `.github/workflows/build-apk.yml` au premier niveau).
2. *(Optionnel)* Renseignez vos secrets dans **Settings > Secrets and variables > Actions** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, clés OAuth montres). Sans secrets, l'application fonctionne intégralement en mode local hors-ligne + Mode Démo.
3. Lancez le workflow **Build ALTYO APK** dans l'onglet **Actions** et téléchargez l'artefact `ALTYO-V…-debug-apk`.

## Nouveautés V4.8 (étape 1)

- Enregistrement GPS d'une sortie (Activités › « ● Enregistrer une sortie »), écran verrouillé sur Android.
- Import des fichiers FIT (Garmin, Coros, Wahoo, Suunto…).
- Anti-doublons multi-sources : même sortie importée par la montre et par Strava = une seule activité, la trace la plus précise est gardée.
- Stockage local IndexedDB (des centaines d'activités au lieu de quelques dizaines), migration automatique.
- Records personnels et bilan prévu vs réalisé (Activités › « Records & Bilan »).
- Import Strava robuste : rien de perdu en cas d'interruption, bouton « Synchroniser » pour reprendre.
- Corrections : D+ nul sur les traces de montre à 1 point/s, export JSON nommé « download » si le nom contient un accent.
- Tests : `npm test` (unitaires) et `npm run test:e2e` (navigateur). Détail et protocoles terrain dans `PROJECT_STATUS.md`.

## Nouveautés V4.7 (fusion V4.6 + V7 Gemini)
- **Connexion Strava réelle** : bouton « Connecter » (Moi → Montres) → import automatique des activités avec trace GPS (fonctions `strava-oauth` + `strava-sync`).
- **Coach IA Gemini** (Forme & Coach → Coach IA) : analyse de la dernière activité et adaptation des séances selon la difficulté décrite (fonction `gemini-coach`).
- **Corrections** : 4 tests en échec (le build GitHub ne produisait jamais l'APK), plantage potentiel des listes de sports, séances dupliquées/rejetées par la synchro cloud, erreurs Supabase invisibles, jetons montres lisibles depuis l'appli.
- **Version Play Store signée** dans le workflow (secrets `ALTYO_KEYSTORE_BASE64`, `ALTYO_KEYSTORE_PASSWORD`).

Mise en service pas à pas : voir **FICHE-MISE-EN-SERVICE.html**.

Fonctions Supabase à déployer : `strava-oauth`, `strava-sync`, `gemini-coach`.
Ne **pas** déployer `wearables-oauth` ni `wearables-webhook` (non fonctionnelles, voir l'en-tête des fichiers).

Tests : `npm test`
