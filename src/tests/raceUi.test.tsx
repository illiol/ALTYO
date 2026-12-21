// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TargetRacePanel } from '../components/TargetRacePanel';
import { analyseRoute } from '../domain/targetRace';
import type { GoalItem } from '../types/altyo';

const pts = Array.from({ length: 200 }, (_, i) => ({ lat: 45 + i * 0.0005, lon: 6, ele: 1000 + Math.min(i, 100) * 6 - Math.max(0, i - 100) * 6 }));
const goal = (race: ReturnType<typeof analyseRoute>): GoalItem => ({
  id: 'g', userId: 'u', category: 'competition', sport: 'trail', title: 'Ma course', targetValue: 1, currentValue: 0, unit: 'course', deadline: '2027-07-01', completed: false, race
});
const noop = () => {};

describe('Panneau course cible', () => {
  it('sans course : seulement le formulaire d’import', () => {
    const html = renderToStaticMarkup(<TargetRacePanel goals={[]} userId="u" onAddGoal={noop} onUpdateGoal={noop} onAddSession={noop} />);
    expect(html).toContain('Course cible (GPX)');
    expect(html).not.toContain('Besoins d’entraînement');
  });

  it('avec une course : chiffres, besoins avec leur raison, boutons Accepter / Refuser, données manquantes', () => {
    const race = analyseRoute({ name: 'Ma course', points: pts, waypoints: [] });
    const html = renderToStaticMarkup(<TargetRacePanel goals={[goal(race)]} userId="u" onAddGoal={noop} onUpdateGoal={noop} onAddSession={noop} />);
    expect(html).toContain('Ma course');
    expect(html).toContain('Travail en côte');
    expect(html).toContain('Accepter');
    expect(html).toContain('Refuser');
    expect(html).toContain('Données manquantes');
  });

  it('course sans altitudes : « indisponible » affiché, aucun besoin proposé', () => {
    const race = analyseRoute({ name: 'Plate', points: pts.map((p) => ({ ...p, ele: null })), waypoints: [] });
    const html = renderToStaticMarkup(<TargetRacePanel goals={[goal(race)]} userId="u" onAddGoal={noop} onUpdateGoal={noop} onAddSession={noop} />);
    expect(html).toContain('indisponible');
    expect(html).not.toContain('Accepter');
  });

  it('besoin refusé : n’est plus affiché ; besoin accepté : « Séance ajoutée au plan »', () => {
    const race = analyseRoute({ name: 'Ma course', points: pts, waypoints: [] });
    const refused = renderToStaticMarkup(<TargetRacePanel goals={[goal({ ...race, dismissedNeeds: ['cote'] })]} userId="u" onAddGoal={noop} onUpdateGoal={noop} onAddSession={noop} />);
    expect(refused).not.toContain('Travail en côte');
    const accepted = renderToStaticMarkup(<TargetRacePanel goals={[goal({ ...race, acceptedNeeds: ['cote'] })]} userId="u" onAddGoal={noop} onUpdateGoal={noop} onAddSession={noop} />);
    expect(accepted).toContain('Séance ajoutée au plan');
  });
});
