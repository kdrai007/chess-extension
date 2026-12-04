import React from 'react';
import { Keyboard, MousePointerClick, Play } from 'lucide-react';

interface ShortcutsViewProps {
  onTestScan: () => void;
  onTestToggleEngine: () => void;
  onTestFlipBoard: () => void;
  onTestStepBack: () => void;
  onTestStepForward: () => void;
  onOpenSimulator: () => void;
}

export const ShortcutsView: React.FC<ShortcutsViewProps> = ({
  onTestScan,
  onTestToggleEngine,
  onTestFlipBoard,
  onTestStepBack,
  onTestStepForward,
  onOpenSimulator,
}) => {
  const commandRows = [
    {
      keys: 'Alt + Shift + S',
      command: 'scan-page',
      title: 'Scan Active Webpage Chess Position',
      detail: 'Injects content scanner into active tab, highlights detected board, extracts FEN & PGN.',
      action: onTestScan,
      actionLabel: 'Test Scan',
    },
    {
      keys: 'Alt + Shift + E',
      command: 'toggle-engine',
      title: 'Start / Pause Stockfish Analysis',
      detail: 'Sends UCI go/stop commands to the active engine stream without closing the Side Panel.',
      action: onTestToggleEngine,
      actionLabel: 'Toggle Engine',
    },
    {
      keys: 'Alt + Shift + F',
      command: 'flip-board',
      title: 'Flip Side Panel Board Orientation',
      detail: 'Rotates board perspective and evaluation bar between White and Black views.',
      action: onTestFlipBoard,
      actionLabel: 'Flip Board',
    },
    {
      keys: '← / →',
      command: 'sidepanel-scrub',
      title: 'Step Previous / Next Move',
      detail: 'Navigates backward or forward one ply through the captured PGN transcript.',
      action: onTestStepBack,
      actionLabel: 'Step Back',
    },
    {
      keys: 'Home / End',
      command: 'sidepanel-bounds',
      title: 'Jump to Start / Latest Position',
      detail: 'Jumps cleanly to ply 0 or the final move while keeping full game history intact.',
      action: onTestStepForward,
      actionLabel: 'Step Forward',
    },
  ];

  const contextMenuRows = [
    {
      item: 'Scan Chess Position to Side Panel',
      context: 'page, image, frame',
      behavior: 'Detects Lichess, Chess.com, or generic 8×8 DOM boards and opens the Side Panel.',
    },
    {
      item: 'Extract Webpage PGN to Side Panel',
      context: 'page',
      behavior: 'Captures full move transcript and headers into PGN format and copies cleanly.',
    },
    {
      item: 'Analyze Selected FEN / PGN',
      context: 'selection',
      behavior: 'Parses highlighted text on any blog or forum directly onto the Stockfish analysis board.',
    },
  ];

  return (
    <section
      aria-label="Keyboard Shortcuts and Context Menus"
      className="flex-1 min-w-0 overflow-y-auto bg-[#F8F9FB] p-6 lg:p-8"
    >
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-semibold text-[#0F172A]">
              Keyboard Shortcuts &amp; Context Menus
            </h1>
            <p className="text-sm text-[#64748B]">
              Every shortcut below works live inside this studio and maps directly to Chrome&apos;s <code className="font-mono text-xs text-[#0F172A]">chrome.commands</code> and <code className="font-mono text-xs text-[#0F172A]">chrome.contextMenus</code> APIs.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="px-3.5 py-2 text-xs font-medium text-[#1E40AF] bg-[#EFF4FF] hover:bg-[#E0EAFF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Back to Simulator
          </button>
        </div>

        {/* Keyboard Commands Table */}
        <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#1E40AF]" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              Global &amp; Panel Commands
            </h2>
          </div>

          <div className="divide-y divide-[#EEF0F4]">
            {commandRows.map((row) => (
              <div
                key={row.command}
                className="px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#0F172A]">{row.title}</span>
                    <span className="text-xs text-[#94A3B8]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">{row.command}</span>
                  </div>
                  <p className="text-xs text-[#64748B]">{row.detail}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <kbd className="px-2 py-1 font-mono text-[11px] font-medium text-[#0F172A] bg-[#F1F3F6] border border-[#D8DEE6] rounded">
                    {row.keys}
                  </kbd>
                  <button
                    type="button"
                    onClick={row.action}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF4FF] rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    {row.actionLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Context Menu Entries */}
        <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-[#1E40AF]" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              Right-Click Context Menu Actions
            </h2>
          </div>

          <div className="divide-y divide-[#EEF0F4]">
            {contextMenuRows.map((row) => (
              <div key={row.item} className="px-5 py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">{row.item}</span>
                  <span className="font-mono text-[11px] text-[#64748B]">{row.context}</span>
                </div>
                <p className="text-xs text-[#64748B]">{row.behavior}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
