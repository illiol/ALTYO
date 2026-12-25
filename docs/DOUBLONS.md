# Doublons (étape 2)

Fait le 25/12/2026 sur la branche `corrections-bloquants`. **Rien n'a été supprimé ni fusionné : à toi de choisir, ligne par ligne.**

Chaque version d'un même calcul a été exécutée sur les mêmes valeurs. Copies exactes de code : 0,15 % seulement (jscpd). Les doublons sont surtout des réécritures.

## Suite donnée

Sur la branche `doublons`, après ton accord du 25/12/2026 :

- **D1, D2, C1 : retirés.** Le Replay 3D s'ouvrait sur le dernier parcours enregistré au lieu de la sortie : c'était un reste de D2, corrigé du même coup. Les plans de course éventuellement gardés sur le téléphone ou le serveur ne sont pas effacés.
- **A1, A2, A3 : unifiés** dans `src/lib/format.ts`. Altitudes et dénivelés compris.
- **C2** : Aujourd'hui compte depuis lundi, comme Progrès et le plan ; les tendances comparent au même jour de la semaine dernière. Le conseil et la phrase « rythme en baisse » gardent les 7 derniers jours, sinon chaque lundi passerait pour une semaine vide.
- **C3** : dans l'Agenda, la prochaine séance tient en une ligne ; la toucher ouvre le détail, le plan B et la validation.
- **C4** : « Montée de charge » et « Monotonie » partout. **C5** : « Records récents » retiré ; un point signale les sports qui ont un nouveau record.
- **B1, B4** : retirés de la feuille « + » de la Carte et de Paramètres.
- **A4** : dates dans `planCalendar.ts`, heures dans `format.ts`, distances dans `gpxParser.ts` et `guideNav.ts`. Laissés à part : `median` (arrondi voulu) et `norm` (les sommets ignorent aussi les tirets).
- **A5** : une seule fonction, `estimatedLoad`. **Correction du constat** : une sortie Santé Connect avec trace comptait déjà son dénivelé. Sans trace, Santé Connect n'en transmet pas : rien à ajouter, aucune charge ne change.
- **A6** : un seul style, `src/lib/chip.ts`.
- **D3, D4, D5** : retirés, sauf `testGarminKey`, qui sert bien au panneau Garmin (erreur de l'inventaire).
- B3 : une course ne s'importe plus qu'une fois, dans Plan › Programme (branche `courses-et-defis`). Guider garde son import : c'est pour suivre un tracé.

Gardés à part volontairement : l'export tableur (`exportFiles.ts`) et les champs de saisie (`profileRefs.ts`), qu'un séparateur de milliers casserait.

## A. Même calcul écrit plusieurs fois

### A1. Durée : 15 versions, résultats différents

| Valeur réelle | 59 min 59 s | 1 h 59 min 50 s |
|---|---|---|
| Fiche, accueil (`journal.ts`) | 59 min | 1h59 |
| Bilan, partage (`altyoMap.ts`) | 59:59 | 01:59:50 |
| Planificateur, parcours (`routePlanner.ts`) | 60 min | **1 h 60** |
| Bilan de la semaine en image (`weeklySummary.ts`) | **0 h 60** | **1 h 60** |
| Replay (`Map2D3DView.tsx`) | 0 h 59 | 1 h 59 |
| Lecture de la sortie (`TrackInsightsPanel.tsx`) | 60 min | 1 h 59 |
| Statistiques, Progrès (`hm`) | 1h00 | 2h00 |
| Multisport | 0 h 59 min | 1 h 59 min |

Autres versions : `exportMedia`, `ProgressPanel` (`hms`), `PeriodCompareCard`, `planCalendar`, `SkiPhasesPanel`, `replay3d`, `GpsRecorderPanel`.

- **Solution 1 (conseillée)** : deux fonctions. Une durée lisible, « 1 h 59 », pour tous les textes ; un chronomètre, « 1:59:50 », pour l'enregistrement et le replay.
- Solution 2 : corriger seulement les deux versions fausses (« 1 h 60 »). Plus court, mais l'affichage reste différent d'un écran à l'autre.
- Risque : faible. Les textes changent un peu, les tests qui les lisent sont à mettre à jour.

### A2. Allure : 3 versions, dont 2 fausses
5,9999 min/km donne « 6:00 » (`sessionAnalysis`), « **5:60** » (`altyoMap`) et « 6.00 min/km » (fiche). 5,42 donne « 5:25 » ou « **5.42 min/km** ».
- **Conseillé** : garder `fmtPace` partout. Risque faible.

### A3. Nombre à la française : 9 versions
1240 donne « 1 240 » ou « 1240 » selon l'écran. S'y ajoutent les écrans qui affichent un point (« 7.5 h »).
- **Conseillé** : une fonction `nombre(valeur, décimales)`, utilisée aussi là où le point apparaît encore. Risque faible.

### A4. Petits calculs identiques
`weekStart` ×3, `addDays` ×2 et la distance entre deux points ×3 donnent les mêmes résultats. `hhmm` ×3 et `median` ×2 ne diffèrent que par le texte de remplacement ou l'arrondi.
- **Conseillé** : garder `planCalendar` pour les dates et `gpxParser` pour les distances. Risque faible, gain modeste.
- `median` : **garder les deux**, l'arrondi au mètre est voulu dans les sommets.

### A5. Charge d'entraînement : la même formule à 4 endroits
Durée × 0,85 + D+ × 0,04 : `gpxParser` ×2 et séance manuelle, mais **sans le D+** dans Health Connect.
- **Conseillé** : une fonction commune. À décider : ajouter le D+ dans Health Connect changerait la charge affichée des prochaines séances.

### A6. Style des boutons : 6 versions de `chip`
Quatre sont presque pareilles ; `Map2D3DView` et `ValidateSession` sont vertes au lieu d'être bleues.
- **Conseillé** : un composant commun, à faire avec l'audit UI (état appuyé, 44 px).

## B. Même action à plusieurs endroits

| N° | Action | Où | Avis |
|---|---|---|---|
| B1 | Démarrer un enregistrement | Bouton rouge ; feuille « + » de la Carte ; accueil des templates | Garder le bouton rouge et l'accueil. Le retirer de la feuille « + » : le bouton rouge est juste à côté |
| B2 | Importer une sortie | Montres ; feuille « + » ; Journal vide | Garder les trois : on le cherche à chaque endroit. Un seul code derrière à terme |
| B3 | Importer un GPX de parcours | Guider ; Course cible ; Nouveau programme | Trois imports du même fichier pour une même course. **Solution 1** : proposer dans les deux autres les parcours déjà importés. Solution 2 : ne rien changer |
| B4 | Effacer la conversation du coach | Discussion ; Paramètres | Garder dans la discussion, retirer de Paramètres |
| B5 | Supprimer une carte hors ligne | Fiche du parcours ; Cartes hors ligne | Garder les deux, avec la même confirmation (défaut G5) |
| B6 | Dire comment on se sent | Aujourd'hui (3 questions) ; Coach › Bien-être (8 champs) | Garder les deux, mais le journal complet ne doit plus enregistrer les champs non touchés (défaut G8) |
| B7 | Accepter une proposition du coach | Aujourd'hui ; Coach | Garder : l'accueil montre la première, le Coach les liste |
| B8 | Mode Plein soleil | Carte ; Paramètres | Garder les deux |

## C. Même information affichée deux fois

| N° | Information | Constat | Avis |
|---|---|---|---|
| C1 | Durée d'un parcours, dans sa fiche | **« 2 h 59 » et « 152 min » côte à côte** : l'une vient de tes sorties, l'autre d'un modèle sans tes données | Garder celle de tes sorties. Se règle avec D1 |
| C2 | Ta semaine | Aujourd'hui : 7,8 h (7 derniers jours). Progrès : 5 h 12 (depuis lundi). Les deux sont justes, mais semblent se contredire | **Solution 1** : compter partout depuis lundi, comme ton plan. Solution 2 : garder, et écrire la période en clair des deux côtés |
| C3 | Prochaine séance | Aujourd'hui et Plan › Agenda : même carte, même détail | Garder sur Aujourd'hui. Dans l'Agenda, la réduire à une ligne : le calendrier remonte |
| C4 | Charge récente / habituelle (ACWR) et monotonie | Aujourd'hui et Statistiques, sous deux noms différents | Garder les deux avec le même nom, en clair |
| C5 | Records | « Records récents » et « Records de tous les temps » répètent parfois le même record | Garder « tous les temps » avec l'étiquette « Nouveau », retirer « Records récents » |

## D. Code que plus rien n'utilise

| N° | Quoi | Taille | Avis |
|---|---|---|---|
| D1 | **Plan de course** : aucun bouton ne permet d'en créer un. Le bloc affiche toujours « Aucun plan local », une seconde durée, et un bouton « Synchroniser » qui échoue | environ 470 lignes, 6 fichiers | **Solution 1 (conseillée)** : retirer le bloc de l'écran et ce code. Règle aussi C1 et G7. Solution 2 : le terminer (création, ravitaillements, heures de passage) : c'est une vraie fonction, à prévoir comme un lot |
| D2 | Modes « Préparer » et « Navigation » de `Map2D3DView`, et `GuideNavPanel` | environ 200 lignes | Retirer : Guider fait la même chose, en mieux |
| D3 | Recherche de tronçons de sentier (`segmentSearch.ts`) | une partie des 164 lignes | Tu l'avais demandée, mais aucun écran ne l'ouvre plus. Soit la remettre dans la Carte, soit la retirer. La page de confidentialité en parle encore |
| D4 | Carte « Sauvegarder maintenant » (`BackupReminder`) | 14 lignes | Remplacée par la pastille orange sur Moi. Retirer |
| D5 | Fonctions isolées : `rescheduleSessionWithLoadCheck`, `applyUnavailabilityWindow`, `askGeminiCoach`, `zoneTarget`, `sanitizeBands`, `normalizeShortName`, `testGarminKey` | environ 120 lignes | Retirer, avec les tests qui ne servent qu'à elles |

Les tables `race_plans` et `race_waypoints` du serveur ne seraient pas touchées par D1.

## Ordre conseillé

1. D1 et D2 : le plus gros gain, et deux défauts visibles disparaissent.
2. A1, A2, A3 ensemble : un seul fichier de formats, testé.
3. C2 à C5 et B1, B4 : ce que tu vois à l'écran.
4. A4, A5, A6, D3 à D5.
