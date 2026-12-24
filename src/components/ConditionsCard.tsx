import React, { useEffect, useState } from 'react';
import { CloudSun, Mountain, Sunrise, Sunset, Wind } from 'lucide-react';
import { CONSENT_KEY, RISK_COLOR, RISK_LABEL, loadConditions, weatherLabel, type BeraResult, type Conditions } from '../lib/conditions';
import { fetchBera } from '../lib/cloudServices';
import { isCloudConfigured } from '../lib/supabase';

const when = (iso: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Bulletin avalanche du massif : niveau publié par Météo-France, jamais réinterprété ni présenté comme « sans danger ». */
export function BeraBlock({ position }: { position: { lat: number; lon: number } }) {
  const [res, setRes] = useState<BeraResult | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    fetchBera(position.lat, position.lon).then((r) => alive && setRes(r)).catch((e) => alive && setError(String(e?.message ?? e)));
    return () => { alive = false; };
  }, [position.lat, position.lon]);
  if (error) return <p className="text-sm text-amber-300">Bulletin avalanche indisponible : {error}</p>;
  if (!res) return <div className="h-12 rounded-xl bg-slate-800/60 animate-pulse" aria-label="Chargement du bulletin avalanche" />;
  if (!res.massif) return null; // hors des massifs couverts : rien à afficher
  if (res.offSeason || !res.bulletin) return <p className="text-sm text-slate-400">Bulletin avalanche {res.massif.name} : pas de bulletin publié en ce moment (hors saison).</p>;
  const b = res.bulletin;
  const badge = (r: number | null) => r ? <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-bold text-[#0B0F14] tabular-nums" style={{ background: RISK_COLOR[r] }}>{r}</span> : null;
  return (
    <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-3 space-y-1.5">
      <p className="text-xs uppercase tracking-wider text-slate-400">Bulletin avalanche · {b.massif || res.massif.name}</p>
      {b.riskMax ? (
        <div className="flex items-center gap-2">
          {badge(b.riskMax)}
          <p className="text-sm font-semibold">Risque {b.riskMax} – {RISK_LABEL[b.riskMax]}{b.risk2 && b.altitude ? ` (${b.risk1} sous ${b.altitude} m, ${b.risk2} au-dessus)` : ''}</p>
        </div>
      ) : <p className="text-sm">Niveau de risque non indiqué dans ce bulletin.</p>}
      {b.riskJ2 && <p className="text-sm text-slate-300">Le lendemain : risque {b.riskJ2} – {RISK_LABEL[b.riskJ2]}.</p>}
      {b.slopes.length > 0 && <p className="text-sm text-slate-300">Pentes les plus exposées : {b.slopes.length === 8 ? 'toutes orientations' : b.slopes.join(', ')}.</p>}
      {b.summary && <p className="text-sm text-slate-300">{b.summary}</p>}
      <p className="text-sm text-slate-400">Source : Météo-France, bulletin du {when(b.bulletinDate)}, valable jusqu’au {when(b.validUntil)}. Un risque faible n’est jamais une absence de risque : en cas de doute, renonce ou choisis un itinéraire moins exposé.</p>
    </div>
  );
}

const hhmm = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/**
 * Conditions du jour autour de la dernière position connue. La première fois, l'utilisateur accepte l'envoi de sa
 * position arrondie (≈ 10 km) à Open-Meteo ; ensuite elles se chargent seules. Jamais de « sans danger » : on renvoie
 * au bulletin avalanche officiel.
 */
export function ConditionsCard({ position, where = 'de ta dernière position' }: { position: { lat: number; lon: number } | null; where?: string }) {
  const [ok, setOk] = useState(() => { try { return localStorage.getItem(CONSENT_KEY) === '1'; } catch { return false; } });
  const [data, setData] = useState<Conditions | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ok || !position) return;
    let alive = true;
    setError('');
    loadConditions(position.lat, position.lon)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(`Conditions indisponibles (${e?.message ?? e}). Vérifie la connexion.`));
    return () => { alive = false; };
  }, [ok, position?.lat, position?.lon]);

  const accept = () => { try { localStorage.setItem(CONSENT_KEY, '1'); } catch { /* accord valable pour cette ouverture */ } setOk(true); };

  return (
    <section aria-label="Conditions du jour" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
      <h2 className="text-xs uppercase tracking-wider text-slate-400">Conditions du jour</h2>
      {!position ? (
        <p className="text-sm text-slate-300">Position inconnue : enregistre une sortie ou utilise « Me localiser » sur la carte pour voir la météo de ton secteur.</p>
      ) : !ok ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-300">Météo, isotherme 0 °C et heures du soleil autour {where}. Ta position, arrondie à environ 10 km, est envoyée à Open-Meteo.</p>
          <button type="button" onClick={accept} className="min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-sm font-semibold">Afficher les conditions</button>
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
          <p className="text-sm text-slate-400">Source : Open-Meteo, prévision chargée à {hhmm(data.fetchedAt)}, autour {where}.</p>
          {isCloudConfigured && position ? <BeraBlock position={position} /> : (
            <p className="text-sm text-slate-400">En montagne enneigée, consulte le{' '}
              <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noreferrer" className="underline text-slate-300">bulletin avalanche de Météo-France</a> avant de partir.</p>
          )}
        </>
      )}
    </section>
  );
}
