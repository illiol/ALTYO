import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';
import { ActivityRecord, SportId } from '../types/altyo';
import { parseFitHistoryEntry } from './fitParser';
import { parseActivityFile } from './gpxParser';
import { decimateTrackPoints } from './replay3d';

// L'export Garmin range les .fit dans des .zip eux-mêmes dans le .zip principal
const MAX_ZIP_DEPTH = 3;
const ACTIVITY_FILE = /\.(fit|gpx|tcx)$/i;
// shortcut: au-delà de SMALL_ARCHIVE séances, traces allégées à HISTORY_MAX_POINTS pour tenir des milliers de séances
// sur le téléphone (records au km moins précis) ; réimporter un .FIT seul redonne la trace complète (la plus dense gagne)
const SMALL_ARCHIVE = 20;
export const HISTORY_MAX_POINTS = 500;

const concat = (parts: Uint8Array[]): Uint8Array => {
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/**
 * Parcourt un .zip (et les .zip qu'il contient) morceau par morceau : un export de plusieurs centaines de Mo
 * n'est jamais chargé en entier. `onFile` reçoit chaque .fit/.gpx/.tcx décompressé, un à la fois.
 */
export async function walkArchive(
  archive: Blob,
  onFile: (name: string, bytes: Uint8Array) => Promise<void>
): Promise<void> {
  const ready: { name: string; bytes: Uint8Array }[] = [];
  let failure: unknown = null;

  const open = (depth: number): Unzip => {
    const unzip = new Unzip((file) => {
      if (/\.zip$/i.test(file.name) && depth < MAX_ZIP_DEPTH) {
        const inner = open(depth + 1);
        file.ondata = (err, chunk, final) => {
          if (err) failure = err;
          else
            try {
              inner.push(chunk, final);
            } catch (e) {
              failure = e;
            }
        };
        file.start();
      } else if (ACTIVITY_FILE.test(file.name)) {
        const parts: Uint8Array[] = [];
        file.ondata = (err, chunk, final) => {
          if (err) return void (failure = err);
          parts.push(chunk);
          if (final) ready.push({ name: file.name, bytes: concat(parts) });
        };
        file.start();
      } // autres fichiers (JSON, images…) : jamais décompressés
    });
    unzip.register(UnzipInflate);
    unzip.register(UnzipPassThrough);
    return unzip;
  };

  const root = open(0);
  const reader = archive.stream().getReader();
  for (let first = true; ; first = false) {
    const { value, done } = await reader.read();
    // Signature « PK » d'un .zip (fflate ignorerait sans erreur un fichier d'un autre type)
    if (first && !(value && value.length >= 4 && value[0] === 0x50 && value[1] === 0x4b && (value[2] === 3 || value[2] === 5)))
      throw new Error('Ce fichier n’est pas une archive .zip.');
    root.push(value ?? new Uint8Array(0), done);
    if (failure) throw new Error(`Archive illisible : ${(failure as Error).message ?? failure}`);
    // Les séances trouvées dans ce morceau sont traitées avant de lire la suite (mémoire bornée)
    while (ready.length) {
      const f = ready.shift()!;
      await onFile(f.name, f.bytes);
    }
    if (done) break;
  }
}

export interface ArchiveImportResult {
  activities: ActivityRecord[];
  filesRead: number; // .fit/.gpx/.tcx trouvés
  notActivities: number; // fichiers sans séance (suivi quotidien, réglages…)
  failed: number; // fichiers illisibles
}

const lighten = (a: ActivityRecord) => {
  a.points = decimateTrackPoints(a.points, HISTORY_MAX_POINTS);
};

/** Export complet d'un compte (Garmin « Exporter vos données », ou tout .zip de .fit/.gpx/.tcx) → activités ALTYO. */
export async function importActivityArchive(
  archive: Blob,
  userId: string,
  fallbackSport: SportId,
  onProgress?: (r: ArchiveImportResult) => void
): Promise<ArchiveImportResult> {
  const r: ArchiveImportResult = { activities: [], filesRead: 0, notActivities: 0, failed: 0 };
  await walkArchive(archive, async (name, bytes) => {
    r.filesRead++;
    try {
      let act: ActivityRecord | null;
      if (/\.fit$/i.test(name)) {
        act = await parseFitHistoryEntry(bytes.slice().buffer, userId, fallbackSport);
        if (!act) r.notActivities++;
      } else {
        // Nom neutre : les noms de fichiers des exports peuvent contenir l'adresse e-mail du compte
        act = await parseActivityFile(new TextDecoder().decode(bytes), 'Activité importée', userId, fallbackSport);
        if (!act) r.failed++;
      }
      if (act) {
        r.activities.push(act);
        if (r.activities.length === SMALL_ARCHIVE + 1) r.activities.forEach(lighten);
        else if (r.activities.length > SMALL_ARCHIVE) lighten(act);
      }
    } catch {
      r.failed++;
    }
    if (r.filesRead % 10 === 0) onProgress?.(r);
  });
  onProgress?.(r);
  return r;
}
