import React, { useEffect, useState } from 'react';
import lockup from '../assets/brand/lockup-principal.png';
import { Play, LogIn, UserPlus, ShieldCheck, KeyRound } from 'lucide-react';
import { AthleteProfile } from '../types/altyo';
import { supabase, isCloudConfigured } from '../lib/supabase';
import { loadLocalProfiles, saveLocalProfile, checkLocalPin, type LocalProfileEntry } from '../lib/account';
import { LocalUnlock } from './LocalUnlock';
import { OAUTH_REDIRECT, appleSignInEnabled, listenSignInCallback, openProviderSignIn, openStravaAuthorization, stravaClientId } from '../lib/cloudServices';
import { errorText } from '../lib/errorText';

interface Props {
  onAuthenticated: (profile: AthleteProfile) => void;
  onEnterDemo: () => void;
}

export const AuthGate: React.FC<Props> = ({ onAuthenticated, onEnterDemo }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedProfiles, setSavedProfiles] = useState<LocalProfileEntry[]>([]);
  const [opening, setOpening] = useState<LocalProfileEntry | null>(null);

  useEffect(() => {
    setSavedProfiles(Object.values(loadLocalProfiles()));
  }, []);

  useEffect(
    () =>
      listenSignInCallback((user, err) => {
        setLoading(false);
        if (!user) return setError(`Connexion impossible : ${err ?? 'réponse vide'}`);
        onAuthenticated({
          id: user.id,
          email: user.email || '',
          fullName: (user.user_metadata?.full_name as string) || (user.email || 'Athlète ALTYO').split('@')[0],
          isDemo: false,
          primarySport: 'trail',
          level: 'intermediaire',
          weeklyHoursTarget: 0,
          coachStyle: 'bienveillant'
        });
      }),
    [onAuthenticated]
  );

  const handleProvider = async (provider: 'google' | 'apple' | 'strava') => {
    const name = { google: 'Google', apple: 'Apple', strava: 'Strava' }[provider];
    setError('');
    setInfo('');
    try {
      setLoading(true);
      if (provider === 'strava') await openStravaAuthorization('login');
      else await openProviderSignIn(provider);
      setInfo(`Termine la connexion dans la page ${name} qui vient de s’ouvrir.`);
    } catch (e: any) {
      setError(`Connexion ${name} impossible : ${errorText(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      setError('Saisis une adresse email et un mot de passe.');
      return;
    }

    setLoading(true);
    try {
      if (isCloudConfigured && supabase) {
        if (mode === 'signup') {
          const { data, error: signUpErr } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: { emailRedirectTo: OAUTH_REDIRECT, data: { full_name: fullName.trim() || 'Athlète ALTYO' } } // le lien de confirmation rouvre ALTYO
          });
          if (signUpErr) throw signUpErr;
          if (!data.session) {
            setInfo('Compte créé. Vérifie ta boîte mail pour confirmer ton adresse puis connecte-toi.');
            setLoading(false);
            return;
          }
          const user = data.user!;
          onAuthenticated({
            id: user.id,
            email: user.email || cleanEmail,
            fullName: fullName.trim() || 'Athlète ALTYO',
            isDemo: false,
            primarySport: 'trail',
            level: 'intermediaire',
            weeklyHoursTarget: 0,
            coachStyle: 'bienveillant'
          });
        } else {
          const { data, error: signInErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password
          });
          if (signInErr) throw signInErr;
          const user = data.user;
          onAuthenticated({
            id: user.id,
            email: user.email || cleanEmail,
            fullName: (user.user_metadata?.full_name as string) || cleanEmail.split('@')[0],
            isDemo: false,
            primarySport: 'trail',
            level: 'intermediaire',
            weeklyHoursTarget: 0,
            coachStyle: 'bienveillant'
          });
        }
      } else {
        const localMap = loadLocalProfiles();
        if (mode === 'signup') {
          if (localMap[cleanEmail]) {
            setError('Un profil local existe déjà avec cet email. Passe en mode Connexion.');
            setLoading(false);
            return;
          }
          const newProfile: AthleteProfile = {
            id: `local_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`,
            email: cleanEmail,
            fullName: fullName.trim() || cleanEmail.split('@')[0],
            isDemo: false,
            primarySport: 'trail',
            level: 'intermediaire',
            weeklyHoursTarget: 0,
            coachStyle: 'bienveillant'
          };
          await saveLocalProfile(cleanEmail, newProfile, password);
          onAuthenticated(newProfile);
        } else {
          const found = localMap[cleanEmail];
          if (!found) {
            setError('Aucun profil local trouvé pour cet email. Crée un compte ou teste le Mode Démo.');
            setLoading(false);
            return;
          }
          if (!(await checkLocalPin(cleanEmail, found, password))) {
            setError('Mot de passe incorrect.');
            setLoading(false);
            return;
          }
          onAuthenticated(found.profile);
        }
      }
    } catch (err: any) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <h1 className="flex justify-center">
            <img src={lockup} alt="ALTYO, go beyond yourself, smart multisport coaching" className="w-40 h-auto" />
          </h1>
          <p className="text-sm text-slate-400">
            Coach sportif intelligent multisport • Planification adaptative & Cartographie 2D/3D
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-xl space-y-5">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`py-2 text-sm font-medium rounded-lg transition ${
                mode === 'login' ? 'bg-sky-500/[0.14] ring-1 ring-sky-500 text-sky-400' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); setInfo(''); }}
              className={`py-2 text-sm font-medium rounded-lg transition ${
                mode === 'signup' ? 'bg-sky-500/[0.14] ring-1 ring-sky-500 text-sky-400' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Créer un compte
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Nom complet</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Martin"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="athlete@exemple.fr"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Mot de passe</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}
            {info && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {loading ? 'Chargement...' : mode === 'login' ? 'Se connecter' : 'Créer mon espace vierge'}
            </button>
          </form>

          {isCloudConfigured && (
            <button
              type="button"
              onClick={() => handleProvider('google')}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <span aria-hidden="true" className="font-bold text-base text-sky-600">G</span>
              Continuer avec Google
            </button>
          )}

          {!isCloudConfigured && (
            <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              Connexion Google et coach Gemini indisponibles : cette version d’ALTYO a été compilée sans l’adresse du serveur
              (VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY). Les comptes créés ici restent sur ce téléphone.
            </p>
          )}

          {isCloudConfigured && appleSignInEnabled && (
            <button
              type="button"
              onClick={() => handleProvider('apple')}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-black hover:bg-slate-950 border border-slate-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              Continuer avec Apple
            </button>
          )}

          {isCloudConfigured && stravaClientId && (
            <button
              type="button"
              onClick={() => handleProvider('strava')}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e04402] text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              Continuer avec Strava
            </button>
          )}

          {savedProfiles.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-xs text-slate-400 flex items-center gap-1">
                <KeyRound className="w-3 h-3 text-emerald-400" /> Comptes locaux de ce téléphone :
              </div>
              {opening && <LocalUnlock key={opening.profile.id} entry={opening} action="Ouvrir" onUnlocked={() => onAuthenticated(opening.profile)} onCancel={() => setOpening(null)} />}
              <div className="flex flex-wrap gap-1.5">
                {savedProfiles.map((entry) => (
                  <button
                    key={entry.profile.id}
                    type="button"
                    onClick={() => setOpening(entry)}
                    className="min-h-[44px] px-3 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200"
                  >
                    {entry.profile.fullName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-800" />
            <span className="flex-shrink mx-3 text-xs text-slate-500">OU</span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 transition"
          >
            <Play className="w-4 h-4 text-amber-400" />
            Explorer le Mode Démo (données complètes isolées)
          </button>

          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isCloudConfigured
                ? 'Synchronisation Cloud Supabase active'
                : 'Mode local hors-ligne actif (données isolées sur l’appareil)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
