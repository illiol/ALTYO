// @vitest-environment jsdom
// Refonte UX du 24 décembre 2026 : critères d'acceptation vérifiables dans le code et composants partagés.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityList } from '../components/ActivityJournal';
import { GpxDropzone } from '../components/GpxDropzone';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { activityTitle, kmText } from '../lib/journal';

const files = import.meta.glob(['../**/*.tsx', '!../tests/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
let host: HTMLDivElement;
const show = (el: React.ReactElement) => { host = document.createElement('div'); document.body.append(host); const r = createRoot(host); act(() => r.render(el)); return host; };
afterEach(() => host?.remove());

describe('refonte UX', () => {
  it('aucun champ de fichier natif visible, aucun texte coupé, aucun dégradé bleu', () => {
    for (const [f, src] of Object.entries(files)) {
      for (const m of src.matchAll(/<input\b[^>]*?type="file"[\s\S]*?\/>/g)) expect(m[0], f).toMatch(/className="(hidden|sr-only)"/);
      expect(src, f).not.toMatch(/\btruncate\b|line-clamp|from-altyo|altyo-blue/);
    }
  });
  it('le titre posé par l’import laisse place au sport, un titre choisi reste', () => {
    expect(activityTitle({ title: 'Séance Garmin Connect du 12/12/2026', sport: 'hiking' })).toBe('Randonnée & Alpinisme');
    expect(activityTitle({ title: 'Activité Strava', sport: 'running' })).toBe('Course à pied');
    expect(activityTitle({ title: 'Reco du col de la Coche', sport: 'trail' })).toBe('Reco du col de la Coche');
    expect(activityTitle({ title: 'Séance de seuil du 12', sport: 'running' })).toBe('Séance de seuil du 12');
    expect(kmText(14.3)).toBe('14,3 km');
    expect(kmText(0)).toBeNull();
  });
  it('journal : sport, date, distance et dénivelé sur la ligne ; icône sans trace, replay 3D avec trace', () => {
    const base: any = { userId: 'u', durationSec: 3600, trainingLoad: 50, splits: [], source: 'health_connect' };
    const onOpen = vi.fn(), onReplay = vi.fn();
    const el = show(<ActivityList onOpen={onOpen} onReplay={onReplay} activities={[
      { ...base, id: 'a', title: 'Séance Garmin Connect du 12/12/2026', sport: 'hiking', date: '2026-12-12', distanceKm: 14.3, elevationGainM: 640, points: [] },
      { ...base, id: 'b', title: 'Crêtes', sport: 'trail', date: '2026-12-10', distanceKm: 21.4, elevationGainM: 900, points: [{ lat: 44, lon: 6 }, { lat: 44.1, lon: 6.1 }] }
    ]} />);
    expect(el.textContent).toContain('Randonnée & Alpinisme');
    expect(el.textContent).not.toContain('Garmin Connect');
    expect(el.textContent).toContain('12 déc. · 14,3 km · +640 m');
    expect(el.querySelector('span[role="img"][aria-label="Randonnée & Alpinisme"]')).not.toBeNull();
    act(() => (el.querySelector('button[aria-label^="Replay 3D"]') as HTMLButtonElement).click());
    expect(onReplay).toHaveBeenCalledWith('b');
    expect(onOpen).not.toHaveBeenCalled();
  });
  it('zone GPX : glisser-déposer et choix du fichier', () => {
    const onFile = vi.fn(), f = new File(['<gpx/>'], 't.gpx');
    const el = show(<GpxDropzone onFile={onFile} />);
    const drop: any = new Event('drop', { bubbles: true, cancelable: true }); drop.dataTransfer = { files: [f] };
    act(() => { el.querySelector('label')!.dispatchEvent(drop); });
    expect(onFile).toHaveBeenCalledWith(f);
    expect(drop.defaultPrevented).toBe(true); // sinon le navigateur ouvrirait le fichier à la place de l'appli
  });
  it('onglets : l’onglet actif est annoncé, le choix remonte', () => {
    const onChange = vi.fn();
    const el = show(<SegmentedTabs label="Vue" value="a" onChange={onChange} tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} />);
    const [a, b] = [...el.querySelectorAll('button')];
    expect([a, b].map((x) => x.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    act(() => b.click());
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
