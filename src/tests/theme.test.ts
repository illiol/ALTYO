// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { applyTheme, getTheme, resolveTheme, setTheme } from '../lib/theme';

describe('thème', () => {
  beforeEach(() => { localStorage.clear(); document.head.innerHTML = '<meta name="theme-color" content="#0B1120">'; delete document.documentElement.dataset.theme; });
  it('sombre par défaut, valeur inconnue ignorée', () => {
    expect(getTheme()).toBe('tech');
    localStorage.setItem('altyo.theme', 'rose');
    expect(getTheme()).toBe('tech');
  });
  it('« auto » suit le téléphone', () => {
    expect(resolveTheme('auto', true)).toBe('clair');
    expect(resolveTheme('auto', false)).toBe('tech');
    expect(resolveTheme('clair', false)).toBe('clair');
  });
  it('setTheme conserve le choix et l’applique (attribut + barre du navigateur)', () => {
    setTheme('clair');
    expect(getTheme()).toBe('clair');
    expect(document.documentElement.dataset.theme).toBe('clair');
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#F1F5FA');
    applyTheme('tech');
    expect(document.documentElement.dataset.theme).toBe('tech');
  });
});
