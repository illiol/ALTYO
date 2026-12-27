# ALTYO — Architecture (état au 21 décembre 2026, version 4.42.0 ; numéro à jour dans `package.json`)

Application mobile de suivi d'entraînement en montagne (trail, course, vélo, ski de randonnée et de fond, natation…).
Une seule base de code web empaquetée pour Android avec Capacitor. Branche de travail : `hrv-gemini`.

## Pile technique

| Couche | Outil | Remarque |
|---|---|---|
| Interface | React 18 + TypeScript, Tailwind compilé par Vite | pas de CDN ; polices `@fontsource` (Inter, Space Grotesk) embarquées |
| Carte | MapLibre GL | fonds IGN Géoplateforme, OSM, OpenTopoMap, Esri ; relief AWS |
| Mobile | Capacitor 6 (Android) | plugins : App, Browser, Local Notifications, Background Geolocation ; plugins natifs maison `HealthConnectPlugin`, `ScreenAwakePlugin` |
| Serveur | Supabase (projet `chcinpzvzciwtlyadgya`, région eu-west-1) | Auth (e-mail, Google en PKCE), Postgres + RLS, Edge Functions Deno |
| IA | Google Gemini (offre gratuite AI Studio) | uniquement via Edge Functions, clé côté serveur |
| Tests | Vitest (87 fichiers, 554 tests) + Playwright (`tests-e2e/`, 30 contrôles) | |
| Intégration continue | GitHub Actions | APK à chaque push, déploiement des fonctions Gemini, page de confidentialité sur GitHub Pages |

Dépendances d'exécution : `@supabase/supabase-js`, `maplibre-gl`, `fit-file-parser`, `fflate`, `lucide-react`, plugins Capacitor.

## Arborescence

```
src/
  App.tsx            navigation, écrans et actions sur le plan et le journal
  hooks/             compte et données (useAccount), compte en ligne (useCloudSync), montres et services (useWatchImports), tracé d'itinéraire (useRoutePlan)
  features/          les écrans : aujourdhui, plan, journal, carte, coach, moi (l'état des formulaires reste appelé par App)
  components/        58 composants (cartes, calendrier, coach, profil…) ; map/, share/
  domain/            calculs purs testés : charge et zones (loadEngine), conseil du jour (coachAdvice), plan (coachingEngine,
                     planCalendar, planSlots, planLevel, planRecalibrate), séances (sessionSteps, sessionTips, strengthSessions),
                     avis (feedbackAdjust), accueil (homeSummary, weeklySummary, formeVerdict), objectif (targetRace)
  data/              stockage local IndexedDB (storage), catalogue des sports et séances types, compte de démonstration
  sync/              synchro en ligne (cloudSync) et sa file d'attente (pendingQueue), Garmin personnel (garminPersonal),
                     secrets dans le coffre-fort du téléphone (secureStore)
  lib/               le reste : carte, fichiers GPX/FIT, services en ligne (cloudServices : Gemini, Strava, bulletin), utilitaires
  hooks/             useRoutePlan
  tests/             tests unitaires et de composants
supabase/
  functions/         13 fonctions Edge (Gemini ×3, Strava ×5, Garmin ×2, montres ×2, suppression de compte)
  migrations/        10 migrations SQL
android/             projet Android Capacitor (+ plugins Kotlin)
tests-e2e/           parcours Playwright (non-régression, stockage, GPS)
.github/workflows/   build-apk, deploy-functions, pages-confidentialite
```

## Écrans

Barre du bas (`BottomNav`), depuis le lot 1 : **Aujourd'hui · Plan · Enregistrer · Journal · Carte**. En-tête : **Moi** (profil).
Le coach se rejoint depuis Aujourd'hui (« Demander au coach »).

| Écran | Sous-vues | Contenu principal |
|---|---|---|
| Accueil | — | Votre semaine (phrase + séance du jour + mot du coach Gemini), journal du jour, jours de la semaine, prochaine séance détaillée, état de forme, dernière activité, objectifs |
| Plan | Agenda · Programme · Séances types | calendrier mois/semaine/année, courses et générateur multi-semaines, bibliothèque de séances, calculs VMA/seuil/FTP |
| Enregistrer | — | enregistrement GPS en arrière-plan, guidage sur trace |
| Activités | Historique · Progrès · Statistiques · GPS | liste, fiche, records, comparaison de périodes |
| Carte | Parcours · Sortie · Mes traces (2 modes chacun) | 5 fonds + couches pentes, courbes, ombrage ; tuiles hors ligne ; relecture 3D |
| Coach IA | Coach IA · Bien-être | discussion Gemini, propositions d'adaptation (accepter/refuser), journal complet |
| Moi | Profil · Montres · Défis · Paramètres | repères et matériel, connexions et import, défis (cumuls), sauvegarde JSON, thème, rappel, compte, diagnostic |

Écrans d'entrée : `AuthGate` (local, e-mail, Google), `ConsentScreen` (consentement article 9), `BodyProfileScreen`.

## Templates v6

Un template = un style + une présentation par écran. Les écrans reçoivent les mêmes données qu'avant ; seule la mise en page change.

| Fichier | Rôle |
|---|---|
| `src/themes/<id>.json` | couleurs, polices, rayons, zones cardiaques, couleur des tracés, dégradé de la chaleur (`chaleur` : premier et dernier niveau) ; `node scripts/themes.mjs` régénère `src/themes.css` |
| `src/lib/templates.ts` | `BLOCKS` (écrans et présentations possibles) et `V6` (présentation de chaque écran par template) |
| `src/lib/theme.ts` | apparence enregistrée ou en aperçu (`useLook`, `useBlock`, `setPreview`, `setTheme`) |
| `src/features/templates/` | les présentations, dans un seul morceau chargé à la demande (`index.tsx`) |
| `src/lib/historyMap.ts`, `src/components/HistoryMapView.tsx` | bloc « Carte de chaleur » : calcul (`hexHeat`, `buildHeat`, `favoriteRoutes`), puis couches de la carte (`heatLayers`) |
| `src/lib/timeSpent.ts`, `src/components/TimeSpentBlocks.tsx` | bloc « Carte du temps » : temps par case de 30 m, par altitude et par moment de la journée |
| `src/lib/nextClimb.ts` (`slopeAhead`), `src/components/SlopeAhead.tsx` | bloc « Guidage » : pente moyenne par 500 m |

Ajouter un template : un JSON, une ligne dans `V6`, un libellé dans `THEME_LABEL`, une image dans `images.ts`, puis `node scripts/themes.mjs` et `npm test` (le contraste est contrôlé).

## Données

### Sur l'appareil
IndexedDB (base `altyo`, `storage.ts`) : l'espace de travail complet (profil, activités, séances, objectifs, journal
bien-être, propositions du coach), migré depuis localStorage. Les traces sont à part, une fiche par sortie sous la clé `[compte, sortie]`,
réécrites seulement si elles changent, dans la même transaction que la fiche du compte. IndexedDB aussi pour l'enregistrement GPS en cours.
localStorage : réglages et petits caches (thème, carte, zones hors ligne, discussion et mémoire du coach, analyses,
conditions du jour). Mot de passe des comptes locaux : PBKDF2 (100 000 itérations). Rien d'autre n'est chiffré.

### En ligne (comptes en ligne uniquement, RLS par utilisateur)
Tables `altyo_profiles`, `altyo_activities` (dont FC moyenne et max, traces GPS), `altyo_sessions`, `altyo_goals`.
Le journal bien-être, la FC de repos et l'HRV ne sont **pas** envoyés en ligne.

### Sources externes
| Source | Passage | Ce qui circule |
|---|---|---|
| Strava | OAuth + webhooks côté serveur | activités ; jetons uniquement côté serveur |
| Garmin | fonctions `garmin-sync`/`garmin-webhook` (désactivé par défaut) ; option « Garmin personnel » | activités .FIT |
| Health Connect | plugin natif, lecture seule | séances, FC, traces, FC de repos et HRV (31 jours) |
| Gemini | 3 fonctions Edge, uniquement sur action de l'utilisateur | résumés chiffrés, jamais nom, e-mail ou trace |
| Fonds de carte | tuiles HTTP | zone affichée, adresse IP |

## Calculs déterministes (testés, dans `src/domain`)
`loadEngine` (zones FC, TRIMP d'Edwards, CTL/ATL/TSB, ACWR, monotonie, état de forme avec FC de repos et HRV),
`coachingEngine` (plan, propositions d'adaptation), `homeSummary`, `sessionSteps` (déroulé et cibles), `feedbackAdjust`,
`performance` (VMA, seuil, FTP), `planRecalibrate`, `skiTouring`, `multisport`.
L'IA ne fait que reformuler (prompts qui interdisent d'ajouter des chiffres).

## Points faibles

1. **`App.tsx` fait encore 1 490 lignes** : navigation, import de fichiers, actions sur le plan (les écrans sont dans `src/features/`, le compte, la synchro et les montres dans `src/hooks/`).
2. ~~Copie morte `App.tsx` à la racine~~ : supprimée le 24 décembre 2026, avec tout le dossier inutilisé `src/wearables/`.
3. **Lisibilité en extérieur** : 87 textes sous 12 px (`text-[10px]` ×12, `text-[11px]` ×75) — corrigé au lot 1.
4. **Pas de météo, d'isotherme, de bulletin avalanche ni d'heure du coucher du soleil** dans les données : le prompt premium les demande pour « Aujourd'hui » et le coach (seul le texte des consignes mentionne le BERA).
5. ~~Clé « Garmin personnel » en localStorage~~ : dans le coffre-fort natif depuis le lot 5 (migration automatique).
6. **Données de santé non chiffrées sur l'appareil** ; avis après séance et journal gardés seulement en local (non sauvegardés en ligne).
7. **Consentement non révocable séparément** : retirer son accord à l'IA ou au stockage en ligne impose de supprimer le compte.
8. ~~Aucun contrôle automatique de contraste~~ (corrigé aux lots 1 et 2) : (WCAG) sur les 7 thèmes ; aucune container query ; `prefers-reduced-motion` non pris en compte ; pas de retour haptique.
9. **Stockage local non chiffré** : IndexedDB et localStorage sont lisibles par quiconque accède au téléphone déverrouillé ou à une sauvegarde.
10. ~~Pentes~~ (légende ajoutée au lot 4) : la couche IGN « Pentes de montagne » (plus de 30°) n'a pas de légende par classes sur la carte principale ; seule la vue 2D/3D de ski en a une (moins de 25°, 25 à 30°, …).

Aucune clé secrète trouvée dans le dépôt (`.env.example` ne contient que des valeurs d'exemple).
