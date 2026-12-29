import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseList, joints } from '../components/ExerciseList';
import { SessionDetail } from '../components/SessionDetail';
import { EXERCISES, exerciseOf, splitDose } from '../data/exercises';
import { SPORTS_CATALOG } from '../data/sportsCatalog';
import { DEMO_SESSIONS } from '../data/demoAccount';
import { strengthTemplate } from '../domain/strengthSessions';
import { NEED_SESSION } from '../domain/targetRace';
import type { SportId } from '../types/altyo';

const lines = [...new Set([
  ...Object.values(SPORTS_CATALOG).flatMap((s) => s.sessionTypes.flatMap((t) => t.exercises ?? [])),
  ...(Object.keys(SPORTS_CATALOG) as SportId[]).flatMap((s) => [...strengthTemplate(s, 'developpement', 2000).exercises, ...strengthTemplate(s, 'allegee').exercises]),
  ...Object.values(NEED_SESSION).flatMap((n) => n.exercises ?? []),
  ...DEMO_SESSIONS.flatMap((s) => s.exercises ?? [])
])];

describe('fiches d’exercices', () => {
  it('chaque exercice du catalogue et du générateur a sa fiche, sauf l’échauffement et la course', () => {
    expect(lines.length).toBeGreaterThan(40);
    expect(lines.filter((l) => !exerciseOf(l))).toEqual(lines.filter((l) => /^(Échauffement|Course)/.test(l)));
  });
  it('le nom le plus précis gagne', () => {
    const id = (l: string) => exerciseOf(l)?.id;
    expect([id('Squat bulgare : 3 x 8'), id('Squats sautés'), id('Squat gobelet 4x10'), id('Gainage latéral : 3 x 30 s par côté'), id('Gainage planche : 3 x 40 s'), id('Descentes d’escalier lentes : 3x2 min')])
      .toEqual(['squat-bulgare', 'squat-saute', 'squat', 'planche-laterale', 'planche', 'descente-marche']);
  });
  it('sépare le nom et la dose', () => {
    expect(splitDose('Squat bulgare : 3 x 8 par jambe')).toEqual({ name: 'Squat bulgare', dose: '3 × 8 par jambe' });
    expect(splitDose('Planche latérale 3x35s/côté')).toEqual({ name: 'Planche latérale', dose: '3 × 35 s par côté' });
    expect(splitDose('Pompes')).toEqual({ name: 'Pompes', dose: '' });
  });
  it('dessins : rien ne sort du cadre ni ne passe sous le sol', () => {
    for (const e of EXERCISES) for (const p of e.poses) for (const [k, [x, y]] of Object.entries(joints(p!))) {
      expect(x, `${e.id} ${k}`).toBeGreaterThan(1); expect(x, `${e.id} ${k}`).toBeLessThan(99);
      expect(y, `${e.id} ${k}`).toBeGreaterThanOrEqual(-0.01); expect(y, `${e.id} ${k}`).toBeLessThan(91);
    }
  });
  it('affiche la dose, la fiche et la consigne de prudence', () => {
    const html = renderToStaticMarkup(<ExerciseList exercises={['Échauffement 8 min : mobilité des hanches', 'Squat bulgare : 3 x 8 par jambe']} />);
    expect(html).toContain('3 × 8 par jambe'); expect(html).toContain('À éviter'); expect(html).toContain('arrête l’exercice');
    expect(html.match(/<details/g)).toHaveLength(1);
  });
  it('détail d’une séance : exercices pour le renforcement, quoi manger et boire pour toutes', () => {
    const show = (id: string) => renderToStaticMarkup(<SessionDetail session={DEMO_SESSIONS.find((s) => s.id === id)!} refs={{}} />);
    const ppg = DEMO_SESSIONS.find((s) => s.exercises?.length)!, long = DEMO_SESSIONS.find((s) => s.targetDurationMin >= 150)!;
    expect(show(ppg.id)).toContain('Planche frontale'); expect(show(ppg.id)).toContain('Manger et boire');
    expect(show(long.id)).toContain('À emporter'); expect(show(long.id)).toContain('glucides par heure');
  });
});
