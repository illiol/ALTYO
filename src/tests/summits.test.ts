import { describe, it, expect, beforeEach } from 'vitest';
import { loadPeaks, norm, parsePeaks, searchAll, summitVisits, usualStarts } from '../lib/summits';

// Données synthétiques (noms et coordonnées inventés pour le test)
const peak = { id: 1, name: 'Pic Test', ele: 2300, lat: 44.5, lon: 6.4 };
const track = (id: string, date: string, startEle: number, passes: boolean, startLat = 44.45) => ({
  id, userId: 'u', title: `Sortie ${id}`, sport: 'trail', date, durationSec: 3600, distanceKm: 12, elevationGainM: 1500, elevationLossM: 1500, maxEleM: 2300, minEleM: startEle,
  points: [{ lat: startLat, lon: 6.4, ele: startEle }, { lat: passes ? 44.5005 : 44.48, lon: 6.4, ele: 2290 }]
}) as any;

describe('Recherche globale et fiche sommet', () => {
  beforeEach(() => localStorage.clear());

  it('normalise accents, tirets et casse', () => {
    expect(norm('Mont-Guillaume  Éboulis')).toBe('mont guillaume eboulis');
  });
  it('lit les sommets OpenStreetMap nommés, altitude inconnue gardée inconnue', () => {
    const peaks = parsePeaks({ elements: [
      { type: 'node', id: 1, lat: 44.5, lon: 6.4, tags: { name: 'Pic Test', ele: '2300.4' } },
      { type: 'node', id: 2, lat: 44.6, lon: 6.5, tags: { name: 'Tête Sans Altitude' } },
      { type: 'node', id: 3, lat: 44.6, lon: 6.5, tags: { ele: '1800' } }
    ] });
    expect(peaks).toEqual([{ id: 1, name: 'Pic Test', ele: 2300, lat: 44.5, lon: 6.4 }, { id: 2, name: 'Tête Sans Altitude', ele: null, lat: 44.6, lon: 6.5 }]);
  });
  it('cherche dans les trois sources, ce qui commence par la saisie d’abord', () => {
    const r = searchAll('pic', {
      peaks: [{ ...peak, name: 'Grand Pic' }, peak], guides: [{ id: 'g', name: 'Tour du pic', addedAt: '', distanceKm: 1, gainM: null } as any],
      activities: [track('a', '2026-12-01', 800, true)]
    });
    expect(r.peaks.map((p) => p.name)).toEqual(['Pic Test', 'Grand Pic']);
    expect(r.guides).toHaveLength(1);
    expect(searchAll('p', { peaks: [peak], guides: [], activities: [] }).peaks).toEqual([]);
  });
  it('sorties passées par le sommet et départs habituels', () => {
    const acts = [track('a', '2026-12-01', 800, true), track('b', '2026-12-10', 820, true, 44.4502), track('c', '2026-12-05', 900, false), track('d', '2026-11-20', 1200, true, 44.3)];
    const v = summitVisits(peak, acts);
    expect(v.map((x) => x.activity.id)).toEqual(['b', 'a', 'd']);
    const s = usualStarts(peak, v);
    expect(s[0]).toEqual({ label: 'Départ de « Sortie a »', count: 2, startEle: 810, climbM: 1490, medianGainM: 1500 });
    expect(s[1]).toMatchObject({ count: 1, startEle: 1200, climbM: 1100 });
    expect(usualStarts({ ele: null }, v)[0].climbM).toBeNull();
  });
  it('sommets : une seule requête par zone, puis le cache', async () => {
    let calls = 0;
    const fake = (async () => { calls++; return { ok: true, status: 200, json: async () => ({ elements: [{ type: 'node', id: 1, lat: 44.5, lon: 6.4, tags: { name: 'Pic Test', ele: '2300' } }] }) }; }) as any;
    expect(await loadPeaks(44.52, 6.41, fake, 0)).toHaveLength(1);
    expect(await loadPeaks(44.49, 6.38, fake, 1000)).toHaveLength(1); // même zone arrondie : cache
    expect(calls).toBe(1);
  });
});
