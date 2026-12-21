# ALTYO — État du projet

Mis à jour le 21 décembre 2026 · version 4.42.0 · branche de travail `hrv-gemini` (cartographie sur `docs/cartographie`).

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

## Reste à faire (prompt « ALTYO premium »)

| Lot | Sujet | Déjà en place | Manque |
|---|---|---|---|
| 1 | Lisibilité et navigation | navigation 5 entrées + bouton central, cibles 44 px sur la plupart des boutons, états vides partiels | textes ≥ 12 px (87 à reprendre), « Aujourd'hui » avec conditions, entrée ＋, recherche globale, fiche sommet, haptique, mouvement réduit, contraste vérifié |
| 2 | Thèmes | 7 thèmes dont Nuit rouge automatique au coucher du soleil et Plein soleil | fichiers JSON, validation de contraste, filigranes topographiques, moteur en Web Worker |
| 3 | Coach explicable | charge, ACWR, forme, zones, ressenti, plan qui s'ajuste, IA qui reformule | conseil au format « conseil · pourquoi · alternative · sources datées · actions », météo et BERA, ressenti 1 à 10 + douleur, jeux de tests par scénario |
| 4 | Carte | fonds IGN/OSM, ombrage, pentes IGN, tuiles hors ligne avec quota | légende des pentes par classes, panneau glissant, taille et date des zones hors ligne, profil synchronisé avec la carte |
| 5 | Structure et qualité | Tailwind compilé, polices embarquées, clés côté serveur, tests unitaires et e2e | découpage de `App.tsx`, IndexedDB, file de synchro hors ligne, stockage sécurisé natif, mesure du bundle |

## Prochaine étape

Valider avec Loïc la cartographie et les décisions ouvertes de `DECISIONS.md`, puis démarrer le lot 1 sur une branche dédiée.

## Fichiers clés

- `src/App.tsx` : état global et écrans.
- `src/lib/loadEngine.ts`, `coachingEngine.ts`, `sessionSteps.ts`, `feedbackAdjust.ts`, `homeSummary.ts` : calculs du coach.
- `src/lib/theme.ts`, `src/themes.css`, `src/index.css` : thèmes.
- `src/lib/cloudSync.ts`, `cloudServices.ts`, `supabase.ts` : synchronisation et appels serveur.
- `supabase/functions/_shared/gemini.ts`, `gemini-coach/index.ts` : IA.
- `.github/workflows/` : APK, fonctions, page de confidentialité.
