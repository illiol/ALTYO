import { errorText } from './errorText';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { Fix } from './gpsRecorder';
import { rememberPosition } from './lastPosition';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

export const isNativeGps = () => Capacitor.isNativePlatform();

/**
 * Suit la position. Android : plugin communautaire avec service de premier plan (notification),
 * qui continue écran verrouillé. Navigateur : watchPosition, qui s'arrête quand la page passe en arrière-plan.
 * Retourne la fonction d'arrêt.
 */
export async function watchLocation(
  onFix: (f: Fix) => void,
  onError: (message: string, needsSettings?: boolean) => void,
  notice: { title: string; message: string } = { title: 'ALTYO enregistre ta sortie', message: 'Arrête l’enregistrement dans l’appli pour couper le GPS.' }
): Promise<() => void> {
  const rawOnFix = onFix;
  onFix = (f) => { rememberPosition(f.lat, f.lon); rawOnFix(f); };
  if (isNativeGps()) {
    const id = await BackgroundGeolocation.addWatcher(
      {
        backgroundTitle: notice.title,
        backgroundMessage: notice.message,
        requestPermissions: true,
        stale: false,
        distanceFilter: 5
      },
      (loc, err) => {
        if (err) return onError(err.code === 'NOT_AUTHORIZED' ? 'Localisation refusée : autorise-la dans les réglages.' : errorText(err), err.code === 'NOT_AUTHORIZED');
        if (loc) onFix({ lat: loc.latitude, lon: loc.longitude, alt: loc.altitude, accuracy: loc.accuracy, time: loc.time ?? Date.now() });
      }
    );
    return () => void BackgroundGeolocation.removeWatcher({ id });
  }

  if (!('geolocation' in navigator)) {
    onError('Ce navigateur ne fournit pas la localisation.');
    return () => undefined;
  }
  const id = navigator.geolocation.watchPosition(
    (p) => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude, accuracy: p.coords.accuracy, time: p.timestamp }),
    (e) => onError(e.code === e.PERMISSION_DENIED ? 'Localisation refusée par le navigateur.' : 'Position introuvable : sors à l’air libre et réessaie.'),
    { enableHighAccuracy: true, maximumAge: 0 }
  );
  return () => navigator.geolocation.clearWatch(id);
}

export const openLocationSettings = () => BackgroundGeolocation.openSettings();
