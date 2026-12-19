// Dernière position connue (pour centrer la carte au bon endroit) et localisation ponctuelle « Me localiser ».
// Stockée sur l'appareil seulement ; jamais envoyée.
const KEY = 'altyo.lastPosition';
export interface LastPos { lat: number; lon: number; t: number }

let lastWrite = 0;
export function rememberPosition(lat: number, lon: number, now = Date.now()) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || now - lastWrite < 10_000) return; // au plus toutes les 10 s
  lastWrite = now;
  try { localStorage.setItem(KEY, JSON.stringify({ lat, lon, t: now })); } catch { /* non conservé */ }
}
export function lastPosition(): LastPos | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? v : null;
  } catch { return null; }
}

/** France entière : repli quand on ne sait rien de l'utilisateur (mieux que des Alpes arbitraires). */
export const FRANCE_CENTER = { lat: 46.6, lon: 2.4, zoom: 5 };

/** Où centrer la carte : parcours, sinon dernière position, sinon dernière sortie, sinon la France. */
export function initialView(opts: { guideStart?: [number, number] | null; activityStart?: { lat: number; lon: number } | null }): { lat: number; lon: number; zoom: number } {
  if (opts.guideStart) return { lat: opts.guideStart[1], lon: opts.guideStart[0], zoom: 12 };
  const p = lastPosition();
  if (p) return { lat: p.lat, lon: p.lon, zoom: 12 };
  if (opts.activityStart) return { ...opts.activityStart, zoom: 12 };
  return FRANCE_CENTER;
}

/** Une position (sur demande de l'utilisateur : c'est là que le navigateur ou Android demande la permission). */
export function locateOnce(): Promise<{ lat: number; lon: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return reject(new Error('Ce navigateur ne fournit pas la localisation.'));
    navigator.geolocation.getCurrentPosition(
      (p) => { rememberPosition(p.coords.latitude, p.coords.longitude, Date.now() + 10_001); resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }); },
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Localisation refusée : autorisez-la dans les réglages.' : 'Position introuvable : sortez à l’air libre et réessayez.')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 }
    );
  });
}
