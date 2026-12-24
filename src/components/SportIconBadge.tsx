import type { LucideIcon } from 'lucide-react';
import { Activity, Bike, Dumbbell, Footprints, HeartPulse, Medal, Mountain, MountainSnow, Snowflake, Waves } from 'lucide-react';
import type { SportId } from '../types/altyo';
import { getSportById } from '../data/sportsCatalog';

// Fond teinté et icône mélangée à la couleur du texte : lisible sur les thèmes clairs comme sur les sombres
const SPORT_ICON: Record<SportId, [LucideIcon, string]> = {
  running: [Footprints, '#F59E0B'], trail: [Mountain, '#34D399'], hiking: [MountainSnow, '#A3E635'],
  road_cycling: [Bike, '#60A5FA'], mtb: [Bike, '#FB923C'], gravel: [Bike, '#D6A35C'],
  swimming: [Waves, '#22D3EE'], triathlon: [Medal, '#C084FC'], ski_touring: [Snowflake, '#BAE6FD'], ski_nordic: [Snowflake, '#93C5FD'],
  strength: [Dumbbell, '#F472B6'], fitness: [HeartPulse, '#FB7185'], ppg: [Dumbbell, '#F9A8D4'], endurance_other: [Activity, '#94A3B8']
};

export function SportIconBadge({ sport, className = 'w-14 h-11' }: { sport: SportId; className?: string }) {
  const [Icon, color] = SPORT_ICON[sport] ?? SPORT_ICON.endurance_other;
  return (
    <span role="img" aria-label={getSportById(sport).label} className={`shrink-0 rounded-xl flex items-center justify-center ${className}`}
      style={{ background: `color-mix(in srgb, ${color} 24%, rgb(var(--slate-900)))`, color: `color-mix(in srgb, ${color} 62%, rgb(var(--slate-50)))` }}>
      <Icon className="w-6 h-6" aria-hidden="true" />
    </span>
  );
}
