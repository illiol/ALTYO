# Licences des fonds de carte et des données (lot 4)

État au 21/12/2026, rédigé **sans accès aux sites des fournisseurs** depuis l'environnement de travail : les conditions
ci-dessous viennent de ce qui était publié mi-2026 et **doivent être relues sur les pages officielles avant toute
publication** (Play Store, version payante). Chaque ligne « À vérifier » est une condition de mise en ligne.

| Source | Utilisée pour | Conditions connues | Attribution affichée | Risque / action |
|---|---|---|---|---|
| IGN – Géoplateforme (`data.geopf.fr`, WMTS sans clé) | Plan IGN, Plan IGN HD (tuiles vectorielles `PLAN.IGN`, style « standard »), photo IGN, carte d'état-major, photos 1950-1965, pentes de montagne, courbes de niveau | Données IGN en Licence Ouverte Etalab 2.0 (réutilisation libre, commerciale comprise, avec mention de la source) ; service public soumis à des conditions d'usage (débit, pas de moissonnage massif) | « © IGN – Géoplateforme » | **À vérifier** : le téléchargement hors ligne (jusqu'à 3 000 tuiles par zone) respecte-t-il les conditions du service ? Sinon, limiter ou demander une clé |
| IGN – itinéraire (`data.geopf.fr/navigation/itineraire`, ressource `bdtopo-valhalla`, piéton, sans clé) | Tracé qui suit les sentiers et les routes | Calcul sur la BD TOPO (Licence Ouverte Etalab 2.0) ; service public à débit limité | « Chemins : © IGN, BD TOPO » | Faible : une requête par point posé, l'une après l'autre. **À vérifier** : débit maximal autorisé, et réponse réelle du service (jamais appelé depuis l'environnement de travail) |
| OpenFreeMap (`tiles.openfreemap.org`) | Plan du monde hors de France | Service gratuit sans clé ; données OpenStreetMap sous ODbL | « © OpenStreetMap » (via le style) | Faible. **À vérifier** : mention OpenFreeMap demandée |
| Esri World Imagery (`server.arcgisonline.com`) | Fond « Satellite (monde) », analyse de sortie | Conditions Esri : usage dans une application distribuée normalement lié à un compte ou une licence ArcGIS | « © Esri » | **Élevé** : à confirmer auprès d'Esri, ou remplacer hors de France (ex. Sentinel-2 sans nuages d'EOX, dont la licence dépend de l'année : à vérifier aussi) |
| AWS Terrain Tiles (`s3.amazonaws.com/elevation-tiles-prod`) | Relief 3D, ombrage, altitude des tracés dessinés ; gardé sur l’appareil avec les zones hors ligne | Jeu ouvert (Open Data on AWS) assemblé à partir de SRTM, GMTED, ETOPO, données nationales… ; attribution des sources demandée | « Relief : Mapzen / AWS Terrain Tiles » (carte d'analyse ; ajoutée au replay au lot 4) | Faible. **À vérifier** : liste détaillée des sources demandée par le jeu de données |
| OpenStreetMap via Overpass (`overpass-api.de`) | Sommets de la recherche | Données ODbL ; serveur public à usage raisonnable | « Sommets : © les contributeurs OpenStreetMap (ODbL) » | Faible (cache 30 jours, une requête par zone) |
| Open-Meteo (`api.open-meteo.com`) | Conditions du jour | API gratuite **pour un usage non commercial**, données CC BY 4.0 | « Open-Meteo » sur la carte Conditions | **Élevé si ALTYO devient payant** : abonnement commercial nécessaire. **À vérifier** |
| Météo-France – bulletin avalanche (API DonneesPubliquesBRA) | Bulletin avalanche | Données publiques (Licence Ouverte), clé d'API personnelle, valable 3 ans (à renouveler vers décembre 2029) | « Source : Météo-France » + date du bulletin | Faible |
| Géoportail (lien) | Lien « Ouvrir la carte IGN » de la fiche sommet | Simple lien vers le site public | — | Aucun |

## Pentes : légende

La couche « Pentes de montagne » est celle de l'IGN (calculée à partir du RGE ALTI®). Ce sont ses classes 30-35°, 35-40°,
40-45° et plus de 45° qui sont affichées. Les couleurs de la légende ALTYO (`SLOPE_CLASSES` dans `MapLayersSheet.tsx`)
reprennent la légende Géoportail. **Elles n'ont pas pu être comparées à une vraie tuile dans l'environnement de travail
(accès à data.geopf.fr bloqué) : à contrôler sur le téléphone, couche activée, sur une pente connue.**

## Images et polices des templates

| Élément | Origine | État |
|---|---|---|
| `sentier.webp`, `courbes.webp`, `maquette.webp` | Calculées pour ALTYO à partir du relief SRTM (NASA) seul, sans donnée OpenStreetMap ; secteur du Comapedrosa, purement décoratif | Libre |
| `crepuscule.webp` | Photo Unsplash reprise d'un dépôt public (thème « lynx », `mountain-sunrise`) | **À vérifier avant publication** : retrouver l'auteur et la page Unsplash d'origine, sinon remplacer la photo |
| Hanken Grotesk, Onest, Bricolage Grotesque, Instrument Sans, Archivo (`@fontsource`) | Polices OFL embarquées | Libre |
| `topographie`, `releve`, `carbone`, `fibre`, `glacierbleu`, `serac`, `obsidienne`, `calcaire`, `filon`, `neve`, `nevesommet` (`.webp`) | Reliefs calculés pour les maquettes ALTYO du 26/12/2026 ; le tracé dessiné est décoratif | **À vérifier avant publication** : préciser la source du relief |
| IBM Plex Sans, Saira, Saira Condensed, Chakra Petch, Sora, Urbanist, Tenor Sans, Figtree, Gilda Display, Albert Sans, Jost (`@fontsource`) | Polices OFL embarquées | Libre |
| Icônes « Crête » | Dessin original ALTYO | Libre |
