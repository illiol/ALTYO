import { useState } from 'react';
import type { ActivityRecord } from '../../types/altyo';
import { hasInventedDuration, withoutDuration } from '../../lib/gpxParser';
import { activityTitle, fullDate, kmText } from '../../lib/journal';
import { getLocal, setLocal } from '../../lib/localStore';

const KEPT = 'altyo.inventedDurations.kept';

/** Journal : sorties dont une ancienne version avait inventé la durée. Rien ne change sans l'accord de l'utilisateur. */
export function InventedDurations({ activities, onFix }: { activities: ActivityRecord[]; onFix: (fixed: ActivityRecord[]) => void }) {
  const [kept, setKept] = useState<string[]>(() => { try { return JSON.parse(getLocal(KEPT) || '[]'); } catch { return []; } });
  const list = activities.filter((a) => hasInventedDuration(a) && !kept.includes(a.id));
  if (!list.length) return null;
  const keep = () => { const ids = [...kept, ...list.map((a) => a.id)]; setLocal(KEPT, JSON.stringify(ids)); setKept(ids); };
  const many = list.length > 1;
  return (
    <section aria-label="Durées à vérifier" className="rounded-2xl bg-slate-900 border border-amber-500/40 p-4 space-y-3 text-sm">
      <h2 className="font-semibold text-amber-300">{many ? `${list.length} sorties ont une durée inventée` : 'Une sortie a une durée inventée'}</h2>
      <p className="text-slate-300">Leur fichier ne contenait pas d’heures. Une ancienne version d’ALTYO avait compté 5 min 30 par kilomètre, et ta charge d’entraînement en tient compte.</p>
      <ul className="space-y-1 text-slate-300 max-h-40 overflow-y-auto overscroll-contain">
        {list.map((a) => <li key={a.id}>{fullDate(a.date)} · {activityTitle(a)} · {kmText(a.distanceKm)} · {Math.round(a.durationSec / 60)} min</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onFix(list.map(withoutDuration))} className="min-h-[44px] px-4 rounded-xl bg-sky-500 text-slate-950 font-semibold">{many ? 'Retirer ces durées' : 'Retirer cette durée'}</button>
        <button type="button" onClick={keep} className="min-h-[44px] px-4 rounded-xl border border-slate-600 text-slate-200">Garder</button>
      </div>
      <p className="text-slate-400">La trace, la distance et le dénivelé ne changent pas.</p>
    </section>
  );
}
