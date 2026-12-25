import { describe, it, expect } from 'vitest';
import { choicesAt, MAP_LOCALE, inFrance, isBaseError, mapOptionsOf, rasterOf, resolveBase, styleOf, TILE_LAYERS, WORLD_PLAN, VECTOR_STYLES } from '../lib/basemaps';

describe('Fonds de carte selon l’endroit', () => {
  it.each([
    ['Chamonix', 45.92, 6.87], ['Paris', 48.85, 2.35], ['Briançon', 44.9, 6.64], ['Brest', 48.39, -4.49],
    ['Perpignan', 42.7, 2.9], ['Lille', 50.63, 3.06], ['Strasbourg', 48.58, 7.75], ['Biarritz', 43.48, -1.56],
    ['Ajaccio (Corse)', 41.92, 8.74], ['Saint-Denis (Réunion)', -20.88, 55.45], ['Fort-de-France', 14.6, -61.07]
  ])('%s est en France', (_n, lat, lon) => expect(inFrance(lat, lon)).toBe(true));

  it.each([
    ['Zermatt', 46.02, 7.75], ['Turin', 45.07, 7.69], ['Barcelone', 41.39, 2.17], ['Bruxelles', 50.85, 4.35],
    ['Madrid', 40.4, -3.7], ['Londres', 51.5, -0.12], ['Katmandou', 27.7, 85.3], ['New York', 40.7, -74.0]
  ])('%s est hors de France', (_n, lat, lon) => expect(inFrance(lat, lon)).toBe(false));

  it('valeurs illisibles : pas en France', () => {
    expect(inFrance(NaN, 2)).toBe(false);
  });

  it('« Plan » et « Photo » : IGN en France, plan du monde et satellite ailleurs', () => {
    expect(resolveBase('plan', 45.9, 6.9)).toBe('ign');
    expect(resolveBase('photo', 45.9, 6.9)).toBe('ortho');
    expect(resolveBase('plan', 46.02, 7.75)).toBe('monde');
    expect(resolveBase('photo', 46.02, 7.75)).toBe('satellite');
  });

  it('aucun fond ne passe par le serveur public d’OpenStreetMap ni par OpenTopoMap', () => {
    const all = JSON.stringify([TILE_LAYERS, WORLD_PLAN, VECTOR_STYLES]);
    expect(all).not.toContain('tile.openstreetmap.org');
    expect(all).not.toContain('opentopomap');
    expect(WORLD_PLAN.style).toContain('openfreemap.org');
  });

  it('Plan IGN HD : style vectoriel de l’IGN, France seulement, source citée, zoom borné aux tuiles existantes', () => {
    expect(resolveBase('planhd', 45.9, 6.9)).toBe('ignhd');
    expect(resolveBase('planhd', 46.02, 7.75)).toBe('monde');
    expect(rasterOf('ignhd')).toBeNull();
    expect(styleOf('ignhd')).toContain('data.geopf.fr');
    expect(mapOptionsOf('ignhd')).toMatchObject({ maxZoom: 18.9, attributionControl: { customAttribution: '© IGN – Géoplateforme' } });
    expect(mapOptionsOf('ign')).toEqual({ locale: MAP_LOCALE });
  });

  it('une couche posée dessus ou le relief en panne n’accuse pas le fond', () => {
    expect(isBaseError('ign', 'baseRaster')).toBe(true);
    expect(isBaseError('ign', 'ov-pentes')).toBe(false);
    expect(isBaseError('ignhd', 'plan_ign')).toBe(true);
    expect(isBaseError('ignhd')).toBe(true); // style introuvable
    expect(isBaseError('ignhd', 'ov-pentes')).toBe(false);
    expect(isBaseError('monde', 'terrainDem')).toBe(false);
  });

  it('autres fonds : plans du monde partout, fonds historiques IGN en France seulement', () => {
    expect(resolveBase('clair', 46.02, 7.75)).toBe('clair');
    expect(resolveBase('classique', 45.9, 6.9)).toBe('classique');
    expect(resolveBase('etatmajor', 45.9, 6.9)).toBe('etatmajor');
    expect(resolveBase('photo1950', 45.9, 6.9)).toBe('ortho1950');
    expect(resolveBase('etatmajor', 46.02, 7.75)).toBe('monde');   // Zermatt : pas d'état-major IGN
    expect(resolveBase('photo1950', 46.02, 7.75)).toBe('satellite');
    expect(choicesAt(45.9, 6.9).map((c) => c.id)).toEqual(['plan', 'planhd', 'photo', 'clair', 'classique', 'etatmajor', 'photo1950']);
    expect(choicesAt(46.02, 7.75).map((c) => c.id)).toEqual(['plan', 'photo', 'clair', 'classique']);
  });
});
