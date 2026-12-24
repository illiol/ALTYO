import { backupStatus, backupText, type BackupState } from '../lib/backupReminder';

/** Bandeau d'accueil : seulement quand une sauvegarde est due. */
export function BackupReminder({ state, hasData, onBackup, onSnooze }: { state: BackupState; hasData: boolean; onBackup: () => void; onSnooze: () => void }) {
  const { due, daysSince } = backupStatus(state, hasData);
  if (!due) return null;
  return (
    <div className="rounded-2xl bg-slate-900 border border-amber-500/40 p-3 text-xs flex flex-wrap items-center gap-3" role="status">
      <p className="flex-1 min-w-[12rem] text-amber-200">{backupText(daysSince)} Tes séances ne sont que sur ce téléphone.</p>
      <button type="button" onClick={onBackup} className="px-3 py-1.5 rounded-lg border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 font-semibold">Sauvegarder maintenant</button>
      <button type="button" onClick={onSnooze} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Plus tard</button>
    </div>
  );
}
