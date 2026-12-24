import { pluriel } from '../lib/pluriel';
import type { ReminderSettings, ReminderStatus } from '../lib/dailyReminder';

const pad = (n: number) => String(n).padStart(2, '0');

export function ReminderPanel({ settings, status, native, onChange }: { settings: ReminderSettings; status: ReminderStatus | null; native: boolean; onChange: (s: ReminderSettings) => void }) {
  const text =
    !native || status === 'indisponible' ? 'Disponible dans l’application Android seulement.'
    : status === 'refuse' ? 'Notifications refusées : autorise-les pour ALTYO dans les réglages du téléphone, puis réactive ici.'
    : status === 'erreur' ? 'Programmation impossible sur cet appareil.'
    : typeof status === 'object' && status ? (status.programmees ? pluriel(`${status.programmees} rappel(s) programmé(s) pour les 14 prochains jours, d’après ton plan.`) : 'Aucune séance planifiée dans les 14 prochains jours : rien à programmer.')
    : '';
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-xs">
      <h3 className="text-sm font-semibold">Rappel de la séance du jour</h3>
      <p className="text-slate-400">Une notification sur ce téléphone, à l’heure choisie, les jours où une séance est planifiée. Aucun serveur ni compte. Ouvre ALTYO au moins une fois tous les 14 jours pour que les rappels continuent.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1">
          <input type="checkbox" disabled={!native} checked={settings.enabled} onChange={(e) => onChange({ ...settings, enabled: e.target.checked })} /> Activer
        </label>
        <label className="flex items-center gap-1">à
          <input type="time" disabled={!native} value={`${pad(settings.hour)}:${pad(settings.minute)}`} aria-label="Heure du rappel"
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (Number.isFinite(h) && Number.isFinite(m)) onChange({ ...settings, hour: h, minute: m }); }}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1" />
        </label>
      </div>
      {text && <p className="text-slate-300" role="status">{text}</p>}
    </div>
  );
}
