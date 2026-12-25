import { formatNumber } from './format';
// Partage de position : le message est construit sur le téléphone et ne part que si l'utilisateur choisit un envoi
// (SMS, partage système) ; ALTYO n'envoie rien à un serveur. Le lien ouvre OpenStreetMap (simple lien, pas de tuiles).
export interface ShareInput { lat: number; lon: number; accuracyM?: number | null; routeName?: string; remainingKm?: number }

export function positionMessage(i: ShareInput): string {
  const c = `${i.lat.toFixed(5)}, ${i.lon.toFixed(5)}`;
  const lines = [
    `Ma position (ALTYO) : ${c}${i.accuracyM ? ` (précision ±${Math.round(i.accuracyM)} m)` : ''}`,
    `https://www.openstreetmap.org/?mlat=${i.lat.toFixed(6)}&mlon=${i.lon.toFixed(6)}#map=16/${i.lat.toFixed(5)}/${i.lon.toFixed(5)}`
  ];
  if (i.routeName) lines.push(`Parcours : ${i.routeName}${i.remainingKm !== undefined ? `, il me reste ${formatNumber(i.remainingKm, 1, 1)} km` : ''}`);
  lines.push(`Envoyé le ${new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`);
  return lines.join('\n');
}

export const smsHref = (text: string) => `sms:?body=${encodeURIComponent(text)}`;
export const canShareNative = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
