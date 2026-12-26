// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsOf, settingsPatch } from '../lib/accountSettings';
import { effortHistory, monthlyTotals, yearCompare } from '../lib/stats';
import { BLOCKS, V6, cleanBlocks, type BlockId, type V6Id } from '../lib/templates';
import { THEME_LABEL, blockOf, currentTemplate, getBlocks, getTheme, setPreview, setTheme, shownLook, toggleSunMode } from '../lib/theme';
import { sessionSteps } from '../domain/sessionSteps';
import { computeTrainingMetrics } from '../domain/coachingEngine';
import * as T from '../features/templates/tout';
import { blocsDe, joursDeLaSemaine, semainesDuProgramme } from '../features/templates/Plan';
import { ticks } from '../features/templates/dessin';
import { bornes, septJours } from '../features/templates/Stats';
import type { ActivityRecord, AthleteProfile, PlannedSession } from '../types/altyo';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const act1 = (date: string, x: Partial<ActivityRecord> = {}) => ({ id: date + (x.id ?? ''), date, sport: 'trail', title: 'Sortie', distanceKm: 10, durationSec: 3600, elevationGainM: 500, trainingLoad: 50, points: [], splits: [], ...x }) as unknown as ActivityRecord;
const ses = (date: string, x: Partial<PlannedSession> = {}) => ({ id: date, date, sport: 'trail', title: 'Footing', sessionType: 'x', phase: 'developpement', targetDurationMin: 60, intensityZone: 'Z2', targetLoad: 50, description: '', status: 'planned', ...x }) as PlannedSession;
const ids = Object.keys(V6) as V6Id[];

describe('templates v6 : table', () => {
  it('chaque template a son style, son libellé, et une présentation connue pour chaque écran', () => {
    expect(ids).toHaveLength(10);
    for (const t of ids) {
      const json = JSON.parse(readFileSync(`src/themes/${t}.json`, 'utf8'));
      expect(json.zones, t).toHaveLength(5);
      expect(json.light, t).toBe(!!V6[t].light);
      expect(json.bg, t).toBe(V6[t].bar);
      expect(THEME_LABEL[t], t).toBeTruthy();
      expect(cleanBlocks(V6[t].blocks), t).toEqual(V6[t].blocks);
      expect(Object.keys(V6[t].blocks), t).toEqual(Object.keys(BLOCKS));
    }
  });
  it('chaque présentation sert dans au moins un template', () => {
    for (const b of Object.keys(BLOCKS) as BlockId[]) for (const o of Object.keys(BLOCKS[b].options)) expect(ids.some((t) => V6[t].blocks[b] === o), `${b} : ${o}`).toBe(true);
  });
  it('choix inconnus ou mal formés écartés', () => {
    expect(cleanBlocks({ stats: 'annee', progres: 'toString', autre: 'x', semaine: 3, profil: 'classique' })).toEqual({ stats: 'annee', profil: 'classique' });
    for (const x of [null, 'x', 4, undefined]) expect(cleanBlocks(x)).toEqual({});
  });
});

describe('templates v6 : aperçu et enregistrement', () => {
  beforeEach(() => { localStorage.clear(); setTheme('tech', {}); });
  it('l’aperçu s’affiche sans rien écrire, puis s’annule', () => {
    setPreview({ theme: 'obsidienne', blocks: { stats: 'mois' } });
    expect(document.documentElement.dataset.theme).toBe('obsidienne');
    expect(document.documentElement.dataset.forme).toBe('ligne');
    expect([getTheme(), getBlocks()]).toEqual(['tech', {}]);
    setPreview(null);
    expect(document.documentElement.dataset.theme).toBe('tech');
    expect(document.documentElement.dataset.forme).toBeUndefined();
  });
  it('appliquer garde le template et les choix ; plein soleil y revient', () => {
    setTheme('neve', { stats: 'annee' });
    expect(shownLook()).toEqual({ theme: 'neve', blocks: { stats: 'annee' } });
    expect(blockOf(shownLook(), 'stats')).toBe('annee');
    expect(blockOf(shownLook(), 'progres')).toBe('semaine');
    toggleSunMode(); expect(getTheme()).toBe('soleil');
    toggleSunMode(); expect(shownLook()).toEqual({ theme: 'neve', blocks: { stats: 'annee' } });
  });
  it('thèmes d’avant : tout reste classique, et l’ancien « glacier » ne devient pas le nouveau template', () => {
    for (const t of ['tech', 'jour', 'sentier', 'crete'] as const) for (const b of Object.keys(BLOCKS) as BlockId[]) expect(blockOf({ theme: t, blocks: {} }, b)).toBe('classique');
    localStorage.setItem('altyo.theme', 'glacier'); expect(getTheme()).toBe('jour');
    setTheme('sentier'); expect(currentTemplate()).toBe('sentier');
    setTheme('filon'); expect(currentTemplate()).toBeNull();
  });
  it('les choix font l’aller-retour avec le compte, vide compris', () => {
    const p = (blocks?: object) => ({ theme: 'filon', blocks }) as unknown as AthleteProfile;
    expect(settingsPatch(settingsOf(p({ stats: 'mois' })))).toMatchObject({ theme: 'filon', blocks: { stats: 'mois' } });
    expect(settingsPatch(settingsOf(p({})))).toMatchObject({ blocks: {} });
    expect(settingsOf(p()).some((x) => x.id === 'blocks')).toBe(false);
    expect(settingsPatch([{ id: 'blocks', value: '{cassé' }])).toEqual({});
  });
});

describe('calculs ajoutés en v6', () => {
  const acts = [act1('2026-01-10'), act1('2026-03-02', { distanceKm: 20 }), act1('2025-01-05'), act1('2025-06-30', { distanceKm: 30 })];
  it('volumes par mois', () => {
    const m = monthlyTotals(acts, 2026);
    expect(m.map((x) => x.km)).toEqual([10, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(m[0]).toMatchObject({ month: '2026-01', count: 1, min: 60, elevM: 500 });
  });
  it('année comparée au même jour, pas à l’année entière', () => {
    const y = yearCompare(acts, '2026-03-02');
    expect(y.current).toMatchObject({ count: 2, km: 30, longestKm: 20 });
    expect(y.previous).toMatchObject({ count: 1, km: 10 });
  });
  it('évolution sur 1 km : sorties datées et assez longues seulement, dans l’ordre', () => {
    const pts = (s: number) => Array.from({ length: 21 }, (_, i) => ({ lat: 45 + (i * 0.1) / 111.19, lon: 6, ele: 0, time: new Date(Date.UTC(2026, 0, 1) + i * s * 100).toISOString() }));
    const l = [act1('2026-02-01', { points: pts(300), distanceKm: 2 } as any), act1('2026-01-01', { points: pts(360), distanceKm: 2 } as any), act1('2026-01-15'), act1('2026-01-20', { distanceKm: 0.5 })];
    expect(effortHistory(l, 'trail', 1).map((x) => [x.date, x.sec])).toEqual([['2026-01-01', 360], ['2026-02-01', 300]]);
  });
  it('graduations rondes qui couvrent le maximum', () => {
    expect(ticks(7.2)).toEqual([0, 2, 4, 6, 8]); expect(ticks(0)).toEqual([0, 1]);
    for (const m of [0.3, 1, 13, 236, 2310]) expect(Math.max(...ticks(m))).toBeGreaterThanOrEqual(m);
  });
  it('bornes de zones et sept derniers jours', () => {
    expect([0, 1, 4].map((i) => bornes(200, i))).toEqual(['moins de 120', '120 à 139', '180 et plus']);
    expect(septJours([act1('2026-12-27'), act1('2026-12-21'), act1('2026-12-20')], 190, '2026-12-27').sports).toEqual([['trail', 7200]]);
  });
});

describe('plan : données dessinées', () => {
  it('la semaine : séance prévue, sinon sortie faite, sinon repos', () => {
    const d = joursDeLaSemaine([ses('2026-12-22', { status: 'completed' }), ses('2026-12-24'), ses('2026-12-24', { title: 'Renfo', targetDurationMin: 30 }), ses('2026-12-25', { status: 'rest' })], [act1('2026-12-22'), act1('2026-12-23')], '2026-12-27');
    expect(d.map((x) => [x.title, x.min, x.done])).toEqual([['Repos', 0, false], ['Footing', 60, true], ['Sortie', 60, true], ['Footing et 1 autre', 90, false], ['Repos', 0, false], ['Repos', 0, false], ['Repos', 0, false]]);
  });
  it('le programme : semaines vides comprises, phase dominante', () => {
    expect(semainesDuProgramme([ses('2026-12-01'), ses('2026-12-16', { phase: 'affutage', targetDurationMin: 90 })])).toEqual([{ start: '2026-11-30', hours: 1, phase: 'developpement' }, { start: '2026-12-07', hours: 0, phase: 'developpement' }, { start: '2026-12-14', hours: 1.5, phase: 'affutage' }]);
  });
  it('la séance : répétitions séparées, durée totale conservée', () => {
    const steps = sessionSteps(ses('2026-12-22', { title: 'Seuil 3 x 8 min r=3 min', intensityZone: 'Z4', targetDurationMin: 62, description: 'Échauffement 20 min.' }), {})!;
    const b = blocsDe(steps);
    expect(b.map((x) => x.zone)).toEqual(['Z2', 'Z4', 'Z1', 'Z4', 'Z1', 'Z4', 'Z1']);
    expect(b.reduce((t, x) => t + x.min, 0)).toBe(62);
  });
});

describe('présentations : compte vide, sans plantage ni valeur inventée', () => {
  let host: HTMLDivElement, root: Root;
  const show = (el: React.ReactElement) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); act(() => root.render(el)); return host.textContent ?? ''; };
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const none = computeTrainingMetrics([]);
  it.each(Object.keys(BLOCKS.stats.options))('statistiques, %s', (kind) => { expect(show(<T.Stats kind={kind} activities={[]} metrics={none} />)).not.toMatch(/NaN|Infinity|undefined/); });
  it.each(Object.keys(BLOCKS.progres.options))('progrès, %s', (kind) => {
    expect(show(<T.Progres kind={kind} activities={[]} sessions={[]} onOpen={vi.fn()} />)).toMatch(/Importe ou enregistre une sortie/);
    act(() => root.unmount()); host.remove();
    expect(show(<T.Progres kind={kind} activities={[act1(new Date().toISOString().slice(0, 10), { distanceKm: 0, elevationGainM: 0 })]} sessions={[]} onOpen={vi.fn()} />)).not.toMatch(/NaN|Infinity|undefined/);
  });
  it.each(Object.keys(BLOCKS.accueil.options))('accueil, %s : moins de 28 jours, aucun chiffre de charge', (kind) => {
    const t = show(<T.Accueil kind={kind} theme="tech" date="dimanche 27 décembre" firstName="Loïc" week={{ hours: 0, km: 0, gainM: 0, target: 0, dayHours: Array(7).fill(0), planDays: Array(7).fill(0), todayIdx: 6 }} forme="Pas assez de données" load={null} caution={false} onStart={vi.fn()} onAgenda={vi.fn()} />);
    expect(t).toMatch(/Bonjour Loïc/); expect(t).toMatch(/Enregistrer une sortie/); expect(t).not.toMatch(/NaN|Démarrer/);
  });
  it('couloir sans mesure : dit comment en avoir', () => { expect(show(<T.Couloir readings={[]} />)).toMatch(/Aucune mesure sur 31 jours/); });
  it('dossard sans repère : dit quoi renseigner', () => { expect(show(<T.Dossard profile={{ fullName: '', primarySport: 'trail' } as AthleteProfile} />)).toMatch(/À renseigner ci-dessous : FC max/); });
  it('coach sans donnée ni proposition : aucun bouton', () => { show(<T.Preuves activities={[]} sessions={[]} readiness={null} recs={[]} onDecide={vi.fn()} />); expect(host.querySelectorAll('button')).toHaveLength(0); });
  it('fiche sans altitude ni fréquence cardiaque : rien n’est dessiné', () => { expect(show(<T.ProfilZones a={act1('2026-12-01')} />)).toBe(''); });
});
