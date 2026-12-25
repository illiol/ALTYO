// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { addDays, weekStart } from '../domain/planCalendar';
import { READINESS_LABEL, buildWeeklySummary, drawWeekly } from '../domain/weeklySummary';
import { WeeklySharePanel } from '../components/WeeklySharePanel';
import { W, H } from '../lib/exportMedia';
import type { ActivityRecord, SportId } from '../types/altyo';

const act = (date: string, km: number, h: number, gain: number, sport: SportId = 'trail'): ActivityRecord =>
  ({ id: date + km, sport, date, distanceKm: km, durationSec: h * 3600, elevationGainM: gain, points: [], splits: [] } as unknown as ActivityRecord);

describe('Bilan hebdomadaire', () => {
  it('semaine du lundi au dimanche (un dimanche appartient à la semaine qui finit)', () => {
    expect(weekStart('2026-06-15')).toBe('2026-06-15'); // lundi
    expect(weekStart('2026-06-21')).toBe('2026-06-15'); // dimanche
    expect(weekStart('2026-06-22')).toBe('2026-06-22');
    expect(addDays('2026-06-15', -7)).toBe('2026-06-08');
  });
  it('somme uniquement les séances de la semaine, jour par jour et par sport', () => {
    const s = buildWeeklySummary([
      act('2026-06-14T09:00:00Z', 99, 9, 999),        // dimanche précédent : exclu
      act('2026-06-15T07:00:00Z', 10, 1, 100),
      act('2026-06-21T18:00:00Z', 20, 2.5, 400, 'road_cycling'),
      act('2026-06-22T07:00:00Z', 99, 9, 999)          // lundi suivant : exclu
    ], '2026-06-15');
    expect(s).toMatchObject({ sessions: 2, km: 30, hours: 3.5, gainM: 500 });
    expect(s.dayHours).toEqual([1, 0, 0, 0, 0, 0, 2.5]);
    expect(s.bySport.map((b) => b.sport)).toEqual(['road_cycling', 'trail']);
    expect(s.label).toBe('Semaine du 15 au 21 juin');
  });
  it('semaine vide : zéros, pas de sport inventé', () => {
    const s = buildWeeklySummary([], '2026-06-15');
    expect(s).toMatchObject({ sessions: 0, km: 0, hours: 0, bySport: [] });
  });
  it('dessin : chiffres, jours, récupération indiquée telle quelle, tout dans le cadre', () => {
    const texts: string[] = []; const rects: number[][] = [];
    const ctx: any = { fillRect: (...r: number[]) => rects.push(r), fillText: (t: string) => texts.push(t) };
    const s = buildWeeklySummary([act('2026-06-15', 10, 1.5, 120)], '2026-06-15');
    drawWeekly(ctx, s, 'indisponible');
    expect(texts).toEqual(expect.arrayContaining(['ALTYO', '10,0', '1\u00a0h\u00a030', '120', '1', 'séance', 'Récupération : indisponible']));
    expect(texts.filter((t) => t.length === 1 && 'LMMJVSD'.includes(t))).toHaveLength(7);
    for (const [x, y, w, h] of rects) { expect(x).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(W); expect(y + h).toBeLessThanOrEqual(H); }
  });
  it('dessin avec le logo de la charte : pictogramme dessiné dans le cadre, signature présente, texte décalé ; sans logo, rien n’est dessiné en image', () => {
    const calls: any[][] = []; const texts: [string, number][] = [];
    const ctx: any = { fillRect: () => {}, fillText: (t: string, x: number) => texts.push([t, x]), drawImage: (...a: any[]) => calls.push(a) };
    const s = buildWeeklySummary([act('2026-06-15', 10, 1.5, 120)], '2026-06-15');
    drawWeekly(ctx, s, 'indisponible', { width: 175, height: 150 } as any);
    expect(calls).toHaveLength(1);
    const [, x, y, w, h] = calls[0];
    expect(x + w).toBeLessThanOrEqual(W); expect(y + h).toBeLessThanOrEqual(H);
    expect(texts.find(([t]) => t === 'ALTYO')![1]).toBeGreaterThan(x + w);
    expect(texts.map(([t]) => t)).toContain('GO BEYOND YOURSELF.');
    calls.length = 0; drawWeekly(ctx, s, 'indisponible');
    expect(calls).toHaveLength(0);
  });
  it('états de récupération : libellés lisibles pour chaque état, jamais la clé technique', () => {
    for (const k of ['normal', 'prudence', 'recuperation', 'indisponible']) expect(READINESS_LABEL[k]).toMatch(/^[a-zà-ÿ ]+$/);
    expect(READINESS_LABEL.recuperation).toBe('à privilégier');
  });
  it('panneau : sans séance, aucun bouton d’export', () => {
    const html = renderToStaticMarkup(<WeeklySharePanel activities={[]} readiness="indisponible" />);
    expect(html).toContain('rien à partager');
    expect(html).not.toContain('Image 9:16');
  });
});

import { trendPct, weeksSoFar } from '../domain/weeklySummary';
describe('Ta semaine : depuis lundi', () => {
  const act = (date: string, km: number) => ({ id: date, date: `${date}T08:00:00Z`, sport: 'running', distanceKm: km, durationSec: 3600, elevationGainM: 100 } as any);
  const acts = [act('2026-12-24', 10), act('2026-12-21', 12), act('2026-12-20', 50), act('2026-12-19', 7), act('2026-12-17', 8), act('2026-12-14', 5), act('2026-12-13', 99)];
  it('compare lundi → aujourd’hui à lundi → même jour de la semaine dernière', () => {
    const { cur, prev } = weeksSoFar(acts, '2026-12-24'); // un jeudi
    expect([cur.sessions, cur.km]).toEqual([2, 22]);
    expect([prev.sessions, prev.km]).toEqual([2, 13]); // 14 et 17 ; le week-end n'est pas encore comparable
    expect(trendPct(cur.km, prev.km)).toBe(69);
    expect(trendPct(5, 0)).toBeNull();
  });
  it('lundi repart de zéro ; dimanche compte la semaine entière', () => {
    expect(weeksSoFar(acts, '2026-12-28').cur.sessions).toBe(0);
    const d = weeksSoFar(acts, '2026-12-27');
    expect([d.cur.sessions, d.prev.sessions]).toEqual([2, 4]);
  });
});
