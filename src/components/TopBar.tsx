import React from 'react';
import { Download } from 'lucide-react';
import type { StudioView } from '../types/chess';

interface TopBarProps {
  activeView: StudioView;
  onViewChange: (view: StudioView) => void;
  onDownloadZip: () => void;
  isExporting: boolean;
}

const NAV_ITEMS: Array<{ id: StudioView; label: string }> = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'extension', label: 'Extension Code' },
  { id: 'native-host', label: 'Native Host' },
  { id: 'shortcuts', label: 'Shortcuts' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onViewChange,
  onDownloadZip,
  isExporting,
}) => {
  return (
    <header className="h-14 shrink-0 bg-[#FFFFFF] border-b border-[#E4E7EC] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line Brand Wordmark */}
      <button
        type="button"
        onClick={() => onViewChange('simulator')}
        className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF]"
      >
        GambitLens
      </button>

      {/* Zone 2: 4 Clean Single-Line Navigation Links */}
      <nav aria-label="Studio navigation" className="flex items-center gap-6 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E40AF] ${
                active ? 'text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E40AF]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 Primary Action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onDownloadZip}
          disabled={isExporting}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF]"
        >
          <Download className="w-3.5 h-3.5" />
          {isExporting ? 'Packaging...' : 'Download ZIP'}
        </button>
      </div>
    </header>
  );
};
