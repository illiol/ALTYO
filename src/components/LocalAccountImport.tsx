import { useEffect, useState } from 'react';
import { loadLocalProfiles, type LocalProfileEntry } from '../lib/account';
import { LocalUnlock } from './LocalUnlock';
import { loadWorkspace } from '../data/storage';
import { errorText } from '../lib/errorText';

interface LocalSpace { id: string; name: string; activities: number; entry: LocalProfileEntry }

/**
 * Compte en ligne : propose de reprendre les données d'un compte local de ce téléphone
 * (créé avant que la connexion Google fonctionne). Le compte local n'est pas modifié.
 */
export function LocalAccountImport({ onImport }: { onImport: (localId: string) => Promise<string> }) {
  const [spaces, setSpaces] = useState<LocalSpace[]>([]);
  const [asking, setAsking] = useState<LocalSpace | null>(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');
  useEffect(() => {
    const entries = Object.values(loadLocalProfiles()).filter((e) => e.profile?.id?.startsWith('local_'));
    Promise.all(entries.map(async (entry) => {
      const p = entry.profile;
      const ws = await loadWorkspace<{ activities?: unknown[] }>(p.id, false).catch(() => null);
      return { id: p.id, name: p.fullName || p.email, activities: ws?.activities?.length ?? 0, entry };
    })).then((all) => setSpaces(all.filter((s) => s.activities > 0)));
  }, []);
  if (!spaces.length) return null;
  const run = async (s: LocalSpace) => {
    setAsking(null);
    if (!window.confirm(`Ajouter à ce compte les données du compte local « ${s.name} » ? Rien n'est effacé ni remplacé, les doublons sont ignorés.`)) return;
    setBusy(s.id);
    setResult(await onImport(s.id).catch((e) => `Import impossible : ${errorText(e)}`));
    setBusy('');
  };
  return (
    <section aria-label="Compte local" className="rounded-2xl bg-slate-900 border border-sky-500/30 p-4 space-y-3 text-xs">
      <h2 className="text-sm font-bold">Récupérer un compte local de ce téléphone</h2>
      <p className="text-slate-400">Ces comptes ont été créés sur ce téléphone seulement. Leurs sorties, plan, journal et matériel peuvent rejoindre ton compte en ligne.</p>
      {spaces.map((s) => (
        <button key={s.id} type="button" onClick={() => setAsking(s)} disabled={!!busy}
          className="w-full min-h-[44px] px-4 rounded-xl border border-sky-500/40 text-sky-300 font-semibold text-left disabled:opacity-50">
          {busy === s.id ? 'Import en cours…' : `Importer « ${s.name} » (${s.activities} sortie${s.activities > 1 ? 's' : ''})`}
        </button>
      ))}
      {asking && <LocalUnlock key={asking.id} entry={asking.entry} action="Continuer" onUnlocked={() => run(asking)} onCancel={() => setAsking(null)} />}
      {result && <p role="status" className="text-slate-200">{result}</p>}
    </section>
  );
}
