import React from 'react';
import { Activity, Calendar, Home, Map as MapIcon, Play } from 'lucide-react';
import type { NavTab } from '../types/altyo';

interface BottomNavProps {
  activeTab: NavTab;
  pendingRecsCount: number;
  onSelectTab: (tab: NavTab) => void;
  onStartRecording: () => void;
}

export function BottomNav({
  activeTab,
  pendingRecsCount,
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
      className="fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-2 py-1 safe-bottom"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-5 gap-1 items-center">
        <button type="button" onClick={() => onSelectTab('accueil')} className={itemClass(activeTab === 'accueil')}>
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full">Accueil</span>
        </button>

        <button type="button" onClick={() => onSelectTab('plan')} className={itemClass(activeTab === 'plan')}>
          <Calendar className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full">Plan</span>
        </button>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={onStartRecording}
            aria-label="Enregistrer une sortie GPS"
            className="-mt-5 w-14 h-14 rounded-full bg-gradient-to-br from-sky-400 to-sky-600 text-slate-950 shadow-lg shadow-sky-500/25 flex items-center justify-center active:scale-95 transition"
          >
            <Play className="w-6 h-6 fill-current ml-0.5" />
          </button>
        </div>

        <button type="button" onClick={() => onSelectTab('activites')} className={itemClass(activeTab === 'activites')}>
          <Activity className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full">Activités</span>
        </button>

        <button type="button" onClick={() => onSelectTab('carte')} className={itemClass(activeTab === 'carte')}>
          <MapIcon className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full">Carte</span>
          {pendingRecsCount > 0 && (
            <span className="sr-only">{pendingRecsCount} recommandation(s) coach</span>
          )}
        </button>
      </div>
    </nav>
  );
}
