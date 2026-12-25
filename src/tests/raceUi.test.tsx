// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RaceList } from '../features/plan/RaceList';
import { GoalsPanel, useGoalForm } from '../features/moi/GoalsPanel';
import { ActiveGoalsCard } from '../features/aujourdhui/ActiveGoalsCard';
import { shiftedProgram, withRace } from '../domain/goalProgress';
import { analyseRoute } from '../domain/targetRace';
import type { GoalItem, TrainingProgram } from '../types/altyo';

const pts = Array.from({ length: 200 }, (_, i) => ({ lat: 45 + i * 0.0005, lon: 6, ele: 1000 + Math.min(i, 100) * 6 - Math.max(0, i - 100) * 6 }));
const goal = (race: ReturnType<typeof analyseRoute>): GoalItem => ({
  id: 'g', userId: 'u', category: 'competition', sport: 'trail', title: 'Ma course', targetValue: 1, currentValue: 0, unit: 'course', deadline: '2027-07-01', completed: false, race
});
const noop = () => {};
const list = (goals: GoalItem[]) => renderToStaticMarkup(<RaceList goals={goals} programs={[]} today="2027-06-21" onPrepare={noop} onUpdate={noop} onDelete={noop} onAddSession={noop} />);

describe('Plan › Programme : mes courses', () => {
  it('sans course : rien ; une course créée sans GPX reste visible', () => {
    expect(list([])).toBe('');
    const html = list([{ ...goal(undefined as never), race: undefined }]);
    expect(html).toContain('Ma course');
    expect(html).toContain('dans 10 jours');
    expect(html).not.toContain('Profil, montées');
  });

  it('avec une course : chiffres, besoins avec leur raison, boutons Accepter / Refuser, données manquantes', () => {
    const race = analyseRoute({ name: 'Ma course', points: pts, waypoints: [] });
    const html = list([goal(race)]);
    expect(html).toContain('Ma course');
    expect(html).toContain('Travail en côte');
    expect(html).toContain('Accepter');
    expect(html).toContain('Refuser');
    expect(html).toContain('Données manquantes');
  });

  it('course sans altitudes : « indisponible » affiché, aucun besoin proposé', () => {
    const race = analyseRoute({ name: 'Plate', points: pts.map((p) => ({ ...p, ele: null })), waypoints: [] });
    const html = list([goal(race)]);
    expect(html).toContain('indisponible');
    expect(html).not.toContain('Accepter');
  });

  it('besoin refusé : n’est plus affiché ; besoin accepté : « Séance ajoutée au plan »', () => {
    const race = analyseRoute({ name: 'Ma course', points: pts, waypoints: [] });
    const refused = list([goal({ ...race, dismissedNeeds: ['cote'] })]);
    expect(refused).not.toContain('Travail en côte');
    const accepted = list([goal({ ...race, acceptedNeeds: ['cote'] })]);
    expect(accepted).toContain('Séance ajoutée au plan');
  });
});

describe('Courses et défis : chacun à un seul endroit', () => {
  const race = goal(analyseRoute({ name: 'Ma course', points: pts, waypoints: [] }));
  const defi: GoalItem = { id: 'd', userId: 'u', category: 'volume', sport: 'trail', title: '150 km ce mois-ci', targetValue: 150, currentValue: 30, unit: 'km', deadline: '2027-06-30', completed: false };
  const Defis = () => <GoalsPanel form={useGoalForm()} goals={[race, defi]} userId="u" onGoals={noop} onRaces={noop} />;

  it('Moi › Défis ne montre que les cumuls et renvoie vers Programme pour les courses', () => {
    const html = renderToStaticMarkup(<Defis />);
    expect(html).toContain('150 km ce mois-ci');
    expect(html).not.toContain('Ma course');
    expect(html).toContain('1 course enregistrée');
  });

  it('Programme ne montre que les courses', () => {
    expect(list([race, defi])).not.toContain('150 km ce mois-ci');
  });

  it('Aujourd’hui : compte à rebours de la prochaine course, pas de « 0 / 1 course » ; une course passée n’y est plus', () => {
    const card = (today: string) => renderToStaticMarkup(<ActiveGoalsCard goals={[race, defi]} today={today} onManage={noop} onRaces={noop} />);
    expect(card('2027-06-21')).toContain('J-10');
    expect(card('2027-06-21')).not.toContain('/ 1 course');
    expect(card('2027-07-02')).not.toContain('Ma course');
  });

  it('valider un programme met la course à jour sans la créer deux fois ni toucher aux défis', () => {
    expect(withRace([race, defi], { ...race, deadline: '2027-08-01' })).toEqual([{ ...race, deadline: '2027-08-01' }, defi]);
    expect(withRace([defi], race)).toEqual([race, defi]);
  });
});

describe('Date de la course et programme', () => {
  const race = goal(undefined as never); // 1er juillet 2027
  const prog = (goalDate: string, raceId: string | undefined = 'g') => ({ id: goalDate, title: 'Plan', goalDate, raceId }) as TrainingProgram;
  const late = (...p: TrainingProgram[]) => shiftedProgram(race, p, '2027-05-01')?.goalDate ?? null;

  it('prévient quand le programme en cours vise une autre date', () => {
    expect(late(prog('2027-07-08'))).toBe('2027-07-08');
    expect(late(prog('2027-07-01'))).toBeNull();
  });
  it('ne dit rien pour un programme fini, d’une autre course, sans lien connu, ou une course sans date', () => {
    expect(late(prog('2027-04-01'))).toBeNull();
    expect(late(prog('2027-07-08', 'autre'))).toBeNull();
    expect(late({ ...prog('2027-07-08'), raceId: undefined })).toBeNull();
    expect(shiftedProgram({ ...race, deadline: '' }, [prog('2027-07-08')], '2027-05-01')).toBeNull();
  });
  it('programme refait à la bonne date, ancien gardé : plus d’avertissement', () => {
    expect(late(prog('2027-07-01'), prog('2027-07-08'))).toBeNull();
  });
});
