import { fullDate } from '../lib/journal';
import { useEffect, useState } from 'react';
import { CloudOff, Trash2 } from 'lucide-react';
import { forgetZone, storageFreeBytes, zoneCoverage, type Zone, type ZoneCheck } from '../lib/offlineTiles';
import { formatNumber } from '../lib/format';

const mo = (b: number) => (b <= 0 ? 0 : Math.max(1, Math.round(b / 1048576)));

/** Verdict d'une zone : pastille colorée, d'après le contrôle réel du cache (et non la seule liste enregistrée). */
export function ZoneBadge({ z, check }: { z: Zone; check?: ZoneCheck }) {
  const cov = zoneCoverage(z);
  const [text, cls] = check === 'missing' || z.tiles === 0 ? ['Cache vidé : à retélécharger', 'text-rose-400']
    : cov < 1 || check === 'partial' ? [`Partielle ${Math.round(cov * 100)} %`, 'text-amber-400']
    : check === 'ok' ? ['Vérifiée', 'text-emerald-400'] : ['Complète (non vérifiée)', 'text-slate-300'];
  return <span className={`font-semibold ${cls}`}>{text}</span>;
}

/** Toutes les cartes enregistrées sur l'appareil, tous parcours confondus : volume, état, suppression. */
export function OfflineMapsPanel({ zones, checks, onChange }: { zones: Zone[]; checks: Record<string, ZoneCheck>; onChange: () => void }) {
  const [free, setFree] = useState<number | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  useEffect(() => { storageFreeBytes().then(setFree); }, [zones]);
  const total = zones.reduce((s, z) => s + z.bytes, 0);
  const wipe = async (ids: string[]) => { for (const id of ids) await forgetZone(id); setConfirmAll(false); onChange(); };
  return (
    <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs">
      <summary className="cursor-pointer text-sm font-semibold flex items-center gap-1.5"><CloudOff className="w-4 h-4 text-sky-400" aria-hidden="true" /> Cartes hors ligne ({zones.length} · {mo(total)} Mo)</summary>
      <div className="space-y-2 pt-3">
        {zones.length === 0 && <p className="text-slate-300">Aucune carte enregistrée. Ouvre la fiche d’un parcours, rubrique « Hors ligne », pour en enregistrer une.</p>}
        {zones.map((z) => (
          <div key={z.id} className="flex items-center gap-2 rounded-xl border border-slate-700 p-2">
            <p className="flex-1 text-slate-300"><span className="block font-semibold text-slate-100 nom">{z.guideName}</span><ZoneBadge z={z} check={checks[z.id]} /> · {z.layer} · {mo(z.bytes)} Mo · {fullDate(z.date)}</p>
            <button type="button" aria-label={`Supprimer la carte ${z.layer} de ${z.guideName}`} onClick={() => { if (window.confirm(`Supprimer la carte hors ligne « ${z.layer} » de « ${z.guideName} » ? Il faudra du réseau pour la reprendre.`)) wipe([z.id]); }} className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-slate-700 text-slate-300"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
          </div>
        ))}
        {zones.length > 0 && <p className="text-slate-300">Utilisé par les cartes hors ligne : {mo(zones.reduce((t, z) => t + z.bytes, 0))} Mo pour {zones.length} zone{zones.length > 1 ? 's' : ''}.</p>}
        {free !== null && <p className="text-slate-300">Espace libre estimé sur l’appareil : {free >= 1073741824 ? `${formatNumber(free / 1073741824, 1, 1)} Go` : `${mo(free)} Mo`}.</p>}
        {zones.length > 1 && (confirmAll
          ? <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => wipe(zones.map((z) => z.id))} className="min-h-[48px] rounded-xl bg-rose-600 text-white font-semibold">Oui, tout supprimer</button><button type="button" onClick={() => setConfirmAll(false)} className="min-h-[48px] rounded-xl border border-slate-600 text-slate-200 font-semibold">Garder</button></div>
          : <button type="button" onClick={() => setConfirmAll(true)} className="w-full min-h-[48px] rounded-xl border border-slate-600 text-slate-200 font-semibold">Tout supprimer ({mo(total)} Mo)</button>)}
      </div>
    </details>
  );
}
