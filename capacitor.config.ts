import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.altyo.outdoor',
  appName: 'ALTYO v6',
  webDir: 'dist',
  backgroundColor: '#0B1120',
  server: {
    androidScheme: 'https'
  },
  android: {
    // Requis par @capacitor-community/background-geolocation : sans lui, les positions s'arrêtent après 5 min en arrière-plan (README du plugin)
    useLegacyBridge: true
  }
};

export default config;
