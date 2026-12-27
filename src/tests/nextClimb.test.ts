import { describe, it, expect } from 'vitest';
import { climbText, eleAtKm, gradeAtKm, nextClimb, slopeAhead, windowProfile, windowStartKm, type ProfilePt } from '../lib/nextClimb';

/** Profil par paliers : [km, altitude], relié en ligne droite. */
const prof = (pts: [number, number][]): ProfilePt[] => pts.map(([km, ele]) => ({ km, ele }));
// plat 0-2 km à 1000 m, montée 2-3,5 km (+180 m), replat, descente 5-6 km
const P = prof([[0, 1000], [2, 1000], [3.5, 1180], [5, 1180], [6, 1000]]);

describe('profil : altitude, pente', () => {
  it('interpole et refuse hors profil', () => {
    expect(eleAtKm(P, 2.75)).toBeCloseTo(1090);
    expect(eleAtKm(P, 7)).toBeNull();
    expect(eleAtKm(null, 1)).toBeNull();
  });
  it('pente locale', () => {
    expect(gradeAtKm(P, 2.75)).toBeCloseTo(12, 0);
    expect(gradeAtKm(P, 1)).toBe(0);
  });
});

describe('pente à venir', () => {
  it('six tronçons de 500 m, montée et descente signées', () => {
    const s = slopeAhead(P, 1.5);
    expect(s.map((x) => Math.round(x.pct))).toEqual([0, 12, 12, 12, 0, 0]);
    expect(s[5]).toMatchObject({ from: 2.5, to: 3 });
    expect(slopeAhead(P, 5).map((x) => Math.round(x.pct))).toEqual([-18, -18]);
  });
  it('fin du parcours : dernier tronçon raccourci, moins de 100 m ignoré ; sans profil, rien', () => {
    expect(slopeAhead(P, 5.2).map((x) => +(x.to - x.from).toFixed(2))).toEqual([0.5, 0.3]);
    expect(slopeAhead(P, 5.45)).toHaveLength(1);
    expect(slopeAhead(P, 5.95)).toEqual([]);
    expect(slopeAhead(null, 0)).toEqual([]);
  });
});

describe('prochaine côte', () => {
  it('trouve la côte devant : début, D+ et pente moyenne', () => {
    const c = nextClimb(P, 0.5)!;
    expect(c.inProgress).toBe(false);
    expect(c.startKm).toBeGreaterThan(1.8); expect(c.startKm).toBeLessThan(2.3);
    expect(c.gainM).toBeGreaterThan(150); expect(c.gainM).toBeLessThanOrEqual(180);
    expect(c.avgPct).toBeGreaterThan(9);
    expect(climbText(c, 0.5)).toMatch(/^Côte dans 1,[5-9] km · \+1[5-8]\d m · /);
  });
  it('déjà dans la montée : « en montée », reste calculé', () => {
    const c = nextClimb(P, 2.8)!;
    expect(c.inProgress).toBe(true);
    expect(c.gainM).toBeGreaterThan(50);
    expect(climbText(c, 2.8)).toMatch(/^En montée : encore 0,[5-9] km/);
  });
  it('rien devant : plat puis descente, petite bosse ignorée, pas de profil', () => {
    expect(nextClimb(P, 4)).toBeNull();
    expect(nextClimb(prof([[0, 1000], [1, 1015], [2, 1000]]), 0)).toBeNull();
    expect(nextClimb(null, 0)).toBeNull();
    expect(nextClimb(prof([[0, 500]]), 0)).toBeNull();
  });
  it('une petite descente dans la montée ne la coupe pas', () => {
    const q = prof([[0, 1000], [1, 1000], [2, 1100], [2.2, 1092], [3, 1200], [3.5, 1200]]);
    const c = nextClimb(q, 0)!;
    expect(c.gainM).toBeGreaterThan(170);
  });
});

describe('fenêtre de profil', () => {
  it('recale à 0 km et borne aux extrémités', () => {
    const w = windowProfile(P, 2, 3);
    expect(w[0]).toEqual({ km: 0, ele: 1000 });
    expect(w[w.length - 1].km).toBeCloseTo(3);
    expect(windowStartKm(P, 5.5, 3)).toBe(3); // fin de parcours : la fenêtre recule pour rester pleine
    expect(windowProfile(P, 5.5, 3)[0].km).toBe(0);
  });
});
