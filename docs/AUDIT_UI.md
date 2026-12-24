# Audit de l'interface avant livraison

Fait le 25/12/2026 sur la branche `carto-ign-snap` (commit 02852bb). Aucun code n'a été modifié.

**Verdict : ne pas livrer tel quel.** Quatre défauts gênent vraiment l'usage (points 1 à 4). Le reste est de la finition, mais chaque point est court.

| | Règles |
|---|---|
| Respectées | 30 |
| À corriger | 37 |
| En partie | 6 |
| Non mesurées | 2 |
| Sans objet pour ALTYO | 15 |
| **Total** | **90**, plus 14 « à ne jamais faire » qui reprennent les mêmes points |

Règles : « Web Interface Guidelines » de Vercel, celles du skill web-design-guidelines (104 règles). Quatre règles de la version longue ont été ajoutées : cible de 44 px, champs de 16 px, contraste, focus des fenêtres.

## Comment ça a été vérifié

- Lecture automatique de tout le code des écrans (85 fichiers), puis relecture à la main des cas trouvés.
- Appli ouverte sur 53 écrans et états, avec un compte rempli et un compte vide, contrôlés avec axe-core (WCAG 2.2 A et AA).
- Contrastes mesurés sur les 12 thèmes, 27 écrans chacun.
- Parcours au clavier sur 6 écrans et 6 fenêtres, mouvement réduit, noms très longs sur un écran de 360 px.
- **Non vérifié** : vrai téléphone, TalkBack, plein soleil, fluidité, vrais fonds de carte, contenu des cartes de partage.

## À corriger avant de livrer

### 1. Le bouton Retour d'Android ne fait rien
Aucun code n'écoute `backButton`. Le greffon Capacitor ne fait alors que remonter l'historique de la page, qui est vide ici. Retour ne ferme donc ni la recherche, ni une fenêtre, ni l'écran « Ajouter », et ne quitte pas l'appli. Constat tiré du code (`AppPlugin.java`, lignes 49 à 53), à confirmer sur ton téléphone.
**Correction :** un seul écouteur dans `App.tsx` : fermer la fenêtre ouverte, sinon revenir à Aujourd'hui, sinon réduire l'appli. Pendant un enregistrement GPS, réduire sans arrêter.

### 2. Un nom long sans espace casse toute la page
Avec « 2026-12-19_reco_col_de_la_coche_par_la_crete_trail_long.gpx » sur un écran de 360 px, la page passe à 450 px (Journal), 431 px (fiche), 441 px (Objectifs) et 472 px (Aujourd'hui). La barre du bas sort de l'écran et n'est plus cliquable.
**Correction :** `overflow-wrap: anywhere` sur `main` et sur les fenêtres dans `index.css`, plus un contrôle automatique avec ce nom.

### 3. Six suppressions immédiates, sans confirmation ni annulation
- Parcours (`NavigationView.tsx:665`) : efface aussi ses cartes hors ligne.
- Carte hors ligne (`NavigationView.tsx:614` et `OfflineMapsPanel.tsx:31`).
- Point d'intérêt (`Map2D3DView.tsx:1006` et `ClayExploreView.tsx:130`).
- Note de la mémoire du coach (`CoachMemoryPanel.tsx:45`).

**Correction :** la même confirmation que pour les objectifs et le matériel.

### 4. Les fenêtres ne gèrent ni Échap ni le focus
Recherche, Ajouter, Séance manuelle, Confidentialité et Suppression du compte : Échap ne ferme pas et la touche Tab sort vers la page cachée. Sauf dans la Recherche, le focus reste derrière. « Séance manuelle » et « Confidentialité » ne sont même pas déclarées comme fenêtres. TalkBack lit donc la page du dessous.
**Correction :** un composant `Dialog` unique basé sur l'élément natif `<dialog>` et `showModal()`, qui apporte Échap, le blocage du fond et le retour du focus. Il règle aussi une partie du point 1.

### 5. La barre du bas cache l'élément actif
13 boutons ou champs sont entièrement sous la barre quand on y arrive au clavier.
**Correction :** `scroll-padding` en haut et en bas sur `html`. Une ligne.

### 6. Écran de connexion
Étiquettes non reliées aux champs, pas d'`autocomplete` (`email`, `current-password`, `new-password`, `name`), erreur non annoncée et focus laissé sur le bouton.

### 7. Chiffres à l'anglaise ou trompeurs
« 7.5 h » et « 0.72 » sur Aujourd'hui, « 1240 m » dans Bilan et « 1 240 m » ailleurs. Plus gênant : la fiche affiche l'allure « 5.42 min/km » pour 5 min 25 s (`ActivitySheet.tsx:95-96`), qu'on lit 5 min 42.

### 8. Le doigt ne reçoit aucun retour
146 boutons n'ont pas d'état « appuyé », et la couleur d'appui du téléphone est désactivée.
**Correction :** une règle `:active` commune dans `index.css`.

### 9. Un contraste insuffisant
Thème Plein soleil, bouton « Recaler mon plan » : 3,22 pour 4,5 demandés. C'est le seul écart trouvé sur les 12 thèmes.

### 10. Tailles
- Deux croix de fermeture trop étroites : 16 px (Séance manuelle, Confidentialité) et 22 px (Couches), pour 44 px demandés.
- Curseurs de 16 px de haut.
- 39 champs en texte de 13 px, pour 16 px demandés (évite le zoom automatique sur iPhone ; sur Android, c'est surtout une question de lisibilité).

## Toutes les règles

| Règle | État | Constat |
|---|---|---|
| **Accessibilité** | | |
| Boutons à icône seule nommés | **À corriger** | 3 boutons sans nom : fermeture du bandeau d'import `App.tsx:1220`, de « Séance manuelle » `ManualActivityDialog.tsx:70` et de la confidentialité `AccountDialogs.tsx:69` |
| Champs avec étiquette | **À corriger** | 5 champs : connexion `AuthGate.tsx:199, 211, 222`, `CoachPanel.tsx:62`, `SessionLibrary.tsx:23` |
| Éléments interactifs utilisables au clavier | **À corriger** | Poignée du panneau glissant `BottomSheet.tsx:43` : Entrée ne fait rien (hauteur 190 → 190 px, contre 367 au toucher) |
| Bouton pour agir, lien pour naviguer | Respectée |  |
| Images avec texte alternatif | Respectée |  |
| Icônes décoratives masquées | **À corriger** | 49 icônes sans `aria-hidden` (lucide 0.453 ne l'ajoute pas seul) |
| Messages annoncés (`aria-live`) | **À corriger** | 11 messages muets, dont l'erreur de connexion `AuthGate.tsx:231` et le bandeau d'import `App.tsx:1216` |
| HTML sémantique avant ARIA | **À corriger** | Lignes du Journal : un bouton dans un bouton `ActivityJournal.tsx:53` |
| Titres hiérarchisés, lien d'évitement | **À corriger** | Aucun h1 sur 26 des 53 écrans parcourus ; ni `main` sur la connexion et le consentement, ni lien d'évitement |
| `scroll-margin-top` sur les ancres | Sans objet | Pas d'ancre |
| Médias sous-titrés | Sans objet | Pas de son ni de vidéo |
| Lecteur du replay utilisable au clavier | Respectée |  |
| **Focus** | | |
| Focus toujours visible | Respectée | Contour global, vérifié sur 6 écrans |
| Jamais `outline: none` sans remplacement | Respectée |  |
| `:focus-visible` plutôt que `:focus` | Respectée |  |
| `:focus-within` sur les champs composés | En partie | Recherche globale : seul le champ intérieur est entouré |
| Barres fixes ne masquant pas l'élément actif | **À corriger** | 13 éléments entièrement cachés sous la barre du bas sur 6 écrans, dont 7 sur Aujourd'hui |
| **Formulaires** | | |
| `autocomplete` et `name` | **À corriger** | 40 et 85 champs. Le plus gênant : la connexion, où le gestionnaire de mots de passe devine |
| Bon `type` et `inputmode` | **À corriger** | 13 nombres sans `inputmode` |
| Coller jamais bloqué | Respectée |  |
| Étiquettes cliquables | **À corriger** | Connexion : toucher « Email » n'active pas le champ |
| Correcteur coupé sur e-mail et codes | **À corriger** | `AuthGate.tsx:211`, `AccountDialogs.tsx:33` |
| Case et texte : même zone de toucher | Respectée |  |
| Bouton d'envoi actif, indicateur pendant l'envoi | En partie | Connexion : le libellé est remplacé par « Chargement... » |
| Erreur près du champ, focus sur la première | **À corriger** | Connexion : message en bas du formulaire, focus laissé sur le bouton |
| Texte d'exemple terminé par « … » | **À corriger** | 24 champs |
| `autocomplete="off"` hors connexion | **À corriger** | 37 champs |
| Prévenir avant de perdre une saisie | Respectée | Les saisies survivent au changement d'onglet et à « Annuler » |
| **Animations** | | |
| `prefers-reduced-motion` respecté | Respectée | Règle globale ; MapLibre coupe aussi ses déplacements de caméra |
| Animer seulement `transform` et `opacity` | **À corriger** | Hauteur animée : `BottomSheet.tsx:41`, `LiveSplitHud.tsx:86` ; largeur : `TouchLockOverlay.tsx:18` |
| Jamais `transition: all` | Respectée |  |
| `transform-origin` correct | Sans objet |  |
| Transformations SVG sur un groupe | Sans objet |  |
| Animations interruptibles | Respectée |  |
| Mouvement automatique de plus de 5 s : pause possible | En partie | Halo du curseur de replay, permanent mais décoratif |
| Boucles arrêtées en mouvement réduit | Respectée |  |
| **Typographie** | | |
| « … » et non « ... » | **À corriger** | `App.tsx:1160`, `ActivityJournal.tsx:36`, `AuthGate.tsx:248`, `WellnessForm.tsx:155` |
| Guillemets typographiques | Respectée | Une apostrophe droite restante : `LocalAccountImport.tsx:24` |
| Espaces insécables | **À corriger** | Environ 360 textes avec « : ; ! ? » » détachables et 320 avec une unité détachable (« 12 » / « km ») |
| Chargement terminé par « … » | **À corriger** | 2 des 4 cas ci-dessus |
| `tabular-nums` sur les chiffres comparés | **À corriger** | 19 valeurs : écart de forme et charge (Aujourd'hui), records, Bilan, zones de fréquence cardiaque |
| Titres équilibrés (`text-wrap`) | **À corriger** | Seul l'accueil des templates l'a |
| **Contenus** | | |
| Textes longs coupés ou repliés | **À corriger** | Un nom comme « 2026-12-19_reco_col_….gpx » élargit la page à 431-472 px sur un écran de 360 : la barre du bas sort de l'écran |
| `min-w-0` dans les rangées | **À corriger** | Même cause |
| États vides prévus | Respectée | Compte vide parcouru en entier |
| Saisies courtes, moyennes, très longues | **À corriger** | Voir ci-dessus ; « indisponible » est aussi coupé dans la carte Distance de la fiche |
| **Images** | | |
| Largeur et hauteur explicites | **À corriger** | 4 images : `App.tsx:1136, 1139`, `AuthGate.tsx:166`, `TemplateHero.tsx:63` |
| Chargement différé hors écran | Sans objet | Les 4 images sont en haut de page |
| Priorité aux images critiques | Sans objet | Images locales |
| **Performance** | | |
| Longues listes allégées | Respectée | Journal par pages de 50 |
| Pas de mesure pendant le rendu | En partie | `window.innerHeight` lu au rendu dans `BottomSheet.tsx:26` |
| Lectures et écritures groupées | Non mesurée | Non mesuré |
| Saisie fluide | Non mesurée | Non mesuré sur téléphone |
| `preconnect` | Sans objet | Fichiers embarqués dans l'APK |
| Polices préchargées, `font-display: swap` | Respectée | Embarquées, `swap` |
| Vidéo plutôt que GIF | Sans objet |  |
| Boucles vidéo Safari | Sans objet |  |
| **Navigation** | | |
| L'état se retrouve après rechargement | **À corriger** | Recharger depuis Journal ramène à Aujourd'hui |
| Vrais liens | Sans objet | Appli sans pages |
| Accès direct aux écrans | **À corriger** | Même cause ; le bouton Retour d'Android n'a donc rien à remonter |
| Suppression confirmée ou annulable | **À corriger** | 6 suppressions immédiates (point 3) |
| **Tactile** | | |
| `touch-action: manipulation` | **À corriger** | Absent |
| Couleur d'appui choisie | En partie | Rendue transparente, mais sans état « appuyé » de remplacement |
| `overscroll-behavior: contain` dans les panneaux | **À corriger** | 7 zones : le fond défile derrière |
| Rebond de page maîtrisé | Respectée |  |
| Pas de sélection pendant un glissé | Respectée |  |
| Geste doublé d'un bouton ou du clavier | **À corriger** | Poignée du panneau glissant |
| `autoFocus` rare | Respectée | Aucun |
| **Mise en page** | | |
| Encoches et barres système | **À corriger** | Plein écran sans marge haute : `GlobalSearch.tsx:50, 127`, `ShareCardModal.tsx:127`, panneau plein `BottomSheet.tsx:39` |
| Pas de défilement horizontal parasite | **À corriger** | Avec un nom long seulement |
| Mise en page par CSS | Respectée |  |
| **Thèmes** | | |
| `color-scheme` par thème | Respectée | 12 thèmes |
| `theme-color` = fond | **À corriger** | Thème par défaut : barre #0B1120, fond #0B0F14 (`theme.ts:13`, `index.html:5`) |
| Listes natives avec fond explicite | Respectée |  |
| **Langue** | | |
| Dates localisées | Respectée |  |
| Nombres localisés | **À corriger** | Point au lieu de la virgule : « 7.5 h », « 0.72 », `Map2D3DView.tsx:1030, 1042`, `GpsRecorderPanel.tsx:258`, `ActivitySheet.tsx:35` ; « 1240 m » dans Bilan, « 1 240 m » ailleurs |
| Langue du téléphone détectée | Sans objet | Appli en français seulement |
| Noms de marque protégés de la traduction | **À corriger** | Aucun `translate="no"` |
| **Champs contrôlés** | | |
| `value` avec `onChange` | Respectée |  |
| Dates sans écart serveur/client | Sans objet | Pas de rendu serveur |
| `suppressHydrationWarning` | Sans objet |  |
| **États d'interaction** | | |
| Retour visuel au survol ou à l'appui | **À corriger** | 146 boutons sans `hover` ni `active` : au doigt, rien ne confirme l'appui |
| États plus contrastés que le repos | En partie | Vrai quand l'état existe |
| **Textes** | | |
| Voix active | Respectée |  |
| Majuscules à l'anglaise | Sans objet | Règle anglaise |
| Chiffres pour les quantités | Respectée |  |
| Libellés de bouton précis | Respectée |  |
| Erreur avec la marche à suivre | Respectée |  |
| Deuxième personne | Respectée | Tutoiement gardé par un test |
| « & » plutôt que « et » | Sans objet | Règle anglaise |

## Ce qu'il ne faut pas « corriger »

- Majuscules à chaque mot des titres et « & » : règles de l'anglais.
- Adresse de page pour chaque filtre : inutile dans une appli installée. Se souvenir du dernier onglet suffit.
- `preconnect` : tout est embarqué dans l'APK.
- Espaces insécables : à poser dans une fonction commune, pas à la main dans 680 textes.
