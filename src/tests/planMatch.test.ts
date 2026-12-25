import { describe, it, expect } from 'vitest';
import { linkOutings } from '../domain/planMatch';
import { proposeVolume } from '../domain/planRecalibrate';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const s = (id: string, date: string, o: Partial<PlannedSession> = {}): PlannedSession => ({
  id, userId: 'u', date, sport: 'trail', title: id, sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 60, description: 'd', status: 'planned', ...o
});
const a = (id: string, date: string, min = 60, sport = 'trail') => ({ id, date, sport, durationSec: min * 60 }) as ActivityRecord;
const link = (plan: PlannedSession[], ...acts: ActivityRecord[]) => linkOutings(plan, acts).sessions.map((x) => `${x.id}:${x.status}${x.completedActivityId ? `<${x.completedActivityId}` : ''}`);

describe('Sortie reçue → séance du plan validée', () => {
  it('même jour, même famille de sport', () => {
    expect(link([s('p', '2026-12-10')], a('r', '2026-12-10', 60, 'running'))).toEqual(['p:completed<r']);
    expect(link([s('p', '2026-12-10')], a('v', '2026-12-10', 60, 'road_cycling'))).toEqual(['p:planned']);
  });
  it('séance de la veille faite avec un jour de retard, si le jour même n’a pas la sienne', () => {
    expect(link([s('hier', '2026-12-09')], a('r', '2026-12-10'))).toEqual(['hier:completed<r']);
    expect(link([s('hier', '2026-12-09'), s('jour', '2026-12-10')], a('r', '2026-12-10'))).toEqual(['hier:planned', 'jour:completed<r']);
  });
  it('une séance à venir n’est jamais consommée ; une sortie ne valide qu’une séance', () => {
    expect(link([s('demain', '2026-12-11')], a('r', '2026-12-10'))).toEqual(['demain:planned']);
    expect(link([s('m', '2026-12-10'), s('soir', '2026-12-10')], a('r', '2026-12-10'))).toEqual(['m:completed<r', 'soir:planned']);
  });
  it('trop courte ou durée inconnue : la séance reste à valider', () => {
    expect(link([s('p', '2026-12-10')], a('r', '2026-12-10', 20))).toEqual(['p:planned']);
    expect(link([s('p', '2026-12-10')], a('r', '2026-12-10', 0))).toEqual(['p:planned']);
  });
  it('déjà validée ou déjà reliée : rien ne change', () => {
    const plan = [s('p', '2026-12-10', { status: 'completed', feedback: 'ok' })];
    expect(linkOutings(plan, [a('r', '2026-12-10')]).sessions).toBe(plan);
    expect(link([s('p', '2026-12-10', { status: 'completed', completedActivityId: 'r' }), s('q', '2026-12-10')], a('r', '2026-12-10'))).toEqual(['p:completed<r', 'q:planned']);
  });
});

describe('Volume du plan ajusté aux sorties reçues', () => {
  const T = '2026-12-15', days = ['2026-12-02', '2026-12-05', '2026-12-08', '2026-12-12'];
  const past = days.map((d, i) => s(`f${i}`, d, { status: 'completed', completedActivityId: `r${i}` }));
  const soon = [s('n1', '2026-12-16'), s('n2', '2026-12-20', { phase: 'affutage' }), s('loin', '2027-01-20')];
  const outs = (min: number) => days.map((d, i) => a(`r${i}`, d, min));
  const run = (min: number, fresh = true, plan = [...past, ...soon]) => proposeVolume(plan, outs(min), T, fresh);

  it('moins de 75 % du volume : −20 % sur 14 jours, au-delà rien', () => {
    const r = run(40);
    expect(r).toMatchObject({ mode: 'less', volume: { plannedMin: 240, doneMin: 160 } });
    expect(r.next.filter((x) => x.targetDurationMin !== 60).map((x) => [x.id, x.targetDurationMin])).toEqual([['n1', 50], ['n2', 50]]);
  });
  it('plus de 125 % : +10 % au plus, hors affûtage, seulement si la forme est connue comme normale', () => {
    const r = run(100);
    expect(r.mode).toBe('more');
    expect(r.changes.map((c) => [c.id, c.minTo])).toEqual([['n1', 65]]);
    expect(run(100, false).mode).toBe('none');
  });
  it('proche du plan, trop peu de recul, ou durée inconnue : rien', () => {
    expect(run(60).mode).toBe('none');
    expect(proposeVolume([past[0], ...soon], outs(10), T, true).mode).toBe('none');
    expect(proposeVolume([...past, ...soon], [...outs(20).slice(1), a('r0', days[0], 0)], T, true).mode).toBe('none');
  });
  it('acceptée une fois, elle ne se répète pas', () => {
    expect(proposeVolume(run(40).next, outs(40), T, true).mode).toBe('none');
  });
  it('séances validées à la main, sans montre : comptées pour leur durée prévue', () => {
    expect(proposeVolume([...past.map((x) => ({ ...x, completedActivityId: undefined })), ...soon], [], T, true).mode).toBe('none');
  });
});
