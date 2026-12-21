// Retour haptique court sur les actions importantes (valider une séance, démarrer un enregistrement, enregistrer le
// journal). Vibration du système Android via le WebView (permission VIBRATE) ; sans effet ailleurs.
export function haptic(ms = 15) {
  try { navigator.vibrate?.(ms); } catch { /* vibreur absent ou refusé : rien à faire */ }
}
