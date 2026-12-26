// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { QuickWellness } from '../components/QuickWellness';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('Journal du jour en trois touches', () => {
  it('n’enregistre qu’une fois les trois réponses données, avec les valeurs de l’échelle complète', async () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    const onSave = vi.fn();
    await act(async () => { createRoot(el).render(<QuickWellness onSave={onSave} onMore={() => {}} />); });
    const btn = (t: string, nth = 0) => Array.from(el.querySelectorAll('button')).filter((b) => b.textContent === t)[nth] as HTMLButtonElement;
    await act(async () => { btn('Préciser').click(); });
    const save = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Enregistrer')) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await act(async () => { btn('Fatigué').click(); btn('4 à 6 h').click(); });
    expect(save.disabled).toBe(true); // courbatures pas encore choisies
    await act(async () => { btn('Fortes').click(); });
    await act(async () => { save.click(); });
    // Fatigué = 7 (prudence, sous 8), 4 à 6 h = 5 h (prudence, au-dessus de 4 h), Fortes = 4 (prudence)
    expect(onSave).toHaveBeenCalledWith({ fatigueScore: 7, sleepHours: 5, soreness: 4 });
  });

  it('une seule touche suffit ; « Fatigué » compte comme fatigué (prudence)', async () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    const onSave = vi.fn();
    await act(async () => { createRoot(el).render(<QuickWellness onSave={onSave} onMore={() => {}} />); });
    await act(async () => { Array.from(el.querySelectorAll('button')).find((b) => b.textContent === 'Fatigué')!.click(); });
    expect(onSave).toHaveBeenCalledWith({ fatigueScore: 7 });
  });
});
