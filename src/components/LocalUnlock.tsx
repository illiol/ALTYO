import { useState } from 'react';
import { checkLocalPin, saveLocalProfile, type LocalProfileEntry } from '../lib/account';
import { errorText } from '../lib/errorText';

/**
 * Mot de passe d'un compte local avant de l'ouvrir ou de le reprendre. Un compte d'avant le 26/12/2026 s'ouvrait sans rien demander :
 * son mot de passe est peut-être oublié, on en fait choisir un nouveau, une seule fois.
 */
export function LocalUnlock({ entry, action, onUnlocked, onCancel }: { entry: LocalProfileEntry; action: string; onUnlocked: () => void; onCancel: () => void }) {
  const [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const { email, fullName } = entry.profile, first = !entry.asked;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(''); setBusy(true);
    try {
      if (first) {
        if (password.trim().length < 4) return setError('Choisis au moins 4 caractères.');
        await saveLocalProfile(email, entry.profile, password);
      } else if (!(await checkLocalPin(email, entry, password))) return setError('Mot de passe incorrect.');
      onUnlocked();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} aria-label={`Compte local ${fullName}`} className="space-y-3 rounded-xl border border-slate-700 p-3 text-sm">
      <p className="text-slate-200">{first
        ? `Le compte « ${fullName} » s’ouvrait sans mot de passe. Choisis-en un : il sera demandé à chaque connexion. Note-le, ALTYO ne pourra pas le retrouver.`
        : `Saisis le mot de passe du compte « ${fullName} ».`}</p>
      <label className="block space-y-1">
        <span className="text-slate-300">{first ? 'Nouveau mot de passe' : 'Mot de passe'}</span>
        <input type="password" autoFocus autoComplete={first ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-950 border border-slate-800" />
      </label>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-semibold disabled:opacity-50">{action}</button>
        <button type="button" onClick={onCancel} className="min-h-[44px] px-4 rounded-xl border border-slate-700">Annuler</button>
      </div>
    </form>
  );
}
