// Refonte UX : l'appli tutoie partout. Repère les textes au vouvoiement (hors commentaires) et vérifie qu'une ancienne séance
// enregistrée avec le texte d'avant garde son déroulé calculé.
import { describe, expect, it } from 'vitest';
import { extraNote } from '../components/SessionDetail';
import { sessionSteps } from '../domain/sessionSteps';
import { SPORTS_CATALOG } from '../data/sportsCatalog';

const files = import.meta.glob(['../**/*.{ts,tsx}', '../../supabase/functions/**/*.ts', '!../tests/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const OK = new Set(['chez', 'assez', 'nez', 'rez']);

describe('tutoiement', () => {
  it('aucun texte au vouvoiement', () => {
    expect(Object.keys(files).length).toBeGreaterThan(150);
    const bad: string[] = [];
    for (const [f, src] of Object.entries(files)) src.split('\n').forEach((l, i) => {
      if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)) return;
      for (const m of l.replace(/\s\/\/ .*$/, '').matchAll(/(?<![\p{L}])(vous|votre|vos|[\p{L}]{2,}ez)(?![\p{L}])/giu)) if (!OK.has(m[1].toLowerCase()) && !l.includes('Consultez la météo et le bulletin')) bad.push(`${f}:${i + 1} ${m[1]}`);
    });
    expect(bad).toEqual([]);
  });
  it('une séance enregistrée avec l’ancien texte garde son déroulé et sa note', () => {
    const tpl = SPORTS_CATALOG.ski_touring.sessionTypes.find((t) => t.type === 'Sortie longue')!;
    const old: any = { sport: 'ski_touring', sessionType: tpl.type, title: tpl.title, targetDurationMin: 240, intensityZone: 'Z2', description: `${tpl.description.replace('Consulte ', 'Consultez ')} Jalon.` };
    expect(sessionSteps(old, {})).not.toBeNull();
    expect(extraNote(old)).toBe('Jalon.');
  });
});
