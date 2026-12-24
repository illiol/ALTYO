# Wearables & Strava Multi-Provider Connector Pack

Architecture complète prête à intégrer (Backend Supabase + TypeScript + Pont mobile Android Health Connect) pour synchroniser **Strava** et **l'ensemble des montres et capteurs du marché**.

## Couverture des APIs incluses

### 1. APIs Cloud OAuth2 + Webhooks (Serveur à Serveur)
Liste affichée par l'appli (`providers_registry.ts`). Les conversions `providers/*.ts`, jamais branchées, ont été retirées le 24 décembre 2026 (elles restent dans l'historique Git).
- **Strava** : Activités, segments, métriques cardio/puissance/dénivelé, webhooks push.
- **Garmin Connect** : Garmin Health & Activity API (activités, dailies, sommeil, HRV, stress).
- **Polar AccessLink** : Exercices, activité quotidienne, Nightly Recharge.
- **Suunto Cloud API** : Entraînements multisports, traces, métriques cardio.
- **COROS Open API** : Activités endurance, puissance, dénivelé, données quotidiennes.
- **Fitbit / Google Health API** : Montres Fitbit et Google Pixel Watch.
- **Withings API** : Montres hybrides ScanWatch, balances, sommeil.
- **Oura Cloud API v2** : Bagues Oura (sommeil, readiness, activités).
- **WHOOP Developer API** : Bracelets WHOOP (strain, recovery, HRV, sommeil).
- **Wahoo Cloud API** : Montres ELEMNT RIVAL et compteurs vélo.
- **Ultrahuman Partner API** : Bagues Ultrahuman Ring AIR.

### 2. SDKs Locaux Mobile (Pour les marques sans API Cloud publique)
- **Android Health Connect** (`android_health_connect/HealthConnectBridge.kt`) : Récupère en un seul point les données de **Samsung Galaxy Watch** (Samsung Health), **Amazfit / Zepp**, **Xiaomi / Mi Fitness**, **Huawei Watch**, **Pixel Watch**, ainsi que la synchro locale Garmin/Polar/Coros/Suunto.
- **Apple HealthKit** (déclaré dans `providers_registry.ts`) : Requis côté iOS pour **Apple Watch**.

## Déploiement rapide
1. Exécuter `supabase/001_wearables_schema.sql` dans l'éditeur SQL Supabase.
2. Configurer les clés OAuth dans `.env` (voir `.env.example`).
3. Déployer les Edge Functions `supabase/wearables-oauth.ts` et `supabase/wearables-webhook.ts`.
4. Intégrer `HealthConnectBridge.kt` dans le module Android pour couvrir Samsung, Amazfit, Xiaomi et Huawei.
