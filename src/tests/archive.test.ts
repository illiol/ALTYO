// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { zipSync, strToU8 } from 'fflate';
import { FitEncoder, FitBaseType as T } from 'fit-file-parser/encoder';
import { readFileSync } from 'fs';
import { join } from 'path';
import { importActivityArchive, HISTORY_MAX_POINTS } from '../lib/archiveImport';
import { makeFit } from '../../tests-e2e/fixtures/make-fit.mjs';

// Blob de Node : celui de jsdom n'a pas stream()
const asBlob = (u8: Uint8Array) => new NodeBlob([u8 as Uint8Array<ArrayBuffer>]) as unknown as Blob;
const f = (number: number, baseType: number, size: number, value: number) => ({ number, baseType, size, value });

/** Séance en salle : résumé sans aucun point GPS (musculation, tapis…). */
function indoorFit(start: Date) {
  const enc = new FitEncoder();
  const ts = (d: Date) => FitEncoder.toFitTimestamp(d);
  enc.writeMessage(0, [f(0, T.Enum, 1, 4), f(1, T.Uint16, 2, 255), f(4, T.Uint32, 4, ts(start))], 0);
  enc.writeMessage(18, [f(253, T.Uint32, 4, ts(new Date(start.getTime() + 2700_000))), f(2, T.Uint32, 4, ts(start)),
    f(5, T.Enum, 1, 10), f(6, T.Enum, 1, 20), f(7, T.Uint32, 4, 2700_000), f(8, T.Uint32, 4, 2700_000),
    f(11, T.Uint16, 2, 250), f(16, T.Uint8, 1, 110)], 1);
  return enc.close();
}

/** Fichier de suivi quotidien (type monitoring) : aucune séance. */
function monitoringFit() {
  const enc = new FitEncoder();
  enc.writeMessage(0, [f(0, T.Enum, 1, 32), f(1, T.Uint16, 2, 255), f(4, T.Uint32, 4, FitEncoder.toFitTimestamp(new Date('2026-11-01T00:00:00Z')))], 0);
  return enc.close();
}

const gpx = readFileSync(join(__dirname, '../../tests-e2e/fixtures/sortie-test.gpx'));

describe('Import de l’export complet d’un compte (.zip)', () => {
  it('export de type Garmin : .zip imbriqués, séance GPS, séance en salle, suivi quotidien ignoré, fichier abîmé compté', async () => {
    const inner = zipSync({
      'prenom.nom@mail.fr_101.fit': makeFit({ start: new Date('2025-06-01T07:00:00Z') }),
      'prenom.nom@mail.fr_102.fit': indoorFit(new Date('2025-06-03T18:00:00Z')),
      'prenom.nom@mail.fr_103.fit': monitoringFit(),
      'prenom.nom@mail.fr_104.fit': strToU8('pas un fichier FIT'),
      'prenom.nom@mail.fr_105.gpx': gpx
    });
    const outer = zipSync({
      'DI_CONNECT/DI-Connect-Uploaded-Files/UploadedFiles_0-_Part1.zip': [inner, { level: 0 }],
      'DI_CONNECT/DI-Connect-Fitness/summarizedActivities.json': strToU8('[]')
    });

    const steps: number[] = [];
    const r = await importActivityArchive(asBlob(outer), 'u1', 'running', (p) => steps.push(p.filesRead));

    expect(r.filesRead).toBe(5);
    expect(r.notActivities).toBe(1);
    expect(r.failed).toBe(1);
    expect(r.activities).toHaveLength(3);
    expect(steps[steps.length - 1]).toBe(5);
    // L'adresse e-mail des noms de fichiers ne doit jamais devenir un titre
    for (const a of r.activities) expect(a.title).not.toMatch(/@/);

    const trail = r.activities.find((a) => a.sport === 'trail')!;
    expect(trail.title).toBe('Trail & Ultra-trail du 01/06/2025');
    expect(trail.distanceKm).toBe(4.12); // chiffre de la montre
    expect(trail.points).toHaveLength(1200); // petite archive : trace complète

    const indoor = r.activities.find((a) => a.points.length === 0)!;
    expect(indoor.startTime).toBe('2025-06-03T18:00:00.000Z');
    expect(indoor.date).toBe('2025-06-03');
    expect(indoor.durationSec).toBe(2700);
    expect(indoor.calories).toBe(250);
    expect(indoor.avgHr).toBe(110);
  });

  it('grande archive (plus de 20 séances) : toutes les traces allégées à HISTORY_MAX_POINTS points, chiffres de la montre intacts', async () => {
    const files: Record<string, Uint8Array> = {};
    for (let i = 0; i < 25; i++) files[`s${i}.fit`] = makeFit({ start: new Date(Date.UTC(2024, 0, 1 + i, 7)), seconds: 1500 });
    const r = await importActivityArchive(asBlob(zipSync(files)), 'u1', 'running');
    expect(r.activities).toHaveLength(25);
    for (const a of r.activities) {
      expect(a.points.length).toBe(HISTORY_MAX_POINTS);
      expect(a.points[0].time).toBeDefined(); // heure de départ gardée pour l'anti-doublons
      expect(a.distanceKm).toBe(4.12);
    }
  });

  it('archive qui n’est pas un .zip : erreur claire', async () => {
    await expect(importActivityArchive(asBlob(strToU8('bonjour')), 'u1', 'running')).rejects.toThrow();
  });
});
