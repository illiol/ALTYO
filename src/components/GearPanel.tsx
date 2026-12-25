import { pluriel } from '../lib/pluriel';
import { useState } from 'react';
import type { ActivityRecord, SportId } from '../types/altyo';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { GEAR_KIND_LABEL, gearOfActivity, gearUsage, validateGear, wearAlerts, type GearItem, type GearKind, type GearUsage } from '../lib/gear';
import { formatNumber } from '../lib/format';
import { toIso } from '../domain/planCalendar';

const STATUS_TEXT = { ok: '', bientot: 'Bientôt à remplacer', remplacer: 'À remplacer', 'sans-seuil': 'Pas de seuil défini : aucune alerte' } as const;
const STATUS_COLOR = { ok: 'text-emerald-400', bientot: 'text-amber-400', remplacer: 'text-rose-400', 'sans-seuil': 'text-slate-500' } as const;
const today = () => toIso();
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

/** Bandeau d'accueil : seulement quand du matériel en service atteint 80 % de son seuil. */
export function GearAlerts({ gear, activities }: { gear: GearItem[]; activities: ActivityRecord[] }) {
  const alerts = wearAlerts(gearUsage(gear, activities));
  if (!alerts.length) return null;
  return (
    <div className="rounded-2xl bg-slate-900 border border-amber-500/40 p-3 text-xs space-y-1" role="status">
      {alerts.map((u) => (
        <p key={u.gear.id} className={STATUS_COLOR[u.status]}>
          {u.gear.name} : {u.status === 'remplacer' ? 'seuil d’usure atteint' : 'proche du seuil d’usure'} ({Math.round((u.ratio ?? 0) * 100)} %, {formatNumber(u.km)} km, {formatNumber(u.hours)} h).
        </p>
      ))}
    </div>
  );
}

/** Choix du matériel d'une séance : automatique (matériel par défaut du sport) ou un objet précis. */
export function GearSelect({ activity, gear, onChange }: { activity: ActivityRecord; gear: GearItem[]; onChange: (a: ActivityRecord) => void }) {
  if (!gear.length) return null;
  const auto = gearOfActivity({ ...activity, gearId: undefined }, gear);
  return (
    <label className="flex items-center gap-2 text-xs text-slate-400">
      Matériel
      <select
        value={activity.gearId ?? ''}
        onChange={(e) => onChange({ ...activity, gearId: e.target.value || undefined })}
        className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-slate-100"
      >
        <option value="">Automatique ({auto ? auto.name : 'aucun'})</option>
        {gear.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
    </label>
  );
}

function Row({ u, onChange, onDelete }: { u: GearUsage; onChange: (g: GearItem) => void; onDelete: () => void }) {
  const g = u.gear;
  return (
    <li className={`rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1 ${g.retiredAt ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-100 nom">{g.name} <span className="font-normal text-slate-500">({GEAR_KIND_LABEL[g.kind]}{g.isDefault ? ', par défaut' : ''})</span></span>
        <span className={STATUS_COLOR[u.status]}>{g.retiredAt ? `Mis au rebut le ${g.retiredAt}` : STATUS_TEXT[u.status]}</span>
      </div>
      <p className="text-slate-400">{formatNumber(u.km)} km · {formatNumber(u.hours)} h · {pluriel(`${u.sessions} séance(s) rattachée(s)`)}{u.ratio !== null ? ` · ${Math.round(u.ratio * 100)} % du seuil` : ''}</p>
      {u.ratio !== null && (
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className={`h-full ${u.status === 'remplacer' ? 'bg-rose-500' : u.status === 'bientot' ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, Math.round(u.ratio * 100))}%` }} /></div>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <label>Seuil km <input type="number" min={1} defaultValue={g.limitKm ?? ''} onBlur={(e) => onChange({ ...g, limitKm: num(e.target.value) })} className="w-20 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
        <label>Seuil h <input type="number" min={1} defaultValue={g.limitHours ?? ''} onBlur={(e) => onChange({ ...g, limitHours: num(e.target.value) })} className="w-16 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
        <button type="button" onClick={() => onChange({ ...g, retiredAt: g.retiredAt ? undefined : today() })} className="text-sky-300">{g.retiredAt ? 'Remettre en service' : 'Mettre au rebut'}</button>
        <button type="button" onClick={onDelete} className="ml-auto text-slate-500 hover:text-rose-400">Supprimer</button>
      </div>
    </li>
  );
}

export function GearPanel({ gear, activities, onChange }: { gear: GearItem[]; activities: ActivityRecord[]; onChange: (g: GearItem[]) => void }) {
  const [kind, setKind] = useState<GearKind>('chaussures');
  const [name, setName] = useState('');
  const [sports, setSports] = useState<SportId[]>([]);
  const [startKm, setStartKm] = useState('0');
  const [startHours, setStartHours] = useState('0');
  const [limitKm, setLimitKm] = useState('');
  const [limitHours, setLimitHours] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [since, setSince] = useState(today());
  const [error, setError] = useState('');
  const usage = gearUsage(gear, activities);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const g: GearItem = {
      id: `gear_${Date.now()}`, kind, name: name.trim(), sports, startKm: Number(startKm), startHours: Number(startHours),
      limitKm: num(limitKm), limitHours: num(limitHours), isDefault: isDefault && sports.length > 0, since
    };
    const err = validateGear(g);
    setError(err ?? '');
    if (err) return;
    onChange([...gear, g]);
    setName(''); setSports([]); setStartKm('0'); setStartHours('0'); setLimitKm(''); setLimitHours('');
  };

  return (
    <details className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-xs [&>*:not(summary)]:mt-3">
      <summary className="cursor-pointer text-sm font-bold flex items-center justify-between gap-2">
        <span>Matériel et usure</span>
        <span className="text-xs font-normal text-slate-400">{pluriel(`${gear.length} objet(s)`)}</span>
      </summary>
      <p className="text-slate-400">
        Kilométrage et heures par objet, calculés à partir de tes séances. Fixe toi-même un seuil d’usure : sans seuil, ALTYO n’émet aucune alerte.
        Les fabricants donnent des repères très variables (souvent 600 à 800 km pour des chaussures de route) : fie-toi à l’état réel de l’objet.
        La liste reste sur cet appareil (et dans ta sauvegarde JSON).
      </p>
      {usage.length > 0 && <ul className="space-y-2">{usage.map((u) => <Row key={u.gear.id} u={u} onChange={(g) => onChange(gear.map((x) => (x.id === g.id ? g : x)))} onDelete={() => { if (window.confirm(`Supprimer « ${u.gear.name} » et son suivi d’usure ? Pour garder l’historique, choisis plutôt « Mettre au rebut ».`)) onChange(gear.filter((x) => x.id !== u.gear.id)); }} />)}</ul>}
      <form onSubmit={add} className="space-y-2 border-t border-slate-800 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as GearKind)} aria-label="Type de matériel" className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1">
            {(Object.keys(GEAR_KIND_LABEL) as GearKind[]).map((k) => <option key={k} value={k}>{GEAR_KIND_LABEL[k]}</option>)}
          </select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom (ex. Speedcross 6)" aria-label="Nom du matériel" className="flex-1 min-w-[9rem] rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
        </div>
        <details>
          <summary className="cursor-pointer text-slate-300">Sports concernés ({sports.length})</summary>
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
            {Object.values(SPORTS_CATALOG).map((sp) => (
              <label key={sp.id} className="flex items-center gap-1">
                <input type="checkbox" checked={sports.includes(sp.id)} onChange={(e) => setSports((s) => (e.target.checked ? [...s, sp.id] : s.filter((x) => x !== sp.id)))} /> {sp.label}
              </label>
            ))}
          </div>
        </details>
        <div className="flex flex-wrap items-center gap-2">
          <label>Déjà parcouru (km) <input type="number" min={0} value={startKm} onChange={(e) => setStartKm(e.target.value)} className="w-20 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
          <label>(h) <input type="number" min={0} value={startHours} onChange={(e) => setStartHours(e.target.value)} className="w-16 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
          <label>Seuil km <input type="number" min={1} value={limitKm} onChange={(e) => setLimitKm(e.target.value)} className="w-20 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
          <label>Seuil h <input type="number" min={1} value={limitHours} onChange={(e) => setLimitHours(e.target.value)} className="w-16 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1"><input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Par défaut pour ces sports, depuis le</label>
          <input type="date" value={since} onChange={(e) => setSince(e.target.value)} aria-label="Date de début" className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
          <button type="submit" className="px-3 py-1 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Ajouter</button>
        </div>
        {error && <p className="text-rose-400">{error}</p>}
      </form>
    </details>
  );
}
