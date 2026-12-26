import { gainText } from '../lib/elevation';
import { useBack, useModal } from '../lib/backStack';
import { pluriel } from '../lib/pluriel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, MapPin, Mountain, Route, Search, X } from 'lucide-react';
import type { ActivityRecord } from '../types/altyo';
import type { GuideRoute } from '../lib/guide';
import { loadPeaks, searchAll, summitVisits, usualStarts, type Peak } from '../lib/summits';
import { ConditionsCard } from './ConditionsCard';
import { formatNumber } from '../lib/format';
import { errorText } from '../lib/errorText';

const PEAKS_OK = 'altyo.peaks.ok';
const fmtDate = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

interface Props {
  activities: ActivityRecord[];
  guides: GuideRoute[];
  position: { lat: number; lon: number } | null;
  onOpenActivity: (id: string) => void;
  onOpenGuide: (id: string) => void;
  onSummitGoal: (peak: Peak, gainM: number | null) => void;
  onClose: () => void;
}

/** Recherche globale plein écran : sommets (OpenStreetMap), itinéraires importés, sorties du journal. */
export function GlobalSearch({ activities, guides, position, onOpenActivity, onOpenGuide, onSummitGoal, onClose }: Props) {
  const [q, setQ] = useState('');
  const [peaks, setPeaks] = useState<Peak[]>([]);
  const [peaksState, setPeaksState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [peaksError, setPeaksError] = useState('');
  const [ok, setOk] = useState(() => { try { return localStorage.getItem(PEAKS_OK) === '1'; } catch { return false; } });
  const [peak, setPeak] = useState<Peak | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useBack(true, onClose);
  const box = useModal(!peak);

  useEffect(() => { input.current?.focus(); }, []);
  // Plein écran : l'appli derrière ne défile plus tant que la recherche est ouverte
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev; }; }, []);
  useEffect(() => {
    if (!ok || !position) return;
    setPeaksState('loading');
    loadPeaks(position.lat, position.lon)
      .then((p) => { setPeaks(p); setPeaksState('ok'); })
      .catch((e) => { setPeaksError(errorText(e)); setPeaksState('error'); });
  }, [ok, position?.lat, position?.lon]);

  const res = useMemo(() => searchAll(q, { peaks, guides, activities }), [q, peaks, guides, activities]);
  const none = q.trim().length >= 2 && !res.peaks.length && !res.guides.length && !res.activities.length;

  if (peak) return <SummitSheet peak={peak} activities={activities} onOpenActivity={onOpenActivity} onGoal={onSummitGoal} onBack={() => setPeak(null)} />;

  const row = 'w-full min-h-[52px] px-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 flex items-center gap-3 text-left';
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Rechercher" className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto">
      <div className="max-w-3xl mx-auto p-4 space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 min-h-[48px] rounded-xl bg-slate-900 border border-slate-700">
            <Search className="w-5 h-5 text-slate-400" aria-hidden="true" />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sommet, itinéraire, sortie…" aria-label="Rechercher un sommet, un itinéraire ou une sortie"
              className="flex-1 bg-transparent text-base text-slate-100 placeholder:text-slate-500 outline-none" />
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer la recherche" className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>

        {!ok && position && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
            <p className="text-sm text-slate-300">Pour chercher aussi les sommets autour de toi, ALTYO charge une fois la liste des sommets d’OpenStreetMap dans un rayon de 25 km. Ta position, arrondie à environ 10 km, est envoyée au serveur OpenStreetMap ; la liste reste ensuite 30 jours sur le téléphone.</p>
            <button type="button" onClick={() => { try { localStorage.setItem(PEAKS_OK, '1'); } catch { /* accord pour cette ouverture */ } setOk(true); }} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold">Charger les sommets</button>
          </div>
        )}
        {peaksState === 'loading' && <div role="status" aria-label="Chargement des sommets" className="h-12 rounded-xl bg-slate-800/60 animate-pulse" />}
        {peaksState === 'error' && <p role="alert" className="text-sm text-amber-300">Sommets indisponibles : {peaksError}</p>}
        {!position && <p className="text-sm text-slate-400">Position inconnue : seuls tes itinéraires et tes sorties sont cherchés. Enregistre une sortie pour chercher aussi les sommets autour de toi.</p>}

        {q.trim().length < 2 ? (
          <p className="text-sm text-slate-400">Tape au moins deux lettres{peaksState === 'ok' ? ` (${peaks.length} sommets chargés autour de toi)` : ''}.</p>
        ) : none ? (
          <p className="text-sm text-slate-400">Aucun résultat pour « {q} ».</p>
        ) : (
          <>
            {res.peaks.length > 0 && (
              <section aria-label="Sommets" className="space-y-2">
                <h2 className="text-xs uppercase tracking-wider text-slate-400">Sommets</h2>
                {res.peaks.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPeak(p)} className={row}>
                    <Mountain className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
                    <span className="flex-1 text-sm font-semibold nom">{p.name}</span>
                    <span className="text-sm text-slate-400 tabular-nums">{p.ele != null ? `${formatNumber(p.ele, 0)} m` : 'altitude inconnue'}</span>
                  </button>
                ))}
              </section>
            )}
            {res.guides.length > 0 && (
              <section aria-label="Itinéraires" className="space-y-2">
                <h2 className="text-xs uppercase tracking-wider text-slate-400">Itinéraires</h2>
                {res.guides.map((g) => (
                  <button key={g.id} type="button" onClick={() => onOpenGuide(g.id)} className={row}>
                    <Route className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span className="flex-1 text-sm font-semibold nom">{g.name}</span>
                    <span className="text-sm text-slate-400 tabular-nums">{formatNumber(g.distanceKm, 1, 1)} km{g.gainM != null ? ` · +${formatNumber(g.gainM, 0)} m` : ''}</span>
                  </button>
                ))}
              </section>
            )}
            {res.activities.length > 0 && (
              <section aria-label="Sorties" className="space-y-2">
                <h2 className="text-xs uppercase tracking-wider text-slate-400">Sorties</h2>
                {res.activities.map((a) => (
                  <button key={a.id} type="button" onClick={() => onOpenActivity(a.id)} className={row}>
                    <MapPin className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="flex-1 text-sm font-semibold nom">{a.title}</span>
                    <span className="text-sm text-slate-400">{fmtDate(a.date)}</span>
                  </button>
                ))}
              </section>
            )}
          </>
        )}
        {peaksState === 'ok' && <p className="text-sm text-slate-400">Sommets : © les contributeurs OpenStreetMap (ODbL).</p>}
      </div>
    </div>
  );
}

/** Fiche sommet : vos traces autour, vos sorties passées, conditions du jour, dénivelé depuis vos départs habituels. */
export function SummitSheet({ peak, activities, onOpenActivity, onGoal, onBack }: { peak: Peak; activities: ActivityRecord[]; onOpenActivity: (id: string) => void; onGoal?: (peak: Peak, gainM: number | null) => void; onBack: () => void }) {
  useBack(true, onBack);
  const box = useModal();
  const visits = useMemo(() => summitVisits(peak, activities), [peak, activities]);
  const starts = useMemo(() => usualStarts(peak, visits), [peak, visits]);
  const geoportail = `https://www.geoportail.gouv.fr/carte?c=${peak.lon},${peak.lat}&z=15&permalink=yes`;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={`Fiche du sommet ${peak.name}`} className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto">
      <div className="max-w-3xl mx-auto p-4 space-y-4">
        <button type="button" onClick={onBack} className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-sm inline-flex items-center gap-2"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Recherche</button>
        <header>
          <h1 className="text-2xl font-bold nom">{peak.name}</h1>
          <p className="text-sm text-slate-400 tabular-nums">{peak.ele != null ? `${formatNumber(peak.ele, 0)} m` : 'Altitude inconnue'} · {peak.lat.toFixed(4)}° N, {peak.lon.toFixed(4)}° E</p>
          {onGoal && (
            // Objectif « sommet » (lot 3) : le D+ vient de vos sorties vers ce sommet (médiane du départ le plus fréquent), sinon il reste à saisir
            <button type="button" onClick={() => onGoal(peak, starts[0]?.medianGainM ?? null)} className="mt-2 min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 text-sm font-semibold">
              En faire mon objectif
            </button>
          )}
        </header>

        <section aria-label="Carte autour du sommet" className="rounded-3xl bg-slate-900 border border-slate-800 p-3 space-y-2">
          <MiniMap peak={peak} visits={visits.map((v) => v.activity)} />
          <a href={geoportail} target="_blank" rel="noreferrer" className="min-h-[44px] inline-flex items-center gap-1.5 text-sm text-sky-300 underline underline-offset-2">
            Ouvrir la carte IGN sur Géoportail <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </section>

        <section aria-label="Tes sorties passées" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-2">
          <h2 className="text-xs uppercase tracking-wider text-slate-400">Tes sorties passées par le sommet</h2>
          {visits.length === 0 ? <p className="text-sm text-slate-400">Aucune de tes traces ne passe à moins de 150 m de ce sommet.</p> : visits.map((v) => (
            <button key={v.activity.id} type="button" onClick={() => onOpenActivity(v.activity.id)} className="w-full min-h-[48px] flex items-center justify-between gap-2 text-left text-sm hover:text-sky-300">
              <span className="font-semibold nom">{v.activity.title}</span>
              <span className="text-slate-400 tabular-nums">{fmtDate(v.activity.date)} · {gainText(v.activity)}</span>
            </button>
          ))}
        </section>

        {starts.length > 0 && (
          <section aria-label="Dénivelé depuis tes départs habituels" className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-2">
            <h2 className="text-xs uppercase tracking-wider text-slate-400">Depuis tes départs habituels</h2>
            {starts.map((s) => (
              <div key={s.label} className="text-sm">
                <p className="font-semibold">{s.label} · {s.count} sortie{s.count > 1 ? 's' : ''}</p>
                <p className="text-slate-300">
                  {s.startEle != null ? `Départ à ${s.startEle} m` : 'Altitude du départ inconnue'}
                  {s.climbM != null ? ` · ${s.climbM} m d’écart jusqu’au sommet` : ''} · {s.medianGainM !== null ? `D+ réel médian ${formatNumber(s.medianGainM, 0)} m` : 'D+ indisponible'}
                </p>
              </div>
            ))}
          </section>
        )}

        <ConditionsCard position={{ lat: peak.lat, lon: peak.lon }} where="du sommet" />
      </div>
    </div>
  );
}

/** Vos traces dans un cadre de 6 km sur 3,75 km centré sur le sommet (projection simple, suffisante à cette échelle). */
function MiniMap({ peak, visits }: { peak: Peak; visits: ActivityRecord[] }) {
  const W = 320, H = 200, pxPerKm = W / 6; // même échelle sur les deux axes : 6 km de large, 3,75 km de haut
  const kx = 111.32 * Math.cos((peak.lat * Math.PI) / 180), ky = 110.57;
  const x = (lon: number) => W / 2 + (lon - peak.lon) * kx * pxPerKm;
  const y = (lat: number) => H / 2 - (lat - peak.lat) * ky * pxPerKm;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-2xl bg-slate-950" role="img" aria-label={`${pluriel(`${visits.length} trace(s)`)} autour du sommet ${peak.name}`}>
      {visits.map((a) => (
        <polyline key={a.id} fill="none" stroke="rgb(var(--sky-400))" strokeWidth={2} strokeOpacity={0.8} strokeLinejoin="round"
          points={a.points.filter((_, i) => i % 3 === 0).map((p) => `${x(p.lon).toFixed(1)},${y(p.lat).toFixed(1)}`).join(' ')} />
      ))}
      <polygon points={`${W / 2},${H / 2 - 9} ${W / 2 - 8},${H / 2 + 6} ${W / 2 + 8},${H / 2 + 6}`} fill="rgb(var(--amber-400))" stroke="rgb(var(--slate-950))" strokeWidth={1.5} />
      <text x={8} y={H - 8} fontSize={12} fill="rgb(var(--slate-400))">6 km × 3,75 km · tes traces</text>
    </svg>
  );
}
