# Audit complet d'ALTYO

Fait le 25 décembre 2026 sur la branche `defauts-mineurs`. Aucun code n'a été modifié pour cet audit.

## Suite donnée (25 décembre 2026, branche `confidentialite`)

- **P1 à P4 corrigés.** Les données personnelles changent avec le compte ouvert, la suppression efface tout (un test échoue si une clé est oubliée), un seul texte de confidentialité, sauvegarde automatique d'Android désactivée. L'accord est redemandé une fois, car le texte a changé sur un point important.
- **Rectification de P3** : `PRIVACY_POLICY.md` est dans l'APK mais n'était pas affiché. Santé Connect montre un texte à part, correct.
- **Supabase vérifié en lecture seule** (réglages, règles d'accès, nombre de lignes, aucune donnée lue) :

| Constat | Gravité | À faire |
|---|---|---|
| **P0 (corrigé dans l'appli, branche `sauvegarde-en-ligne` ; reste à lancer `20261226_altyo_v444_droits.sql`).** **Les sorties, séances, objectifs et profils ne sont jamais arrivés en ligne** : 3 comptes, 0 ligne. Les comptes connectés n'ont aucun droit sur ces tables (Supabase ne l'accorde plus tout seul), et l'appli annonce quand même « Gardé en ligne » | **Bloquant** pour qui compte dessus | donner les droits, ajouter la colonne `extra` à `altyo_activities`, envoyer par petits lots, renvoyer l'historique une fois, dire la vérité dans Paramètres |
| « Confirmer l'e-mail » est désactivé (V1) : quelqu'un peut créer un compte avec l'adresse d'un autre et un mot de passe à lui, avant que le vrai propriétaire arrive avec Google | Important avant d'ouvrir l'appli à d'autres | activer le réglage. Le lien de confirmation rouvre désormais ALTYO ; il faut une version de cette branche ou plus récente |
| Aucune des fonctions Strava n'est déployée (`strava-login`, `strava-oauth`, `strava-sync`, `strava-webhook`) : la connexion Strava ne peut pas marcher | Moyen | les déployer, ou masquer le bouton |
| `altyo_extras` existe et ses droits sont corrects (V3 fait) ; chaque table est isolée par compte ; 0 erreur au conseiller de sécurité | Bon | rien |


**Verdict : l'appli est stable, mais ne la diffuse pas encore à d'autres personnes.** Deux défauts exposent des données personnelles (P1, P2) et la version ne serait pas acceptée sur le Play Store (P5). Pour ton usage personnel, avec un seul compte sur ton téléphone, tu peux l'utiliser.

| Domaine | Note | En une phrase |
|---|---|---|
| Fonctionnement | Bon | 1 195 tests et 9 contrôles de bout en bout passent ; aucune erreur sur les 20 écrans parcourus |
| Données personnelles | **À corriger** | conversation du coach partagée entre comptes, effacement incomplet, texte de confidentialité inexact |
| Sécurité du serveur | Bon, 2 points à vérifier | chaque compte est isolé, aucun secret dans le code ni dans l'historique Git |
| Android et Play Store | **À corriger** | version Android visée trop ancienne |
| Accessibilité | Correct | contraste bon sur les 11 thèmes ; fenêtres mal gérées par TalkBack |
| Vitesse | Bon, sauf gros historique | « Mes traces » se fige avec 600 sorties |
| Code | Bon | peu de code mort, dépendances en retard |

## À corriger en premier

### P1. La conversation avec le coach est partagée entre les comptes du téléphone
**Vérifié.** Alice écrit « douleur au genou », change de compte, Bob se connecte : il lit le message. Si Bob a un compte en ligne et écrit au coach, les derniers messages d'Alice partent aussi vers Gemini (lu dans le code). Même défaut pour les analyses de sorties, le mot du jour et la dernière position.
**Où :** `coachChat.ts`, `analysisStore.ts`, `App.tsx` (`altyo.coachDay.v1`), `lastPosition.ts` : une seule clé pour tout le téléphone.
**Correction :** ranger ces données par compte.

### P2. Supprimer son compte n'efface pas tout
**Vérifié.** Après « Supprimer mon compte et mes données », il reste la conversation du coach et la dernière position. D'après le code, il reste aussi les analyses, le mot du jour, la file d'envoi, les cartes hors ligne et la clé personnelle Garmin : elle est dans le coffre du téléphone, et l'effacement ne vide que l'ancien emplacement.
**Où :** `account.ts` (`deleteLocalUserData`).
**Correction :** effacer ces éléments, avec un test qui échoue si une clé est oubliée.

### P3. Le texte de confidentialité ne dit pas tout
- Il annonce que la mémoire du coach reste sur l'appareil. Elle est envoyée à Gemini avec chaque question, et avec le mot du jour ou l'explication d'une proposition.
- Il dit que Gemini n'est appelé « que quand tu appuies ». L'option « Analyser automatiquement mes nouvelles sorties », désactivée par défaut, l'appelle seule.
- Le fichier `PRIVACY_POLICY.md`, embarqué dans l'APK, est un brouillon : la date, l'adresse de contact et la région du serveur y sont encore à remplir (« [RÉGION DU PROJET, ex. Europe – Francfort] »).

**Correction :** un seul texte, à jour, utilisé partout.

### P4. Android peut copier les données de santé dans Google Drive
`allowBackup="true"` dans le manifeste, sans exclusion : la sauvegarde automatique d'Android peut emporter les séances et le bien-être. Le texte affirme pourtant qu'avec un compte local « tout reste sur ton appareil ». Lu dans la configuration, non constaté sur un téléphone.
**Correction :** `allowBackup="false"`. Contrepartie : en changeant de téléphone, seule la sauvegarde exportée depuis ALTYO restaure un compte local.

### P5. Version Android visée trop ancienne pour le Play Store
`targetSdkVersion 34`. À ma connaissance, Google demande 35 depuis août 2025 et 36 depuis août 2026 pour toute mise à jour ; à confirmer dans la Play Console, je n'ai pas accès au web. Sans effet si tu installes l'APK toi-même.
**Correction :** passer Capacitor de la version 6 à une version récente. C'est un chantier à part, à valider sur téléphone : le GPS en arrière-plan en dépend.

## À vérifier de ton côté

- **V1. Confirmation des adresses e-mail** (Supabase › Authentication › Sign In / Providers › Email) : elle doit être activée. Le compte créé par « Continuer avec Strava » utilise une adresse devinable (`strava-<numéro>@strava.altyo.invalid`). Sans confirmation, quelqu'un pourrait la réserver avec son propre mot de passe avant toi.
- **V2. Strava et Gemini** : à ma connaissance, les conditions de l'API Strava interdisent depuis fin 2024 d'envoyer ses données à une IA. ALTYO envoie les chiffres d'une sortie sans regarder d'où elle vient. À vérifier dans leur contrat ; si c'est confirmé, exclure du coach IA les sorties venues de Strava.
- **V3. Tables serveur** : exécuter `20261225_altyo_v443_extras.sql` si ce n'est pas fait.

## À corriger ensuite

| N° | Constat | Correction |
|---|---|---|
| S1 | Pousser n'importe quelle branche qui touche aux fonctions les met en ligne : une vieille branche peut remplacer la version récente | limiter `deploy-functions.yml` à une seule branche |
| S2 | Aucune limite d'appels par compte : une seule personne peut épuiser le quota gratuit de Gemini pour tous | compteur par compte et par jour |
| S3 | MapLibre 4.7.1 a une faille connue (code injecté par un texte de carte). Risque faible ici : ALTYO n'affiche que des sources de cartes choisies | passer à la version 5 ou plus, avec contrôle de toutes les cartes |
| S4 | 13 autres alertes de `npm audit` : elles concernent les outils de compilation, pas l'appli installée | mise à jour de Vite, Vitest et Capacitor CLI |
| S5 | Toutes les versions s'appellent « 4.42.0 » (code 442) : impossible de savoir laquelle est installée, et le Play Store refuse deux fois le même code | numéro augmenté à chaque version, affiché dans Paramètres |
| A1 | Six fenêtres (Recherche, Ajouter, Séance manuelle, Confidentialité, Suppression, Couches) : TalkBack et le clavier passent sur la page cachée derrière ; deux ne sont pas déclarées comme fenêtres et leur croix n'a pas de nom | un composant de fenêtre unique |
| A2 | Connexion : étiquettes non reliées aux champs, pas de remplissage automatique du mot de passe | `htmlFor` et `autocomplete` |
| A3 | Journal : un bouton dans un bouton sur chaque ligne ; une liste sans nom (Coach) ; pas de titre principal sur 19 écrans sur 20 | corrections courtes |
| R1 | « Mes traces » : 7,8 s d'attente avec 600 sorties (0,9 s avec 50) | calcul hors de l'écran, avec résultat gardé |
| R2 | Chaque petite modification réécrit tout l'historique : 82 Mo avec 600 sorties, 0,2 s de blocage sur ordinateur, davantage sur téléphone | ranger les traces à part |

## Mesures de vitesse

Ordinateur ralenti 4 fois pour imiter un téléphone moyen. Données de synthèse.

| Écran | 50 sorties de 1 000 points | 600 sorties de 1 500 points |
|---|---|---|
| Démarrage | 0,7 s | 4,4 s |
| Journal | 0,2 s | 0,2 s |
| Progrès | 0,3 s | 1,3 s |
| Mes traces | 0,9 s | 7,8 s |
| Mémoire utilisée | 15 Mo | 98 Mo |

## Ce qui est bien fait

- Chaque compte en ligne ne lit que ses lignes ; les jetons Strava et Garmin ne sont lisibles que par le serveur.
- Les notifications de Strava sont revérifiées auprès de Strava avant d'agir.
- Mot de passe local transformé de façon irréversible ; clé Garmin dans le coffre d'Android.
- Dans la conversation et l'analyse d'une sortie, le serveur refuse tout chiffre absent de tes données.
- Aucun débordement sur un écran de 360 px, aucune date technique, aucun mot anglais, aucun « +0 m » sur les écrans parcourus.
- Appli légère : 4,7 Mo avant l'habillage Android.

## Comment ça a été vérifié

- 20 écrans parcourus avec un compte rempli (60 sorties), puis avec un compte vide (sans la fiche d'une sortie), contrôlés avec axe-core (WCAG 2.2 A et AA).
- 6 fenêtres testées au clavier, 11 thèmes mesurés en contraste sur 4 écrans.
- Lecture des 13 fonctions serveur, des 10 fichiers SQL, du manifeste Android et de tout le stockage local ; recherche de secrets dans le code et l'historique Git.

**Non vérifié :** vrai téléphone, GPS en arrière-plan, TalkBack, batterie, ton projet Supabase réel (réglages et tables) et fonds de carte IGN.

## Ordre conseillé

1. **Confidentialité** : P1 à P4, S1. Petit lot, sans risque pour tes données.
2. **Fenêtres et connexion** : A1 à A3.
3. **Gros historique** : R1 et R2.
4. **Mise à niveau Android** : P5, S3 à S5, avec un essai GPS complet sur le terrain. À faire seul, sans autre changement.
