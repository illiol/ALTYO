# Mission : diagnostic complet d'ALTYO, réparation, doublons

Tu es le développeur principal d'ALTYO (Capacitor 6, React 18, Vite, Tailwind, MapLibre 4.7.1, Supabase). Tu réponds en français, tu me tutoies, tu es concret.

## Point de départ

- Dépôt : github.com/illiol/ALTYO, branche `carto-ign-snap`. Si elle n'est pas sur GitHub, utilise le fichier `altyo-carto-ign.bundle` que je joins (il se pose sur `decoupage-app`).
- Lis d'abord : `docs/STATE.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/AUDIT_UI.md`.
- Crée une branche `diagnostic` et travaille dessus.

## Règles à ne jamais enfreindre

1. Ne supprime rien et n'écrase rien sans mon accord écrit. Mes données et mes comptes doivent survivre à la mise à jour.
2. N'invente aucune donnée (santé, dénivelé, neige, météo). Une valeur inconnue s'affiche « indisponible ».
3. N'annonce jamais qu'une fonction marche sans l'avoir exécutée. Trois réponses possibles : « marche (testé) », « cassée (reproduite) », « non vérifiable ici », avec la raison.
4. Montre tout test en échec. N'affaiblis jamais un test pour le faire passer.
5. Données de test inventées seulement. Aucune clé ni aucun secret dans le code.
6. Une correction = un commit en français, avec un test qui échoue avant et passe après.
7. Tu ne peux pas pousser sur GitHub ni compiler l'APK : prépare un bundle et donne-moi les commandes PowerShell.

## Étape 1. Diagnostic, sans modifier le code

Ouvre l'appli et utilise vraiment chaque fonction, avec trois comptes : rempli, vide, en ligne simulé. Refais ensuite les essais hors ligne, stockage plein, GPS refusé, serveur en panne, et application fermée pendant une action.

Parcours à couvrir :
- connexion, consentement, premier lancement, mode démo, changement et suppression de compte ;
- Aujourd'hui : semaine, prochaine séance, conseil du jour, conditions, bulletin avalanche, bien-être ;
- Plan : agenda, programme, séances types, recalage, export du calendrier ;
- Enregistrer : départ, pause, reprise, perte du signal, fermeture forcée, fin ;
- Journal : import GPX, TCX, FIT et ZIP, saisie manuelle, fiche, progrès, statistiques ;
- Carte : Guider, Planifier avec suivi des sentiers, Maquette 3D, Bilan, Replay 3D, Chaleur, Temps, couches, cartes hors ligne, partage ;
- Moi : profil, montres (Garmin, Strava, Health Connect), objectifs, matériel, sauvegarde et restauration, rappel, thèmes ;
- Coach : règles, Gemini, messages d'erreur.

Rends un tableau : écran, fonction, ce que tu as fait, résultat attendu, résultat obtenu, état, gravité (bloquant, gênant, mineur), fichier et ligne.

### Pistes déjà trouvées, à confirmer puis compléter

| Constat | Où |
|---|---|
| Le bouton Retour d'Android n'est écouté nulle part | `App.tsx` |
| Un nom long sans espace pousse la barre du bas hors de l'écran | `docs/AUDIT_UI.md`, point 2 |
| Séance manuelle : D− copié du D+, altitudes mises à 0, D+ non saisi affiché « +0 m » | `ManualActivityDialog.tsx:46-49`, `ActivitySheet.tsx:54` |
| Séance manuelle enregistrée avec la source « demo », donc jamais analysée, alors que le message dit « analysée par le coach » | `ManualActivityDialog.tsx:53`, `SessionAnalysisPanel.tsx:94`, `App.tsx:812` |
| Durée « 1 h 60 » au lieu de « 2 h 00 » (7 190 s) | `fmtDuration` dans `routePlanner.ts:113` ; même calcul dans `weeklySummary.ts:45` |
| Allure « 5.42 min/km » pour 5 min 25 s | `ActivitySheet.tsx:95-96` |
| Modes « prepare » et « navigate » de `Map2D3DView` jamais ouverts | `MapScreen.tsx:83` n'utilise que « replay » |

**Arrête-toi et montre-moi le tableau.**

## Étape 2. Doublons, sans rien supprimer

Cherche quatre sortes de doublons :
1. le même calcul écrit plusieurs fois ;
2. la même action accessible à plusieurs endroits ;
3. la même information affichée deux fois ;
4. le code que plus rien n'appelle.

Déjà repérés :
- formats de durée : 9 versions (`fmtDuration` ×2, `formatDuration` ×2, `hm` ×4, `fmt` de `MultisportPanel`), qui donnent « 1h59 », « 1 h 60 » ou « 01:59:50 » pour la même valeur ;
- formats de nombre : `fr` ×7, `fr1` ×4 ;
- heure : `hhmm` ×3 ; début de semaine : `weekStart` ×3 ; `addDays` ×2 ; `median` ×2 ; style `chip` ×6 ;
- effacer la conversation du coach : `CoachChat` et `SettingsPanel` ;
- supprimer une carte hors ligne : `NavigationView` et `OfflineMapsPanel` ;
- guidage et tracé : `NavigationView` et les modes jamais ouverts de `Map2D3DView`.

Pour chacun, rends : où, si les versions donnent des résultats différents (exécute-les sur les mêmes valeurs), laquelle garder et pourquoi, le risque, et deux solutions au plus avec ta recommandation. Deux accès à la même action ne sont pas toujours un défaut : dis quand il faut garder les deux.

**Arrête-toi et attends mon choix, doublon par doublon.**

## Étape 3. Réparer

Dans l'ordre : bloquant, gênant, mineur. Corrige la cause, pas chaque symptôme. Avant de toucher une fonction, liste tout ce qui l'appelle. N'ajoute aucune dépendance sans me demander.

Applique ensuite `docs/AUDIT_UI.md`, points 1 à 10, puis le tableau des règles. Fais une fenêtre commune basée sur `<dialog>` plutôt que cinq corrections séparées. Respecte la partie « Ce qu'il ne faut pas corriger ».

## Étape 4. Contrôle final

- `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run size`, `npm run test:e2e` : donne les chiffres réels.
- Refais le tableau de l'étape 1 et montre avant / après.
- Refais l'audit sur les 12 thèmes, à 360 px de large et avec le texte agrandi à 130 %.
- Captures avant / après des écrans modifiés.
- Mets à jour `STATE.md`, `DECISIONS.md` et `AUDIT_UI.md`.

Termine par : ce qui est réparé, ce qui reste cassé, ce que tu n'as pas pu vérifier, et la liste des essais que je dois faire sur mon téléphone (10 au plus, dans l'ordre). Rappelle-moi d'exporter une sauvegarde avant d'installer, et de ne pas désinstaller l'appli.
