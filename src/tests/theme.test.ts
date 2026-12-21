// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { applyTheme, getTheme, resolveTheme, setTheme, toggleSunMode } from '../lib/theme';

describe('thème', () => {
  beforeEach(() => { localStorage.clear(); document.head.innerHTML = '<meta name="theme-color" content="#0B1120">'; delete document.documentElement.dataset.theme; });
  it('sombre par défaut, valeur inconnue ignorée', () => {
    expect(getTheme()).toBe('tech');
    localStorage.setItem('altyo.theme', 'rose');
    expect(getTheme()).toBe('tech');
  });
  it('« auto » suit le téléphone', () => {
    expect(resolveTheme('auto', true)).toBe('jour');
    expect(resolveTheme('auto', false)).toBe('tech');
    expect(resolveTheme('meleze', false)).toBe('meleze');
  });
  it('setTheme conserve le choix et l’applique (attribut + barre du navigateur)', () => {
    setTheme('meleze');
    expect(getTheme()).toBe('meleze');
    expect(document.documentElement.dataset.theme).toBe('meleze');
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#16120E');
    applyTheme('tech');
    expect(document.documentElement.dataset.theme).toBe('tech');
  });
  it('un ancien thème retiré passe au plus proche, sans perdre le réglage', () => {
    for (const [old, now] of [['clair', 'jour'], ['glacier', 'jour'], ['foret', 'meleze'], ['papier', 'etatmajor'], ['nuitrouge', 'tech']]) {
      localStorage.setItem('altyo.theme', old);
      expect(getTheme()).toBe(now);
    }
  });
  it('plein soleil : bascule et retour au thème précédent', () => {
    setTheme('etatmajor');
    expect(toggleSunMode()).toBe('soleil');
    expect(document.documentElement.dataset.theme).toBe('soleil');
    expect(toggleSunMode()).toBe('etatmajor');
    expect(getTheme()).toBe('etatmajor');
  });
});
