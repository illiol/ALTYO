# Politique de confidentialité – ALTYO

**Statut : brouillon à compléter avant publication** — Dernière mise à jour : [DATE]

## 1. Qui est responsable ?
ALTYO est une application d'entraînement sportif non commerciale développée par **Loïc Bonnetain**, destinée à un petit groupe d'utilisateurs invités.
Contact : **[ADRESSE E-MAIL À AJOUTER]**

## 2. Données traitées
- **Compte** : adresse e-mail, nom affiché, mot de passe (géré par Supabase, jamais visible par ALTYO).
- **Profil sportif** : sport principal, niveau, objectifs, FC max/repos, VMA, FTP, limitations physiques saisies par vous.
- **Localisation (enregistrement d'une sortie)** : uniquement quand vous appuyez sur « Démarrer » et jusqu'à « Terminer » ; une notification reste affichée pendant tout l'enregistrement. Aucune localisation n'est collectée en dehors d'un enregistrement lancé par vous. La trace est stockée sur le téléphone, puis dans votre espace en ligne si vous avez un compte en ligne.
- **Activités** : fichiers GPX/TCX/FIT importés, saisies manuelles et, si vous connectez Strava, vos activités Strava (date, sport, durée, distance, dénivelé, fréquence cardiaque, trace GPS).
- **Plan et bien-être** : séances prévues, ressenti, sommeil, fatigue.
- **Jetons Strava** : stockés côté serveur uniquement, jamais lisibles depuis l'application.

Les données de santé (fréquence cardiaque, fréquence cardiaque au repos, variabilité cardiaque HRV, douleurs, sommeil) sont des données sensibles au sens du RGPD : elles ne sont traitées qu'avec votre consentement, que vous pouvez retirer à tout moment.

## 3. Utilisation
- Afficher votre journal, vos statistiques de charge et le replay cartographique 3D.
- Générer des plans d'entraînement et des recommandations (calcul effectué sur l'appareil).
- **Coach IA Gemini (optionnel, sur demande)** : sont envoyés à Google Gemini le titre, le sport, la distance, la durée, le dénivelé, les altitudes, la FC moyenne et la charge de la dernière activité, vos 5 prochaines séances et le texte de difficulté que vous saisissez ; si vous demandez l'explication d'une proposition d'adaptation, son texte, qui peut citer votre fréquence cardiaque au repos et votre HRV ; si vous appuyez sur « Le mot du coach Gemini », le conseil du jour (situation de la semaine et séance prévue). Ni votre nom, ni votre e-mail, ni votre trace GPS ne sont envoyés.

## 4. Stockage et prestataires
- **Sur votre téléphone** : toutes vos données (fonctionnement hors-ligne).
- **Supabase** (base de données et authentification), région : **[RÉGION DU PROJET, ex. Europe – Francfort]**, si vous utilisez un compte en ligne.
- **Strava** (source des activités, si connecté), **Google** (service Gemini).
- Fonds de carte : OpenStreetMap ; relief : Terrain Tiles (Amazon Web Services).
- OpenStreetMap (serveur Overpass), quand vous chargez les sommets de la recherche ou cherchez des tronçons : une position arrondie à environ 10 km, ou le centre de la zone cherchée.
- Open-Meteo (conditions du jour), seulement après avoir appuyé sur « Afficher les conditions » : votre dernière position arrondie à environ 10 km. Pour le bulletin avalanche, cette position arrondie va au serveur ALTYO, qui n'envoie à Météo-France que le numéro du massif.

## 5. Partage
Vos données ne sont visibles que par vous. Elles ne sont ni vendues ni utilisées à des fins publicitaires.

## 6. Conservation et suppression
Les données sont conservées tant que votre compte existe. Vous pouvez demander la suppression de votre compte et de toutes vos données à l'adresse de contact. Vous pouvez révoquer l'accès d'ALTYO à Strava depuis les paramètres de votre compte Strava (Mes applications).

## 7. Vos droits
Accès, rectification, effacement, limitation, portabilité, opposition et retrait du consentement : écrivez à l'adresse de contact. En cas de litige : CNIL, https://www.cnil.fr/.

## 8. Avertissement
ALTYO n'est pas un dispositif médical. Les recommandations, y compris celles générées par IA, sont indicatives : en cas de douleur ou de symptôme, consultez un professionnel de santé.
