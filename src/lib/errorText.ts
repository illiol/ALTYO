const OFFLINE = 'Serveur injoignable : vérifie la connexion internet.';
/** Code ou texte d'une erreur (navigateur, Supabase, téléphone) → ce qui se passe et quoi faire. */
const KNOWN: [RegExp, string][] = [
  [/failed to fetch|fetch failed|networkerror|network request failed|load failed|failed to send a request|unable to resolve host/i, OFFLINE],
  [/timed? ?out|timeout|aborted/i, 'Pas de réponse à temps : vérifie la connexion, puis réessaie.'],
  [/invalid_credentials|invalid login credentials/i, 'Adresse e-mail ou mot de passe incorrect. Si tu as créé ton compte avec Google, utilise « Continuer avec Google ».'],
  [/email_not_confirmed|email not confirmed/i, 'Adresse pas encore confirmée : ouvre le lien reçu par e-mail, puis reconnecte-toi.'],
  [/user_already_exists|email_exists|already registered/i, 'Un compte existe déjà avec cette adresse : passe en mode Connexion.'],
  [/weak_password|password should|password is too weak/i, 'Mot de passe trop faible : choisis-en un plus long, avec des lettres et des chiffres.'],
  [/email_address_invalid|unable to validate email|email address .* is invalid/i, 'Adresse e-mail invalide : vérifie-la.'],
  [/over_\w+_rate_limit|rate limit|too many requests|for security purposes/i, 'Trop d’essais : attends quelques minutes, puis réessaie.'],
  [/signup_disabled|signups? not allowed/i, 'Les inscriptions sont fermées pour le moment.'],
  [/otp_expired|bad_code_verifier|flow_state_|code verifier|invalid or has expired/i, 'Lien de connexion expiré : recommence la connexion.'],
  [/session_expired|session_not_found|refresh_token|refresh token|jwt|auth session missing/i, 'Session expirée : reconnecte-toi.'],
  [/access_denied/i, 'Connexion annulée.'],
  [/quotaexceeded|exceeded the quota/i, 'Stockage de l’appareil plein : libère de la place, puis réessaie.'],
  [/permission denied|row-level security/i, 'Le serveur refuse l’enregistrement : les droits d’accès aux tables ne sont pas en place (script SQL à lancer dans Supabase).'],
  [/non-2xx/i, 'Le serveur a répondu par une erreur. Réessaie dans quelques minutes.']
];
const FRENCH = /[àâçéèêîôûù’]|(^|\W)(le|la|les|de|du|des|un|une|ou|non|pas|sur|est|manquante?s?|atteinte?|inconnue?|refusée?|serveur|connexion|indisponible|invalide|illisible|impossible)(\W|$)/i;

/** Message d'erreur à afficher : toujours en français. Un texte inconnu en anglais garde son détail, utile pour chercher la cause. */
export function errorText(e: unknown): string {
  const err = e as { message?: unknown; code?: unknown; name?: unknown } | null | undefined;
  const message = typeof e === 'string' ? e : typeof err?.message === 'string' ? err.message : '';
  const known = KNOWN.find(([re]) => re.test(`${err?.code ?? ''} ${err?.name ?? ''} ${message}`));
  if (known) return known[1];
  if (FRENCH.test(message)) return message;
  return `Erreur inattendue${message ? ` (détail technique : ${message})` : ''}. Réessaie.`;
}
