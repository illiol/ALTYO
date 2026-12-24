import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getLocal, removeLocal, setLocal } from '../lib/localStore';
import { rememberZone, loadZones } from '../lib/offlineTiles';

/** Stockage plein au-delà de `max` caractères au total. */
function limit(max: number) {
  const real = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
    const used = Object.keys(this).filter((x) => x !== k).reduce((n, x) => n + (this.getItem(x)?.length ?? 0), 0);
    if (used + v.length > max) throw new DOMException('plein', 'QuotaExceededError');
    real.call(this, k, v);
  });
}
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('stockage plein : ce qui se recalcule laisse la place, le reste n’est pas touché', () => {
  localStorage.setItem('altyo.topo.v1', 'x'.repeat(900));
  localStorage.setItem('altyo.eco.v1', 'on');
  limit(1000);
  setLocal('altyo.coachChat.v1', 'y'.repeat(500));
  expect(localStorage.getItem('altyo.coachChat.v1')).toHaveLength(500);
  expect(localStorage.getItem('altyo.topo.v1')).toBeNull();
  expect(localStorage.getItem('altyo.eco.v1')).toBe('on');
});

it('toujours plein : la valeur reste lisible, puis s’efface sur demande', () => {
  localStorage.setItem('k', 'ancienne');
  limit(10);
  setLocal('k', 'nouvelle valeur trop longue');
  expect(getLocal('k')).toBe('nouvelle valeur trop longue');
  removeLocal('k');
  expect(getLocal('k')).toBeNull();
});

it('une carte hors ligne téléchargée reste dans la liste même si le stockage est plein', () => {
  limit(5);
  rememberZone({ id: 'z1', guideId: 'g', guideName: 'Boucle fictive', layer: 'Plan IGN', tiles: 10, bytes: 1000, zmax: 15, date: '2026-12-24' });
  expect(loadZones().map((z) => z.id)).toEqual(['z1']);
  removeLocal('altyo.offline.v1');
});
