import React from 'react';
import { Activity, Calendar, Home, Map as MapIcon } from 'lucide-react';
import type { NavTab } from '../types/altyo';
import { currentTemplate } from '../lib/theme';

// Icônes « Crête » des templates (dessin original ALTYO) : trait, repère coloré, repère plein ou non
const CRETE: Record<string, [string, string, boolean]> = {
  accueil: ['M2 20l5.500-7 3.500 3.500L15.500 9 22 20', 'M7.500 3.500a2.700 2.700 0 1 0 .01 0z', true],
  plan: ['M3 20.500h4.500V16H12v-4.500h4.500V7H21', 'M16.500 7V2.500l-4 1.600 4 1.500', false],
  activites: ['M5 3.500h12.500a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5zM5 8H3M5 12H3M5 16H3', 'M8.300 14.800l2.600-4.600 2 2.700 1.300-1.700 2 3.600', false],
  carte: ['M3.500 14.500c-2-5.500 1.500-10.500 6.500-11 4.500-.4 4.600 2.600 7.600 4s4.700 6 2.400 9.700-7.500 3.300-10.500 3-5.200-2.700-6-5.700zM7 13.800c-1.200-3.200.6-6.300 3.500-6.600s3.300 2 5 3.200 1.900 4.400-.7 5.700-6.800.9-7.800-2.300z', 'M8.900 13.900l2.400-3.900 2.500 3.900z', true]
};
function Icon({ tab, Std }: { tab: string; Std: React.ComponentType<React.SVGProps<SVGSVGElement>> }) {
  if (!currentTemplate()) return <Std className="w-5 h-5" aria-hidden="true" />;
  const [line, mark, solid] = CRETE[tab];
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={line} /><path d={mark} stroke="rgb(var(--sky-500))" fill={solid ? 'rgb(var(--sky-500))' : 'none'} strokeWidth={solid ? 0.4 : 1.8} />
    </svg>
  );
}

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onStartRecording: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onStartRecording
}: BottomNavProps) {
  const itemClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center py-1.5 min-h-[48px] rounded-xl transition ${
      active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
    }`;

  return (
    <nav
      aria-label="Navigation principale"
      data-bottom-nav
      className="fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-1 py-1 safe-bottom"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-[repeat(5,minmax(max-content,1fr))] items-center">
        {/* Le coach fait partie d'Aujourd'hui : son écran garde cet onglet actif */}
        <button type="button" onClick={() => onSelectTab('accueil')} aria-current={activeTab === 'accueil' || activeTab === 'forme' ? 'page' : undefined} className={itemClass(activeTab === 'accueil' || activeTab === 'forme')}>
          <Icon tab="accueil" Std={Home} />
          <span className="text-xs font-medium mt-0.5 whitespace-nowrap">Aujourd’hui</span>
        </button>

        <button type="button" onClick={() => onSelectTab('plan')} aria-current={activeTab === 'plan' ? 'page' : undefined} className={itemClass(activeTab === 'plan')}>
          <Icon tab="plan" Std={Calendar} />
          <span className="text-xs font-medium mt-0.5 whitespace-nowrap">Plan</span>
        </button>

        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={onStartRecording}
            aria-label="Enregistrer une sortie GPS"
            className="-mt-5 w-14 h-14 rounded-full bg-rose-600 border-2 border-white/90 text-white shadow-lg shadow-rose-600/30 flex items-center justify-center active:scale-95 transition"
          >
            <span className="w-5 h-5 rounded-full bg-white" aria-hidden="true" />
          </button>
          <span className="text-xs font-semibold mt-0.5 text-slate-200" aria-hidden="true">Enregistrer</span>
        </div>

        <button type="button" onClick={() => onSelectTab('activites')} aria-current={activeTab === 'activites' ? 'page' : undefined} className={itemClass(activeTab === 'activites')}>
          <Icon tab="activites" Std={Activity} />
          <span className="text-xs font-medium mt-0.5 whitespace-nowrap">Journal</span>
        </button>

        <button type="button" onClick={() => onSelectTab('carte')} aria-current={activeTab === 'carte' ? 'page' : undefined} className={itemClass(activeTab === 'carte')}>
          <Icon tab="carte" Std={MapIcon} />
          <span className="text-xs font-medium mt-0.5 whitespace-nowrap">Carte</span>
        </button>
      </div>
    </nav>
  );
}
