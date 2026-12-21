# ALTYO — Décisions

Chaque décision : ce qui a été choisi, pourquoi, et où c'est appliqué. Les questions ouvertes attendent l'accord de Loïc.

## Décisions prises

| Date | Décision | Pourquoi | Où |
|---|---|---|---|
| 2026-12 | Les règles décident, l'IA reformule seulement ; les prompts interdisent d'ajouter des chiffres | données physiologiques jamais inventées | `coachingEngine.ts`, `gemini-coach/index.ts` |
| 2026-12 | Gemini n'est appelé que sur action de l'utilisateur (bouton) | politique de confidentialité : aucun envoi sans action | `App.tsx` (`handleExplainRec`, `handleCoachDay`), `analysisStore.ts` |
| 2026-12 | Une seule couche Gemini partagée, avec modèle de secours sur 404, 429 et 5xx | quota gratuit par modèle, surcharges fréquentes | `supabase/functions/_shared/gemini.ts` |
| 2026-12 | Quota Gemini du projet, pas du compte Google de l'utilisateur | l'API ne permet pas d'utiliser le quota personnel de l'utilisateur | — |
| 2026-12 | Zones FC en % de FC max : Z1 < 60, Z2 < 70, Z3 < 80, Z4 < 90, Z5 au-delà | simple, une seule donnée requise | `loadEngine.ts` |
| 2026-12 | Charge = TRIMP d'Edwards ; à défaut, estimation durée + D+ | FC absente sur certaines sorties | `loadEngine.ts` |
| 2026-12 | Seuils de forme : ACWR 1,3 (prudence) / 1,5 (récupération) ; monotonie > 2 ; FC de repos +5 / +10 bpm et HRV −12 % / −25 % par rapport à la médiane J-31 à J-4 (7 valeurs mini) | références usuelles (Gabbett, Foster) ; ligne de base personnelle | `loadEngine.ts` |
| 2026-12 | FC de repos et HRV restent sur l'appareil ; journal bien-être non envoyé en ligne | données de santé (article 9 RGPD) | `cloudSync.ts` |
| 2026-12 | Déroulé des séances recalculé sur la durée réelle ; une séance qui écrit sa propre structure (« 8 × 2 min ») est respectée ; sinon la description d'origine fait foi | cohérence entre le texte et la durée | `sessionSteps.ts` |
| 2026-12 | Avis après séance : −15 % (trop dure), −25 % (pas pu finir), +10 % après deux « trop facile » et forme correcte ; toujours une proposition à valider | prudence, pas de surcharge sur un seul bon jour | `feedbackAdjust.ts` |
| 2026-12 | Choix du compte Google forcé (`prompt=select_account`) | plusieurs comptes sur un même téléphone | `cloudServices.ts` |
| 2026-12-21 | Le bouton central de la barre du bas reste « Enregistrer » (GPS en une touche) ; importer, planifier et noter le ressenti vont sur Aujourd'hui et dans le Plan, pas dans un menu « ＋ » | démarrer une sortie se fait dehors, souvent avec des gants : une touche de moins compte | lot 1 |
| 2026-12-21 | Barre du bas : Aujourd'hui · Plan · Enregistrer · Journal · Carte ; le coach vit dans Aujourd'hui (conseil du jour, propositions, bouton « Demander au coach ») ; Profil (« Moi ») en haut à droite | le Plan reste un usage quotidien ; le coach n'a plus d'onglet séparé | lot 1 |
| 2026-12-21 | Conditions : Open-Meteo (météo, isotherme 0 °C, lever et coucher du soleil, sans clé) et bulletin avalanche Météo-France (clé gratuite, appel côté serveur) | sources officielles ou ouvertes, datées et citées | lots 1 et 3 |
| 2026-12-21 | `hrv-gemini` fusionnée dans `main` ; chaque lot part de `main` sur sa propre branche | `main` redevient la référence | dépôt |
| 2026-12-21 | Aucun texte sous 12 px ; contraste AA testé automatiquement sur le thème par défaut ; gris secondaire `slate-500` passé de 110 129 150 à 124 143 164 | lisibilité en extérieur (critères du lot 1) | `lisibilite.test.ts`, `contraste.test.ts`, `themes.css` |
| 2026-12-21 | Conditions du jour : envoi de la position arrondie à 0,1° (≈ 10 km), seulement après un premier accord ; cache 1 h ; pas de verdict « sans danger », renvoi au bulletin avalanche officiel | règle de sécurité montagne et minimisation des données | `conditions.ts`, `ConditionsCard.tsx`, politique de confidentialité |
| 2026-12-21 | Tendance des indicateurs = 7 derniers jours comparés aux 7 précédents ; « pas de semaine avant » quand la base est vide | une tendance sans base serait trompeuse | `weeklySummary.ts` |
| 2026-12-21 | Bulletin avalanche : fonction serveur `bera` (clé Météo-France en secret Supabase), massif trouvé par point dans polygone sur `/liste-massifs`, niveau affiché tel que publié avec dates et source, « hors saison » sur 404 | la clé ne doit jamais être dans l'appli ; aucun niveau réinterprété | `supabase/functions/bera`, `_shared/bera.ts`, `ConditionsCard.tsx` |
| 2026-12-21 | Un nouveau compte démarre sans journal bien-être (avant : fatigue 3/10, sommeil 7,5 h… inventés) | jamais de donnée physiologique inventée | `App.tsx` (`createEmptyWorkspace`) |
| 2026-12-21 | Sommets de la recherche : OpenStreetMap (Overpass), sommets nommés à 25 km de la position arrondie à 0,1°, après accord, cache 30 jours ; altitude absente = « inconnue » | pas de base de sommets embarquée ; données ouvertes (ODbL, attribution affichée) | `summits.ts`, `GlobalSearch.tsx` |
| 2026-12-21 | Fiche sommet : mini-carte SVG de vos traces (hors ligne) + lien Géoportail plutôt qu'une 2e carte MapLibre | légère, fonctionne sans réseau ; la carte IGN complète reste à un clic | `GlobalSearch.tsx` |
| 2026-12-21 | La Carte s'ouvre sur Parcours (Guider) ; le « + » est dans la barre des sous-onglets | demande de Loïc ; le bouton flottant cachait le texte | `App.tsx` |
| 2026-12-21 | Lot 2 : 5 thèmes au choix de l'utilisateur : ALTYO Origine (`tech`, identifiant conservé), Origine Jour, Balisage GR, Mélèze d'automne, Carte d'état-major ; Plein soleil reste un mode terrain (aussi en un geste depuis la carte) | choix de Loïc sur le canevas des variantes | `theme.ts`, `src/themes/*.json` |
| 2026-12-21 | Vision nocturne et Nuit de bivouac écartées ; les anciens thèmes Clair, Glacier, Forêt, Papier, Nuit rouge sont retirés et chaque choix enregistré passe au plus proche (Jour, Jour, Mélèze, État-major, Origine) | demande de Loïc ; personne ne perd son réglage | `theme.ts` (`RENAMED`) |
| 2026-12-21 | Un fichier JSON par thème, converti en variables CSS par `scripts/themes.mjs` ; validation = `contraste.test.ts` sur CHAQUE thème (texte AA 4,5:1 sur fond, cartes, surfaces ; accent 3:1) | cahier des charges lot 2 | `scripts/themes.mjs`, `contraste.test.ts` |
| 2026-12-21 | Thèmes clairs : le texte blanc (prévu pour fond sombre) prend la couleur du texte, sauf sur fond coloré et dans l'en-tête qui reste sombre ; rose clair → rose foncé. Plein soleil corrigé (surfaces trop grises, accents trop pâles), jamais vérifié avant | défauts trouvés par la nouvelle validation | `index.css`, `themes.css` |
| 2026-12-21 | Filigrane d'Origine = styles A + B de l'atelier (traits fins + courbes maîtresses doublées), sans cote d'altitude | relief synthétique : une altitude affichée passerait pour une vraie donnée | `topo.ts` |
| 2026-12-21 | Opacité du filigrane limitée par test : le texte secondaire posé sur une courbe maîtresse reste à 4,5:1 | le contraste AA prime sur l'effet | `topo.test.ts`, `filigrane.ts` |
| 2026-12-21 | Filigrane calculé dans un Web Worker, une fois par (secteur, thème, opacité, équidistance, érosion), gardé sur l'appareil ; secteur = position connue arrondie à 0,1° | aucun calcul au défilement ; rien n'est envoyé | `filigrane.ts`, `topo.worker.ts` |
| 2026-12-21 | Lot 3 : ressenti 1-10 et douleur oui/non AJOUTÉS à l'avis en 4 choix (qui garde l'ajustement des séances) ; facultatifs | question restée sans réponse : option la moins risquée, rien n'est retiré | `ValidateSession.tsx` |
| 2026-12-21 | Conseil du jour = règles seules (`coachAdvice.ts`), au format conseil / pourquoi chiffré / alternative / conditions en montagne / actions. Priorité : montre non synchronisée, douleur (< 3 j), surcharge (ACWR > 1,5 ou récupération), reprise (coupure ≥ 14 j), dénivelé hebdo > +30 % de la moyenne des 3 semaines d'avant (≥ 500 m), prudence (ACWR > 1,3), historique < 14 j, puis séance prévue | seuils : Gabbett (ACWR), progression prudente du D+ | `coachAdvice.ts`, `coachAdvice.test.ts` |
| 2026-12-21 | Le conseil du jour n'est jamais envoyé à Gemini et fonctionne hors ligne ; ressenti et douleur restent sur l'appareil (la synchro n'envoie qu'une liste fermée de colonnes) | il peut citer une douleur = donnée de santé | `App.tsx`, `cloudSync.ts` |
| 2026-12-21 | Plan : jamais deux séances Z4-Z5 sans jour de récupération entre elles ; la seconde passe en Z2 et le titre le dit | cahier des charges lot 3 | `spaceHardSessions` |
| 2026-12-21 | Reportés : charge « durée × ressenti » quand la FC manque (échelle différente du TRIMP : mélanger fausserait l'ACWR) et zones cardiaques par FC de réserve (Karvonen) | à trancher avant de toucher au calcul de charge | — |
| 2026-12 | Politique de confidentialité hébergée sur GitHub Pages | exigée par Google pour la mise en production | `.github/workflows/pages-confidentialite.yml` |

## Questions ouvertes (à trancher avant le lot concerné)

1. **Ressenti (lot 3).** Le prompt demande une note de 1 à 10 + douleur oui/non. L'app vient d'ajouter un avis en 4 choix. Remplacer l'avis par la note, ou ajouter la note en complément ?
2. **Données de santé en ligne (règle 1).** Pour les comptes en ligne, la FC moyenne et maximale des activités est enregistrée sur Supabase (consentement demandé à l'inscription). Le prompt veut « sur l'appareil par défaut ». Garder l'envoi avec un interrupteur révocable, ou ne plus envoyer la FC ?
3. **Thèmes (lot 2).** Le prompt cite un fichier `ALTYO atelier templates v2.html` à 17 concepts ; le fichier fourni contient **10 concepts** (01 à 10). Faut-il partir de ces 10, ou fournir la v2 ? Et que deviennent les 7 thèmes actuels (dont Nuit rouge et Plein soleil, déjà automatiques) ?
