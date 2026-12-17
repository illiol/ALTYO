import type { PlannedSession } from '../types/altyo';

/** Version courte (30 min max) d'une séance, pour les jours de fatigue ou de mauvais temps. Calculée à l'affichage : rien n'est enregistré. */
export function planBOf(s: PlannedSession): { durationMin: number; text: string } {
  if (s.sessionType === 'renforcement') {
    const ex = (s.exercises ?? []).slice(0, 4).join(', ');
    return { durationMin: 20, text: `20 min : un seul tour du circuit${ex ? ` (${ex})` : ''}, sans charge supplémentaire.` };
  }
  const durationMin = Math.min(30, s.targetDurationMin);
  const hard = s.intensityZone === 'Z4' || s.intensityZone === 'Z5';
  return {
    durationMin,
    text: hard
      ? `${durationMin} min en Z2, facile, sans intensité. L’effort dur est reporté, pas rattrapé le lendemain.`
      : `${durationMin} min en Z1–Z2, à l’aise. Garder la régularité compte plus que la durée.`
  };
}
