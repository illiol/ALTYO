import { pluriel } from '../lib/pluriel';
import { getSecret, removeSecret, setSecret } from '../sync/secureStore';
import { useEffect, useRef, useState } from 'react';
import type { ActivityRecord, SportId } from '../types/altyo';
import {
  expiryWarning, garminPersonalExpStore, garminPersonalKeyStore, garminPersonalLastStore, garminSinceDay, knownStarts, syncGarminPersonal, testGarminKey
} from '../sync/garminPersonal';
import { toIso } from '../domain/planCalendar';

const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken';
const DURATIONS = [[30, '30 jours'], [90, '90 jours'], [180, '180 jours'], [365, '1 an']] as const;
const CHECKS = [
  'Ouvrir Garmin Connect (web) et se connecter',
  'Aller sur la page « Clé API personnelle », puis « Créer une clé »',
  'Lire et accepter les conditions de Garmin',
  'Choisir la durée de validité',
  'Cliquer sur « Créer » : la clé s’affiche une seule fois, la copier',
  'Cliquer sur « Terminé »'
];
const FAQ = [
  ['Garmin a refusé la clé', 'La clé a expiré, a été supprimée ou mal copiée (espace en trop, caractère manquant). Crées-en une nouvelle sur Garmin Connect et recolle-la sans la retaper.'],
  ['Garmin demande de patienter', 'Garmin limite le nombre de requêtes. Ce qui est déjà importé est conservé. Relance dans quelques minutes : l’import reprend sans retélécharger l’existant.'],
  ['Connexion impossible', 'Vérifie le réseau. Depuis un navigateur, Garmin peut refuser l’appel : l’assistant fonctionne dans l’appli Android.'],
  ['Je préfère ne pas utiliser de clé', 'Tu peux demander l’export complet de ton compte Garmin et importer le .zip reçu (même écran, plus bas), ou connecter Health Connect pour les séances récentes.']
];

const frDay = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const friendly = (e: any) =>
  /refusé|jeton|Garmin a|patienter|arrêté/.test(e?.message ?? '') ? e.message : 'Connexion à Garmin impossible. Vérifie le réseau ; depuis un navigateur, Garmin peut refuser l’appel : utilise l’appli Android.';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

type Period = 'all' | '12m' | 'date';

/** Assistant « Récupérer mon historique Garmin » (clé API personnelle) : la clé reste sur ce téléphone, jamais envoyée à ALTYO. */
export function GarminPersonalPanel({ userId, primarySport, activities, onActivitiesImported, onKey }: {
  userId: string; primarySport: SportId; activities: ActivityRecord[];
  onActivitiesImported: (a: ActivityRecord[], opts?: { history?: boolean; auto?: boolean }) => { imported: number; duplicates: number };
  onKey?: (has: boolean) => void; // état affiché par la carte Garmin
}) {
  const keyStore = garminPersonalKeyStore(userId), lastStore = garminPersonalLastStore(userId), expStore = garminPersonalExpStore(userId);
  const [hasKey, setHasKey] = useState(false);
  useEffect(() => { getSecret(keyStore).then((k) => setHasKey(!!k)); }, [keyStore]); // coffre-fort du téléphone (lot 5)
  useEffect(() => { onKey?.(hasKey); }, [hasKey, onKey]);
  const [exp, setExp] = useState<string | null>(() => read(expStore));
  const [step, setStep] = useState(0); // 0 = carte d'entrée, 1 à 5 = assistant
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const [days, setDays] = useState<number>(180);
  const [input, setInput] = useState('');
  const [tested, setTested] = useState(false);
  const [period, setPeriod] = useState<Period>('all');
  const [sinceDate, setSinceDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [result, setResult] = useState('');
  const [done, setDone] = useState(false);
  const [faq, setFaq] = useState(-1);
  const signal = useRef({ stopped: false });
  const today = toIso();

  const saveExpiry = (d: number) => { const iso = new Date(Date.now() + d * 86400000).toISOString(); localStorage.setItem(expStore, iso); setExp(iso); };

  const run = async (full: boolean, since?: string) => {
    const key = await getSecret(keyStore);
    if (!key) return setMsg('Aucune clé enregistrée.');
    setBusy(true); setDone(false); setMsg(''); signal.current = { stopped: false };
    try {
      const last = full ? null : read(lastStore);
      const r = await syncGarminPersonal({
        key, userId, fallbackSport: primarySport, sinceDay: since ?? garminSinceDay(last), isKnown: knownStarts(activities), onProgress: setMsg, signal: signal.current
      });
      const res = r.activities.length ? onActivitiesImported(r.activities, { history: !last, auto: true }) : { imported: 0, duplicates: 0 };
      if (!r.stopped) localStorage.setItem(lastStore, new Date().toISOString());
      const text = pluriel(
        `Garmin : ${res.imported} séance(s) ajoutée(s)` + (r.skippedKnown + res.duplicates ? `, ${r.skippedKnown + res.duplicates} déjà présente(s)` : '') +
        (r.failed ? `, ${r.failed} illisible(s)` : '') + '.') + (r.stopped ? ` Interrompu : ${r.stopped}` : '');
      setMsg(text); setResult(text); setDone(!r.stopped || res.imported > 0);
    } catch (e: any) {
      setMsg(friendly(e));
    }
    setBusy(false);
  };

  const testKey = async () => {
    const key = input.replace(/\s+/g, '');
    if (!key) return setMsg('Colle d’abord ta clé.');
    setBusy(true); setMsg('');
    try {
      await testGarminKey(key);
      await setSecret(keyStore, key); // coffre-fort du téléphone, jamais envoyée à ALTYO
      saveExpiry(days);
      setHasKey(true); setInput(''); setTested(true);
      setMsg('Clé valide : Garmin a répondu. Rien n’a été importé ; la clé est enregistrée sur ce téléphone.');
    } catch (e: any) {
      setTested(false); setMsg(friendly(e));
    }
    setBusy(false);
  };

  const launch = () => {
    if (period === 'date' && (!sinceDate || sinceDate > today)) return setMsg('Choisis une date passée.');
    const since = period === '12m' ? toIso(new Date(Date.now() - 365 * 86400000)) : period === 'date' ? sinceDate : undefined;
    run(true, since);
  };

  const forget = () => {
    removeSecret(keyStore);
    for (const k of [lastStore, expStore]) localStorage.removeItem(k);
    setHasKey(false); setExp(null); setTested(false); setDone(false); setStep(0);
    setMsg('Clé oubliée sur ce téléphone. Pour la révoquer chez Garmin, supprime-la sur la page Clé API personnelle de Garmin Connect.');
  };

  const go = (n: number) => { setStep(n); setMsg(''); setFaq(-1); };
  const box = 'rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1';
  const btn = 'px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold disabled:opacity-50';
  const primary = `${btn} border border-sky-500/50 text-sky-300 hover:bg-sky-500/10`, second = `${btn} bg-slate-800 text-slate-300`;
  const warn = expiryWarning(exp);
  const message = msg && <p className="text-sky-300" role="status">{msg}</p>;

  const faqBlock = (
    <div className={box}>
      <div className="font-semibold text-slate-200">Si ça ne marche pas</div>
      {FAQ.map(([q, a], i) => (
        <div key={q} className="border-t border-slate-800 pt-1">
          <button type="button" aria-expanded={faq === i} onClick={() => setFaq(faq === i ? -1 : i)} className="w-full text-left min-h-[44px] text-slate-200 font-medium">{faq === i ? '− ' : '+ '}{q}</button>
          {faq === i && <p className="text-slate-400 pb-2">{a}</p>}
        </div>
      ))}
    </div>
  );
  const nav = (back: boolean, next: boolean, label = 'Suivant') => (
    <div className="flex justify-between gap-2 pt-1">
      {back ? <button type="button" onClick={() => go(step - 1)} className={second}>Retour</button> : <span />}
      {next && <button type="button" disabled={busy} onClick={() => go(step + 1)} className={primary}>{label}</button>}
    </div>
  );
  const progress = (
    <div aria-hidden="true" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" tabIndex={-1} onClick={() => go(i)} className={`flex-1 h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-800'}`} />)}
    </div>
  );

  // Carte d'entrée
  if (step === 0) {
    return (
      <div className={`${box} text-xs`} aria-label="Récupérer mon historique Garmin">
        <h4 className="text-sm font-semibold text-slate-100">Récupérer mon historique Garmin</h4>
        <p className="text-slate-400">Importe toutes tes séances depuis ton compte Garmin, sans payer et sans passer par un serveur ALTYO. Un assistant te guide pas à pas.</p>
        {hasKey && (
          <p className="text-slate-300">
            Clé enregistrée sur ce téléphone{exp ? ` · valable jusqu’à environ le ${frDay(exp)}` : ''}.
          </p>
        )}
        {warn && <p className="text-amber-300" role="alert">{warn}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={() => go(1)} className={primary}>Ouvrir l’assistant</button>
          {hasKey && <button type="button" disabled={busy} onClick={() => run(false)} className={`${btn} bg-sky-500/20 text-sky-300`}>Synchroniser maintenant</button>}
          {hasKey && <button type="button" disabled={busy} onClick={forget} className={second}>Oublier la clé</button>}
          {!hasKey && <span className="text-xs text-slate-500">Avancé · environ 5 minutes</span>}
        </div>
        {message}
        <p className="text-sm text-slate-500 pt-1">Autres façons : importer l’export complet du compte (.zip), Health Connect (séances récentes), connexion Garmin.</p>
      </div>
    );
  }

  return (
    <div className={`${box} text-xs`} aria-label="Assistant historique Garmin">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-slate-100">Historique Garmin · étape {step} sur 5</h4>
        <button type="button" disabled={busy} onClick={() => go(0)} className={second}>Fermer</button>
      </div>
      {progress}

      {step === 1 && (
        <div className="space-y-2 pt-2">
          <div className={box}><b className="text-slate-200">Ce que ça fait</b><p className="text-slate-400">Garmin permet à chacun de créer une clé pour lire ses propres données. ALTYO l’utilise pour récupérer toutes tes séances (parcours, durée, dénivelé, fréquence cardiaque), puis les nouvelles à chaque ouverture de l’appli.</p></div>
          <div className={box}><b className="text-slate-200">Ce que ça ne fait pas</b><p className="text-slate-400">Pas de connexion en un clic, pas d’envoi de séances vers ta montre, pas de sommeil ni de santé.</p></div>
          <div className={box}><b className="text-slate-200">Gratuit, et tes données restent chez toi</b><p className="text-slate-400">Aucun paiement. La clé est gardée sur ce téléphone seulement, jamais envoyée à ALTYO ni sauvegardée en ligne. Tu peux la supprimer à tout moment.</p></div>
          <div className={`${box} border-amber-500/40`}><b className="text-amber-300">Usage personnel</b><p className="text-amber-200/90">Garmin réserve cette clé à tes propres données. Crée la tienne ; ne la partage jamais.</p></div>
          {nav(false, true, 'Commencer')}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-2 pt-2">
          <div className={box}>
            <a href={KEY_PAGE} target="_blank" rel="noreferrer" className={`${primary} inline-flex items-center`}>Ouvrir la page Garmin</a>
            <p className="text-slate-400 pt-1">S’ouvre dans le navigateur. Fais ces étapes sur ordinateur si possible : il est plus facile de copier la clé.</p>
          </div>
          <div className={box}>
            {CHECKS.map((c, i) => (
              <label key={c} className="flex gap-2 items-start py-1.5 border-t border-slate-800 first:border-0 min-h-[44px]">
                <input type="checkbox" checked={checks[i]} onChange={(e) => setChecks((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} className="mt-0.5" />
                <span className={checks[i] ? 'line-through text-slate-500' : 'text-slate-200'}>{i + 1}. {c}</span>
              </label>
            ))}
          </div>
          <fieldset className={box}>
            <legend className="font-semibold text-slate-200">Durée choisie chez Garmin</legend>
            <div className="flex flex-wrap gap-x-4">
              {DURATIONS.map(([d, l]) => (
                <label key={d} className="flex items-center gap-1.5 min-h-[44px]"><input type="radio" name="garmin-exp" checked={days === d} onChange={() => setDays(d)} />{l}</label>
              ))}
            </div>
            <p className="text-slate-400">Conseil : 180 jours ou 1 an pour un usage personnel. Garmin t’écrit environ une semaine avant l’expiration. ALTYO le rappellera aussi (date déclarée par toi, Garmin ne la communique pas).</p>
          </fieldset>
          {faqBlock}
          {nav(true, true)}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-2 pt-2">
          <div className={box}>
            <input type="password" autoComplete="off" aria-label="Clé API personnelle Garmin" placeholder="Colle ta clé ici" value={input} onChange={(e) => { setInput(e.target.value); setTested(false); }} className="w-full px-3 py-2 min-h-[44px] rounded-lg bg-slate-950 border border-slate-800" />
            <div className="flex gap-2 pt-1"><button type="button" disabled={busy} onClick={testKey} className={primary}>{busy ? 'Test en cours…' : 'Tester la clé'}</button></div>
            {message}
            <p className="text-slate-500">Le champ est masqué. Colle la clé sans la retaper ; les espaces sont retirés. Durée prévue : {DURATIONS.find(([d]) => d === days)?.[1]}.</p>
          </div>
          {faqBlock}
          {nav(true, tested || hasKey)}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-2 pt-2">
          <fieldset className={box} disabled={busy}>
            <legend className="font-semibold text-slate-200">Quelles séances importer ?</legend>
            {([['all', 'Tout l’historique', 'le plus complet, peut durer plusieurs minutes'], ['12m', 'Les 12 derniers mois', 'plus rapide'], ['date', 'Depuis une date', 'à choisir']] as const).map(([id, l, d]) => (
              <label key={id} className="flex items-start gap-2 py-1.5 border-t border-slate-800 first:border-0 min-h-[44px]">
                <input type="radio" name="garmin-period" checked={period === id} onChange={() => setPeriod(id)} className="mt-0.5" />
                <span><b className="text-slate-200">{l}</b> <span className="text-slate-400">· {d}</span></span>
              </label>
            ))}
            {period === 'date' && <input type="date" aria-label="Importer depuis le" max={today} value={sinceDate} onChange={(e) => setSinceDate(e.target.value)} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800" />}
          </fieldset>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={launch} className={primary}>{busy ? 'En cours…' : 'Lancer l’import'}</button>
            {busy && <button type="button" onClick={() => { signal.current.stopped = true; }} className={second}>Arrêter</button>}
          </div>
          {message}
          <p className="text-slate-500">Garde l’appli ouverte. Si Garmin demande de patienter, ce qui est importé est conservé et tu pourras reprendre.</p>
          {faqBlock}
          {nav(true, done && !busy)}
        </div>
      )}

      {step === 5 && (
        <div className="space-y-2 pt-2">
          <p className="text-emerald-300" role="status">{result || 'Aucun import lancé pour l’instant.'}</p>
          <div className={box}><b className="text-slate-200">Et maintenant ?</b><p className="text-slate-400">À chaque ouverture de l’appli, les nouvelles séances sont récupérées automatiquement. Retrouve tout dans Activités › Historique et Progrès, et dans l’onglet Carte.</p></div>
          <div className={box}>
            <b className="text-slate-200">Ta clé</b>
            <p className="text-slate-400">Enregistrée sur ce téléphone{exp ? `, valable jusqu’à environ le ${frDay(exp)}. Rappel une semaine avant.` : '.'}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" disabled={busy || !hasKey} onClick={() => run(false)} className={`${btn} bg-sky-500/20 text-sky-300`}>Synchroniser maintenant</button>
              <button type="button" disabled={busy} onClick={forget} className={second}>Oublier la clé</button>
            </div>
            <p className="text-slate-500">« Oublier » l’efface du téléphone. Pour la révoquer chez Garmin, supprime-la sur la page Clé API personnelle de Garmin Connect.</p>
          </div>
          {message}
          <div className="flex justify-between gap-2 pt-1">
            <button type="button" onClick={() => go(4)} className={second}>Retour</button>
            <button type="button" disabled={busy} onClick={() => go(0)} className={primary}>Terminer</button>
          </div>
        </div>
      )}
    </div>
  );
}
