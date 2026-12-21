import React from 'react';
import { Activity, Calendar, Home, Map as MapIcon } from 'lucide-react';
import type { NavTab } from '../types/altyo';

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
      className="fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-2 py-1 safe-bottom"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-5 gap-1 items-center">
        {/* Le coach fait partie d'Aujourd'hui : son écran garde cet onglet actif */}
        <button type="button" onClick={() => onSelectTab('accueil')} aria-current={activeTab === 'accueil' || activeTab === 'forme' ? 'page' : undefined} className={itemClass(activeTab === 'accueil' || activeTab === 'forme')}>
          <Home className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-medium mt-0.5 truncate max-w-full">Aujourd’hui</span>
        </button>

        <button type="button" onClick={() => onSelectTab('plan')} aria-current={activeTab === 'plan' ? 'page' : undefined} className={itemClass(activeTab === 'plan')}>
          <Calendar className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-medium mt-0.5 truncate max-w-full">Plan</span>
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
          <Activity className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-medium mt-0.5 truncate max-w-full">Journal</span>
        </button>

        <button type="button" onClick={() => onSelectTab('carte')} aria-current={activeTab === 'carte' ? 'page' : undefined} className={itemClass(activeTab === 'carte')}>
          <MapIcon className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-medium mt-0.5 truncate max-w-full">Carte</span>
        </button>
      </div>
    </nav>
  );
}
