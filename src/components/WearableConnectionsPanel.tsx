import React, { useRef, useState, type ReactNode } from 'react';
import { Check, History, Trash2, Upload } from 'lucide-react';
import type { ActivityRecord, SportId, SyncLogEntry } from '../types/altyo';
import { parseActivityUpload } from '../lib/fitParser';
import { importActivityArchive } from '../lib/archiveImport';
import { pluriel } from '../lib/pluriel';
import { GarminPersonalPanel } from './GarminPersonalPanel';
import { errorText } from '../lib/errorText';

interface Props {
  userId: string;
  primarySport: SportId;
  isDemo: boolean;
  /** Séances déjà présentes (pour ne pas les retélécharger) */
  activities: ActivityRecord[];
  /** history : séances d'un export complet (n'avancent pas les objectifs en cours) */
  onActivitiesImported: (activities: ActivityRecord[], opts?: { history?: boolean; auto?: boolean }) => { imported: number; duplicates: number; undated: number };
  /** Points et itinéraire d'un GPX, en plus de la sortie : bilan à afficher, vide s'il n'y a rien. */
  onGpxExtras: (file: File) => Promise<string>;
  /** Une action absente veut dire : impossible dans cette version ou sur cet appareil. */
  strava: { connected: boolean; status?: string; onConnect?: () => void; onSync?: () => void };
  garmin: { connected: boolean; status?: string; onToggle?: () => void; onSync?: () => void };
  healthConnect: { connected: boolean; status?: string; onConnect?: () => void };
}

// D'où vient le fichier : règle l'origine affichée et l'aide. « autre » garde l'origine lue dans le fichier.
const BRANDS: { id: ActivityRecord['source'] | 'autre'; label: string; guide: string }[] = [
  { id: 'autre', label: 'Je ne sais pas, ou une autre marque', guide: 'Dans l’appli de ta montre, ouvre la séance, cherche « Partager » ou « Exporter », et choisis GPX, TCX ou FIT.' },
  { id: 'garmin', label: 'Garmin', guide: 'Une sortie : dans Garmin Connect → Ouvre ta sortie → Menu ⋮ → Exporter le fichier d’origine (.fit ou .zip) ou Exporter en GPX / TCX → Sélectionne le fichier. Tout l’historique : demande l’export complet de ton compte Garmin (« Exporter tes données »), puis sélectionne ici le .zip reçu.' },
  { id: 'strava', label: 'Strava', guide: 'Sur Strava → Ouvre l’activité → Menu ⋮ → Exporter GPX → Importe le fichier ci-dessous.' },
  { id: 'polar', label: 'Polar', guide: 'Dans Polar Flow → Clique sur ta séance → Exporter la séance (GPX / TCX) → Importe-la ici.' },
  { id: 'coros', label: 'COROS', guide: 'Dans l’application COROS → Page de l’activité → Partager / Exporter → Choisir .GPX ou .TCX.' },
  { id: 'suunto', label: 'Suunto', guide: 'Dans Suunto App → Ouvre l’entraînement → Menu ⋮ → Exporter au format GPX.' },
  { id: 'wahoo', label: 'Wahoo', guide: 'Dans Wahoo ELEMNT → Historique → Partager le fichier GPX / TCX vers ton téléphone.' },
  { id: 'fitbit', label: 'Fitbit ou Google Pixel Watch', guide: 'Sur Fitbit.com → Journal des activités → Exporter en TCX → Importe dans ALTYO.' }
];

function Card({ name, connected, unavailable, children }: { name: string; connected: boolean; unavailable?: string; children?: ReactNode }) {
  return (
    <section aria-label={name} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{name}</h3>
        <span className={`shrink-0 inline-flex items-center gap-1 text-xs font-semibold ${connected ? 'text-emerald-300' : 'text-slate-400'}`}>
          {connected && <Check className="w-4 h-4" aria-hidden="true" />}{connected ? 'Connecté' : unavailable ? 'Indisponible' : 'Non connecté'}
        </span>
      </div>
      {unavailable && !connected && <p className="text-slate-400">{unavailable}</p>}
      {children}
    </section>
  );
}

const btn = 'min-h-[44px] px-4 rounded-xl border border-sky-500/50 text-sky-300 hover:bg-sky-500/10 text-xs font-semibold';
const Status = ({ text }: { text?: string }) => (text ? <p role="status" className="text-sky-300">{text}</p> : null);

/** Moi › Montres : les trois connexions qui marchent, l'état réel de chacune, et l'import de fichiers pour toutes les autres marques. */
export const WearableConnectionsPanel: React.FC<Props> = ({ userId, primarySport, isDemo, activities, onActivitiesImported, onGpxExtras, strava, garmin, healthConnect }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [brandId, setBrandId] = useState<(typeof BRANDS)[number]['id']>('autre');
  const [garminKey, setGarminKey] = useState(false);
  const [logs, setLogs] = useState<SyncLogEntry[]>([]);
  const [archiveStatus, setArchiveStatus] = useState('');
  const brand = BRANDS.find((b) => b.id === brandId)!;

  const addLog = (provider: string, details: string, importedCount = 0, duplicatesSkipped = 0) => {
    setLogs((prev) => [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('fr-FR'),
        provider,
        status: 'success',
        importedCount,
        duplicatesSkipped,
        details
      },
      ...prev
    ]);
  };

  const tagSource = (act: ActivityRecord) => { if (brand.id !== 'autre') act.source = brand.id; };

  // Export complet d'un compte (.zip) : lu en flux, séance par séance, puis importé en une fois
  const importArchive = async (zip: File) => {
    try {
      setArchiveStatus(`Lecture de ${zip.name}…`);
      const r = await importActivityArchive(zip, userId, primarySport, (p) =>
        setArchiveStatus(pluriel(`Lecture de l’export : ${p.filesRead} fichier(s) lu(s), ${p.activities.length} séance(s) trouvée(s)…`))
      );
      r.activities.forEach(tagSource);
      const res = onActivitiesImported(r.activities, { history: true });
      const msg = pluriel(
        `Export importé : ${res.imported} séance(s) ajoutée(s)` +
        (res.duplicates ? `, ${res.duplicates} déjà présente(s)` : '') + (res.undated ? `, ${res.undated} fichier(s) sans date laissé(s) de côté (importe-les un par un pour donner leur jour)` : '') +
        (r.notActivities ? `, ${r.notActivities} fichier(s) sans séance ignoré(s)` : '') +
        (r.failed ? `, ${r.failed} fichier(s) illisible(s)` : '') +
        '.');
      setArchiveStatus(msg);
      addLog(brand.label, msg, res.imported, res.duplicates);
    } catch (err: any) {
      setArchiveStatus(`Échec de l’import de l’export : ${errorText(err)}`);
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const zip of picked.filter((f) => /\.zip$/i.test(f.name))) await importArchive(zip);
    const files = picked.filter((f) => !/\.zip$/i.test(f.name));
    if (files.length === 0) return;

    const parsedList: ActivityRecord[] = [];
    const failed: string[] = [];
    const extras: string[] = [];
    for (const file of files) {
      const act = await parseActivityUpload(file, userId, primarySport);
      const extra = await onGpxExtras(file);
      if (extra) extras.push(extra);
      if (act) { tagSource(act); parsedList.push(act); } else if (!extra) failed.push(file.name);
    }
    const res = parsedList.length ? onActivitiesImported(parsedList) : { imported: 0, duplicates: 0, undated: 0 };
    const text = extras.length && !parsedList.length && !failed.length ? extras.join(' ') : pluriel(`${res.imported} activité(s) importée(s)${res.duplicates > 0 ? `, ${res.duplicates} doublon(s) ignoré(s)` : ''}${res.undated ? `, ${res.undated} à dater` : ''}.`) + (failed.length ? ` Illisible ou sans GPS : ${failed.join(', ')}.` : '') + (extras.length ? ` ${extras.join(' ')}` : '');
    setArchiveStatus(text);
    addLog(brand.label, text, res.imported, res.duplicates);
  };

  return (
    <div className="space-y-4">
      <input ref={fileInputRef} type="file" accept=".gpx,.tcx,.xml,.fit,.zip" multiple onChange={handleFilePicked} className="hidden" />

      <Card name="Garmin" connected={garmin.connected || garminKey}>
        {(garmin.onToggle || garmin.onSync) && (
          <div className="flex flex-wrap gap-2">
            {garmin.onSync && <button type="button" onClick={garmin.onSync} className={btn}>Synchroniser</button>}
            {garmin.onToggle && <button type="button" onClick={garmin.onToggle} className={btn}>{garmin.connected ? 'Déconnecter' : 'Connecter'}</button>}
          </div>
        )}
        <Status text={garmin.status} />
        {isDemo
          ? <p className="text-slate-400">La récupération de l’historique Garmin demande un compte : elle est coupée en mode Démo.</p>
          : <GarminPersonalPanel userId={userId} primarySport={primarySport} activities={activities} onActivitiesImported={onActivitiesImported} onKey={setGarminKey} />}
      </Card>

      <Card name="Strava" connected={strava.connected} unavailable={strava.onConnect ? undefined : 'Connexion Strava indisponible dans cette version d’ALTYO. Tu peux importer tes fichiers ci-dessous.'}>
        {strava.onConnect && (
          <div className="flex flex-wrap gap-2">
            {strava.onSync && <button type="button" onClick={strava.onSync} className={btn}>Synchroniser</button>}
            <button type="button" onClick={strava.onConnect} className={btn}>{strava.connected ? 'Reconnecter' : 'Connecter'}</button>
          </div>
        )}
        <Status text={strava.status} />
        <details className="text-slate-300">
          <summary className="cursor-pointer py-3 font-semibold text-sky-300">Recevoir automatiquement les séances de ta montre</summary>
          <ol className="mt-3 space-y-2 list-decimal list-inside">
            <li>
              Dans l’application de ta montre (Garmin Connect, COROS, Polar Flow, Suunto, Wahoo, Huawei Health, Zepp,
              Samsung Health…), ouvre les réglages des <strong>applications ou comptes partenaires</strong> et connecte{' '}
              <strong>Strava</strong>. Chaque séance enregistrée part alors seule vers Strava.
            </li>
            <li>
              Ici, sous <strong>Strava</strong>, touche <strong>Connecter</strong> une seule fois. ALTYO récupère
              ensuite les nouvelles séances avec leur trace GPS à chaque ouverture de l’appli.
            </li>
            <li>
              Sur Android, si ton appli montre enregistre ses séances dans <strong>Health Connect</strong>, connecte aussi
              Health Connect ici : les séances en double sont fusionnées automatiquement.
            </li>
          </ol>
          <p className="mt-2 text-slate-400">L’emplacement exact du réglage dépend de la marque et de la version de son appli.</p>
        </details>
      </Card>

      <Card name="Health Connect" connected={healthConnect.connected} unavailable={healthConnect.onConnect ? undefined : 'Disponible dans l’application Android seulement.'}>
        <p className="text-slate-400">Pour les montres qui y écrivent leurs séances : Samsung, Pixel Watch, Amazfit, Xiaomi, Huawei…</p>
        {healthConnect.onConnect && <button type="button" onClick={healthConnect.onConnect} className={btn}>{healthConnect.connected ? 'Synchroniser' : 'Connecter'}</button>}
        <Status text={healthConnect.status} />
      </Card>

      <section aria-label="Importer un fichier" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-sm">
        <h3 className="text-base font-semibold">Importer un fichier</h3>
        <label className="block space-y-1">
          <span className="text-slate-400">D’où vient-il ?</span>
          <select value={brandId} onChange={(e) => setBrandId(e.target.value as typeof brandId)} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
            {BRANDS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </label>
        <p className="text-slate-300">{brand.guide}</p>
        <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2">
          <Upload className="w-4 h-4" aria-hidden="true" /> Choisir des fichiers
        </button>
        <p className="text-slate-400">GPX, TCX, FIT, ou l’export complet de ton compte (.zip).</p>
        <Status text={archiveStatus} />
        <p className="text-slate-400">Oura, WHOOP, Ultrahuman et Withings : ALTYO ne lit pas encore leurs données directement. Si leur appli écrit ta FC de repos ou ta HRV dans Health Connect, ALTYO les reçoit par là.</p>
      </section>

      {logs.length > 0 && (
        <section aria-label="Imports de cette session" className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><History className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Imports de cette session</h3>
            <button type="button" onClick={() => setLogs([])} className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Vider</button>
          </div>
          <div className="space-y-1.5 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between gap-2">
                <span>
                  <strong className="text-emerald-300">[{l.timestamp}] {l.provider} :</strong> {l.details}
                </span>
                {l.importedCount > 0 && (
                  <span className="text-emerald-400 font-medium shrink-0">{pluriel(`+${l.importedCount} activité(s)`)}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
