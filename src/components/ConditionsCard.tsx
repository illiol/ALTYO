import React, { useEffect, useState } from 'react';
import { CloudSun, Mountain, Sunrise, Sunset, Wind } from 'lucide-react';
import { CONSENT_KEY, loadConditions, weatherLabel, type Conditions } from '../lib/conditions';

const hhmm = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/**
 * Conditions du jour autour de la dernière position connue. La première fois, l'utilisateur accepte l'envoi de sa
 * position arrondie (≈ 10 km) à Open-Meteo ; ensuite elles se chargent seules. Jamais de « sans danger » : on renvoie
 * au bulletin avalanche officiel.
 */
export function ConditionsCard({ position }: { position: { lat: number; lon: number } | null }) {
  const [ok, setOk] = useState(() => { try { return localStorage.getItem(CONSENT_KEY) === '1'; } catch { return false; } });
  const [data, setData] = useState<Conditions | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ok || !position) return;
    let alive = true;
    setError('');
    loadConditions(position.lat, position.lon)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(`Conditions indisponibles (${e?.message ?? e}). Vérifiez la connexion.`));
    return () => { alive = false; };
  }, [ok, position?.lat, position?.lon]);

  const accept = () => { try { localStorage.setItem(CONSENT_KEY, '1'); } catch { /* accord valable pour cette ouverture */ } setOk(true); };

  return (
    <section aria-label="Conditions du jour" className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
      <h2 className="text-xs uppercase tracking-wider text-slate-400">Conditions du jour</h2>
      {!position ? (
        <p className="text-sm text-slate-300">Position inconnue : enregistrez une sortie ou utilisez « Me localiser » sur la carte pour voir la météo de votre secteur.</p>
      ) : !ok ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-300">Météo, isotherme 0 °C et heures du soleil autour de votre dernière position. Votre position, arrondie à environ 10 km, est envoyée à Open-Meteo.</p>
          <button type="button" onClick={accept} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold">Afficher les conditions</button>
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-amber-300">{error}</p>
      ) : !data ? (
        <div className="h-24 rounded-xl bg-slate-800/60 animate-pulse motion-reduce:animate-none" aria-label="Chargement des conditions" />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <CloudSun className="w-6 h-6 text-sky-300 shrink-0" aria-hidden="true" />
            <p className="text-2xl font-bold tabular-nums whitespace-nowrap">{Math.round(data.tempC)} °C</p>
            <p className="text-sm text-slate-300 min-w-0">{weatherLabel(data.weatherCode)} · {Math.round(data.tMinC)} à {Math.round(data.tMaxC)} °C{data.precipProbPct != null ? ` · précipitations ${data.precipProbPct} %` : ''}</p>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-xs text-slate-400 flex items-center gap-1"><Mountain className="w-3.5 h-3.5" aria-hidden="true" />Isotherme 0 °C</dt><dd className="font-semibold tabular-nums">{data.freezingLevelM != null ? `${data.freezingLevelM} m` : '—'}</dd></div>
            <div><dt className="text-xs text-slate-400 flex items-center gap-1"><Wind className="w-3.5 h-3.5" aria-hidden="true" />Vent / rafales</dt><dd className="font-semibold tabular-nums">{Math.round(data.windKmh)} / {Math.round(data.gustKmh)} km/h</dd></div>
            <div><dt className="text-xs text-slate-400 flex items-center gap-1"><Sunrise className="w-3.5 h-3.5" aria-hidden="true" /><Sunset className="w-3.5 h-3.5" aria-hidden="true" />Soleil</dt><dd className="font-semibold tabular-nums">{data.sunrise} – {data.sunset}</dd></div>
          </dl>
          <p className="text-xs text-slate-400">
            Source : Open-Meteo, prévision chargée à {hhmm(data.fetchedAt)}, autour de votre dernière position. En montagne enneigée, consultez le{' '}
            <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noreferrer" className="underline text-slate-300">bulletin avalanche de Météo-France</a> avant de partir.
          </p>
        </>
      )}
    </section>
  );
}
