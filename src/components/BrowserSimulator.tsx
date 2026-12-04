import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FlipVertical2,
  Globe,
  Play,
  ScanSearch,
} from 'lucide-react';
import type { ContextMenuState, WebpageFixture } from '../types/chess';
import { buildMovesFromSan, formatPgn, parsePgnOrFen } from '../utils/chessHelpers';
import { ChessPieceSvg, type PieceCode } from '../utils/chessPieces';

interface BrowserSimulatorProps {
  fixtures: WebpageFixture[];
  activeFixtureId: string;
  onSelectFixture: (id: string) => void;
  pageContainerRef: React.RefObject<HTMLDivElement | null>;
  scanHighlightNonce: number;
  onScanPage: (selectedText?: string) => void;
  onExtractPgnToClipboard: () => void;
  onToggleEngine: () => void;
  onFlipSidePanelBoard: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const SANDBOX_PRESETS = [
  {
    label: 'Italian Middlegame',
    value: 'r1bqk2r/ppp2ppp/2n2n2/2bpp3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 2 6',
  },
  {
    label: 'Lucena Endgame',
    value: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
  },
  {
    label: 'Immortal PGN Snippet',
    value:
      '1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5',
  },
];

interface FixtureBoardProps {
  fen: string;
  adapter: 'lichess' | 'chesscom' | 'article' | 'sandbox';
  orientation: 'w' | 'b';
  initialFen: string;
  highlightActive: boolean;
  highlightNonce: number;
}

const SimulatedWebBoard: React.FC<FixtureBoardProps> = ({
  fen,
  adapter,
  orientation,
  initialFen,
  highlightActive,
  highlightNonce,
}) => {
  const { matrix, turn } = useMemo(() => {
    const c = new Chess();
    try {
      c.load(fen);
    } catch {
      // default startpos
    }
    return { matrix: c.board(), turn: c.turn() };
  }, [fen]);

  const rows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const lightColor =
    adapter === 'chesscom' ? '#EEEED2' : adapter === 'lichess' ? '#F0D9B5' : '#F3F4F6';
  const darkColor =
    adapter === 'chesscom' ? '#769656' : adapter === 'lichess' ? '#B58863' : '#CBD5E1';

  return (
    <div
      data-chess-board={adapter}
      data-orientation={orientation}
      data-turn={turn}
      data-initial-fen={initialFen}
      className="relative aspect-square w-full max-w-[380px] rounded overflow-hidden border border-[#CBD5E1] select-none"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {rows.map((r) =>
          cols.map((c) => {
            const sq = `${FILES[c]}${RANKS[r]}`;
            const piece = matrix[r][c];
            const code = piece ? (`${piece.color}${piece.type.toUpperCase()}` as PieceCode) : null;
            const isLight = (r + c) % 2 === 0;
            const chessComSquareClass = `square-${c + 1}${8 - r}`;
            const chessComPieceClass = piece ? `${piece.color}${piece.type}` : '';

            return (
              <div
                key={sq}
                data-square={sq}
                data-piece={code || undefined}
                style={{ backgroundColor: isLight ? lightColor : darkColor }}
                className="relative flex items-center justify-center"
              >
                {code && (
                  <div
                    className={`w-[86%] h-[86%] ${
                      adapter === 'chesscom' ? `piece ${chessComPieceClass} ${chessComSquareClass}` : ''
                    }`}
                  >
                    <ChessPieceSvg piece={code} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {highlightActive && (
        <div
          key={highlightNonce}
          className="absolute inset-0 pointer-events-none border-[3px] border-[#1E40AF] bg-[#1E40AF]/10 animate-scan-ring"
        />
      )}
    </div>
  );
};

export const BrowserSimulator: React.FC<BrowserSimulatorProps> = ({
  fixtures,
  activeFixtureId,
  onSelectFixture,
  pageContainerRef,
  scanHighlightNonce,
  onScanPage,
  onExtractPgnToClipboard,
  onToggleEngine,
  onFlipSidePanelBoard,
}) => {
  const activeFixture = useMemo(
    () => fixtures.find((f) => f.id === activeFixtureId) ?? fixtures[0],
    [fixtures, activeFixtureId]
  );

  // Per-fixture current webpage move ply so user can step moves on the webpage before scanning
  const [fixturePlyMap, setFixturePlyMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const f of fixtures) {
      init[f.id] = f.movesSan.length;
    }
    return init;
  });

  const [sandboxInput, setSandboxInput] = useState(SANDBOX_PRESETS[0].value);
  const [highlightVisible, setHighlightVisible] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    hasSelection: false,
    selectedText: '',
    overBoard: false,
  });

  useEffect(() => {
    if (scanHighlightNonce === 0) return;
    setHighlightVisible(true);
    const timer = window.setTimeout(() => setHighlightVisible(false), 720);
    return () => window.clearTimeout(timer);
  }, [scanHighlightNonce]);

  useEffect(() => {
    const close = () =>
      setContextMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, []);

  const currentWebpagePly = fixturePlyMap[activeFixture.id] ?? activeFixture.movesSan.length;

  const computedFixtureState = useMemo(() => {
    if (activeFixture.adapterType === 'sandbox') {
      const parsed = parsePgnOrFen(sandboxInput);
      if (parsed.ok) {
        return {
          initialFen: parsed.initialFen,
          moves: parsed.moves,
          fen: parsed.finalFen,
          pgn: formatPgn(parsed.headers, parsed.initialFen, parsed.moves),
          valid: true,
        };
      }
      return {
        initialFen: activeFixture.initialFen,
        moves: [],
        fen: activeFixture.initialFen,
        pgn: '',
        valid: false,
      };
    }

    const activeSlice = activeFixture.movesSan.slice(0, currentWebpagePly);
    const { moves, finalFen } = buildMovesFromSan(activeFixture.initialFen, activeSlice);
    return {
      initialFen: activeFixture.initialFen,
      moves,
      fen: finalFen,
      pgn: formatPgn(activeFixture.headers, activeFixture.initialFen, moves),
      valid: true,
    };
  }, [activeFixture, currentWebpagePly, sandboxInput]);

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const target = e.target as HTMLElement | null;
    const overBoard = Boolean(target?.closest('[data-chess-board]'));
    const selection = window.getSelection()?.toString().trim() || '';

    const menuWidth = 256;
    const menuHeight = 205;
    const clampedX = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const clampedY = Math.min(e.clientY, window.innerHeight - menuHeight - 12);

    setContextMenu({
      visible: true,
      x: Math.max(12, clampedX),
      y: Math.max(12, clampedY),
      hasSelection: selection.length > 6,
      selectedText: selection,
      overBoard,
    });
  };

  return (
    <section
      aria-label="Simulated Chrome Browser"
      className="flex-1 min-w-0 flex flex-col bg-[#F8F9FB] h-full overflow-hidden"
    >
      {/* Simulated Chrome Tab Strip */}
      <div className="flex items-end gap-1 px-4 pt-2.5 bg-[#EAECEF] border-b border-[#DCE1E8] overflow-x-auto">
        {fixtures.map((fixture) => {
          const active = fixture.id === activeFixture.id;
          return (
            <button
              key={fixture.id}
              type="button"
              onClick={() => onSelectFixture(fixture.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-t-md border-t border-x transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#FFFFFF] text-[#0F172A] border-[#DCE1E8] -mb-px'
                  : 'bg-transparent text-[#64748B] border-transparent hover:bg-[#E1E5EB] hover:text-[#0F172A]'
              }`}
            >
              {fixture.tabTitle}
            </button>
          );
        })}
      </div>

      {/* Simulated Chrome Address Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#FFFFFF] border-b border-[#E4E7EC]">
        <div className="flex items-center gap-2 flex-1 min-w-0 px-3 py-1.5 bg-[#F4F6F9] border border-[#E4E7EC] rounded-md">
          <Globe className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <span className="font-mono text-xs text-[#334155] truncate">{activeFixture.url}</span>
        </div>

        <span className="hidden xl:inline text-xs text-[#64748B] whitespace-nowrap shrink-0">
          Right-click page for context menu · Alt+Shift+S to scan
        </span>
      </div>

      {/* Interactive Webpage Canvas */}
      <div
        ref={pageContainerRef}
        onContextMenu={handleContextMenu}
        className="flex-1 overflow-y-auto p-6 lg:p-8"
      >
        <div className="max-w-3xl mx-auto bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg p-6 space-y-6">
          {/* Page Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF0F4] pb-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs text-[#64748B]">
                {activeFixture.siteLabel} <span aria-hidden="true">·</span>{' '}
                <span data-chess-event>{activeFixture.headers.Event}</span>
              </p>
              <h1 className="font-display text-xl font-semibold text-[#0F172A] tracking-tight">
                {activeFixture.title}
              </h1>
              <p className="text-xs text-[#64748B]">{activeFixture.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => onScanPage()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E40AF] bg-[#EFF4FF] hover:bg-[#E0EAFF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              Scan This Board
            </button>
          </div>

          {/* Board + Webpage Sidebar Layout */}
          <div className="grid grid-cols-1 md:grid-cols-[minmax(260px,380px)_1fr] gap-6 items-start">
            <div className="space-y-2.5">
              {/* Black Player Row */}
              <div className="flex items-center justify-between text-xs">
                <span data-player-black className="font-medium text-[#0F172A]">
                  {activeFixture.headers.Black}
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">Black</span>
              </div>

              <SimulatedWebBoard
                fen={computedFixtureState.fen}
                adapter={activeFixture.adapterType}
                orientation={activeFixture.orientation}
                initialFen={computedFixtureState.initialFen}
                highlightActive={highlightVisible}
                highlightNonce={scanHighlightNonce}
              />

              {/* White Player Row */}
              <div className="flex items-center justify-between text-xs">
                <span data-player-white className="font-medium text-[#0F172A]">
                  {activeFixture.headers.White}
                </span>
                <span data-chess-result className="font-mono text-[11px] text-[#64748B]">
                  {activeFixture.headers.Result}
                </span>
              </div>
            </div>

            {/* Right Column: Site-specific Move List / Article / Sandbox Input */}
            <div className="space-y-4 min-w-0">
              {activeFixture.adapterType === 'sandbox' ? (
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      Live Webpage FEN / PGN Input
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Edit the board below, then press Alt+Shift+S or right-click to scan the DOM into the Side Panel.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {SANDBOX_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setSandboxInput(preset.value)}
                        className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={5}
                    value={sandboxInput}
                    onChange={(e) => setSandboxInput(e.target.value)}
                    className="w-full p-2.5 font-mono text-xs text-[#0F172A] bg-[#F8F9FB] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                    placeholder="Paste any FEN or PGN here..."
                  />

                  {!computedFixtureState.valid && (
                    <p className="text-xs text-[#B91C1C]">
                      Could not parse input as valid FEN or PGN. Showing last valid board.
                    </p>
                  )}

                  <div className="text-xs text-[#64748B] space-y-1">
                    <span className="font-medium text-[#0F172A] block">Active DOM FEN</span>
                    <code
                      data-fen-block
                      className="block p-2 font-mono text-[11px] bg-[#F8F9FB] border border-[#E4E7EC] rounded break-all text-[#334155]"
                    >
                      {computedFixtureState.fen}
                    </code>
                  </div>
                </div>
              ) : (
                <>
                  {activeFixture.articleExcerpt && (
                    <div className="space-y-1.5">
                      <h2 className="text-sm font-semibold text-[#0F172A]">Editorial Commentary</h2>
                      <p className="text-xs leading-relaxed text-[#475569]">
                        {activeFixture.articleExcerpt}
                      </p>
                    </div>
                  )}

                  {/* Interactive Webpage Move List (DOM nodes read by scanner!) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-[#0F172A]">
                        Webpage Move List ({currentWebpagePly}/{activeFixture.movesSan.length})
                      </h2>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setFixturePlyMap((prev) => ({
                              ...prev,
                              [activeFixture.id]: Math.max(0, currentWebpagePly - 1),
                            }))
                          }
                          disabled={currentWebpagePly === 0}
                          aria-label="Step webpage board backward"
                          className="p-1 rounded border border-[#E4E7EC] text-[#334155] hover:bg-[#F1F3F6] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFixturePlyMap((prev) => ({
                              ...prev,
                              [activeFixture.id]: Math.min(
                                activeFixture.movesSan.length,
                                currentWebpagePly + 1
                              ),
                            }))
                          }
                          disabled={currentWebpagePly >= activeFixture.movesSan.length}
                          aria-label="Step webpage board forward"
                          className="p-1 rounded border border-[#E4E7EC] text-[#334155] hover:bg-[#F1F3F6] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div
                      data-move-list
                      className="max-h-44 overflow-y-auto p-2.5 bg-[#F8F9FB] border border-[#E4E7EC] rounded-md font-mono text-xs tabular-nums flex flex-wrap gap-x-2 gap-y-1"
                    >
                      {activeFixture.movesSan.map((san, idx) => {
                        const ply = idx + 1;
                        const included = ply <= currentWebpagePly;
                        const isWhiteMove = idx % 2 === 0;
                        const moveNum = Math.floor(idx / 2) + 1;

                        return (
                          <span key={`${ply}-${san}`} className="inline-flex items-center gap-1">
                            {isWhiteMove && (
                              <span className="text-[#94A3B8] select-none">{moveNum}.</span>
                            )}
                            <button
                              type="button"
                              data-move-san={included ? san : undefined}
                              onClick={() =>
                                setFixturePlyMap((prev) => ({
                                  ...prev,
                                  [activeFixture.id]: ply,
                                }))
                              }
                              className={`px-1 rounded transition-colors cursor-pointer ${
                                ply === currentWebpagePly
                                  ? 'bg-[#0F172A] text-white font-medium'
                                  : included
                                    ? 'text-[#0F172A] hover:bg-[#E4E7EC]'
                                    : 'text-[#94A3B8] hover:text-[#334155]'
                              }`}
                            >
                              {san}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selectable FEN / PGN Block */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#64748B]">
                      Embedded Page FEN (select text and right-click to test selection scanner)
                    </span>
                    <code
                      data-fen-block
                      className="block p-2 font-mono text-[11px] bg-[#F8F9FB] border border-[#E4E7EC] rounded break-all text-[#334155] select-text"
                    >
                      {computedFixtureState.fen}
                    </code>
                  </div>

                  {activeFixture.adapterType === 'article' && (
                    <pre
                      data-pgn-block
                      className="p-2.5 font-mono text-[11px] bg-[#F8F9FB] border border-[#E4E7EC] rounded overflow-x-auto text-[#334155] whitespace-pre-wrap select-text"
                    >
                      {computedFixtureState.pgn}
                    </pre>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Simulated Chrome Right-Click Context Menu */}
      {contextMenu.visible && (
        <div
          role="menu"
          aria-label="GambitLens context menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-64 bg-[#FFFFFF] border border-[#D8DEE6] rounded-lg shadow-lg py-1.5 text-xs text-[#0F172A]"
        >
          <div className="px-3 py-1 text-[11px] font-medium text-[#64748B] border-b border-[#EEF0F4] mb-1">
            GambitLens {contextMenu.overBoard ? '· Board Detected' : '· Page Actions'}
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu((prev) => ({ ...prev, visible: false }));
              onScanPage();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#EFF4FF] hover:text-[#1E40AF] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ScanSearch className="w-3.5 h-3.5" />
              Scan Position to Side Panel
            </span>
            <span className="font-mono text-[10px] text-[#94A3B8]">Alt+Shift+S</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu((prev) => ({ ...prev, visible: false }));
              onExtractPgnToClipboard();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#EFF4FF] hover:text-[#1E40AF] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Copy className="w-3.5 h-3.5" />
              Extract Page PGN to Clipboard
            </span>
          </button>

          {contextMenu.hasSelection && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const text = contextMenu.selectedText;
                setContextMenu((prev) => ({ ...prev, visible: false }));
                onScanPage(text);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#EFF4FF] hover:text-[#1E40AF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <ScanSearch className="w-3.5 h-3.5" />
                Analyze Selected FEN / PGN
              </span>
            </button>
          )}

          <div className="my-1 border-t border-[#EEF0F4]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu((prev) => ({ ...prev, visible: false }));
              onToggleEngine();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#F8F9FB] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Play className="w-3.5 h-3.5" />
              Toggle Stockfish Engine
            </span>
            <span className="font-mono text-[10px] text-[#94A3B8]">Alt+Shift+E</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu((prev) => ({ ...prev, visible: false }));
              onFlipSidePanelBoard();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#F8F9FB] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <FlipVertical2 className="w-3.5 h-3.5" />
              Flip Side Panel Board
            </span>
            <span className="font-mono text-[10px] text-[#94A3B8]">Alt+Shift+F</span>
          </button>
        </div>
      )}
    </section>
  );
};
