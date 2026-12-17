import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProfileSummary } from '../components/ProfileSummary';
import type { AthleteProfile } from '../types/altyo';

const base = { fullName: 'Léa Martin', primarySport: 'running' } as AthleteProfile;

describe('ProfileSummary', () => {
  it('affiche les repères renseignés', () => {
    const h = renderToStaticMarkup(<ProfileSummary profile={{ ...base, maxHr: 188, vmaKmh: 16.5, ftpWatts: 260 }} />);
    expect(h).toContain('188 bpm');
    expect(h).toContain('16.5 km/h');
    expect(h).toContain('260 W');
    expect(h).not.toContain('à renseigner');
  });
  it('signale ce qui manque et ce que ça débloque, sans inventer de valeur', () => {
    const h = renderToStaticMarkup(<ProfileSummary profile={{ ...base, maxHr: 188 }} />);
    expect(h).toContain('VMA (allures cibles)');
    expect(h).toContain('FTP (puissances cibles vélo)');
    expect(h).not.toContain('FC max (zones');
    expect(h).not.toContain(' ans');
  });
  it('nom vide : libellé honnête', () => {
    expect(renderToStaticMarkup(<ProfileSummary profile={{ ...base, fullName: '  ' }} />)).toContain('Nom non renseigné');
  });
});
