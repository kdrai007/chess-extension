import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FlipVertical2,
  Pause,
  Play,
  RotateCcw,
  ScanSearch,
  Search,
  Star,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  BoardThemeId,
  EngineLine,
  ExtensionSettings,
  MoveRecord,
  PgnHeaders,
  SavedPosition,
  SidePanelTab,
} from '../types/chess';
import { formatEvalScore } from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { EvalBar } from './EvalBar';

interface SidePanelExtensionProps {
  activeTab: SidePanelTab;
  onTabChange: (tab: SidePanelTab) => void;
  fen: string;
  pgn: string;
  moves: MoveRecord[];
  plyIndex: number;
  headers: PgnHeaders;
  orientation: 'w' | 'b';
  sourceSite: string;
  detectorLabel: string;
  openingLabel: string;
  engineEnabled: boolean;
  isAnalyzing: boolean;
  engineLines: EngineLine[];
  uciLog: string[];
  settings: ExtensionSettings;
  library: SavedPosition[];
  onScanPage: () => void;
  onMove: (from: string, to: string, promotion?: string) => void;
  onPlayUciMove: (uci: string) => void;
  onJumpToPly: (ply: number) => void;
  onFlipBoard: () => void;
  onResetBoard: () => void;
  onToggleEngine: () => void;
  onUpdateHeaders: (next: Partial<PgnHeaders>) => void;
  onImportPgnOrFen: (raw: string) => { ok: boolean; error?: string };
  onCopyText: (text: string, label: string) => void;
  onDownloadPgn: (pgnText: string, filename: string) => void;
  onSavePosition: () => void;
  onLoadSavedPosition: (item: SavedPosition) => void;
  onToggleStarSaved: (id: string) => void;
  onUpdateSavedNote: (id: string, note: string) => void;
  onDeleteSaved: (id: string) => void;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onOpenNativeHostSetup: () => void;
}

export const SidePanelExtension: React.FC<SidePanelExtensionProps> = ({
  activeTab,
  onTabChange,
  fen,
  pgn,
  moves,
  plyIndex,
  headers,
  orientation,
  sourceSite,
  detectorLabel,
  openingLabel,
  engineEnabled,
  isAnalyzing,
  engineLines,
  uciLog,
  settings,
  library,
  onScanPage,
  onMove,
  onPlayUciMove,
  onJumpToPly,
  onFlipBoard,
  onResetBoard,
  onToggleEngine,
  onUpdateHeaders,
  onImportPgnOrFen,
  onCopyText,
  onDownloadPgn,
  onSavePosition,
  onLoadSavedPosition,
  onToggleStarSaved,
  onUpdateSavedNote,
  onDeleteSaved,
  onUpdateSettings,
  onOpenNativeHostSetup,
}) => {
  const [showUciConsole, setShowUciConsole] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'starred'>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const topLine = engineLines[0] ?? null;
  const lastMove = plyIndex > 0 ? moves[plyIndex - 1] : null;
  const isSaved = useMemo(() => library.some((item) => item.fen === fen), [library, fen]);

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!settings.showArrows || !engineEnabled) return [];
    return engineLines
      .slice(0, settings.multiPv)
      .map((line, index) => {
        const uci = line.pvUci[0];
        if (!uci || uci.length < 4) return null;
        return {
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          primary: index === 0,
        };
      })
      .filter((a): a is BoardArrow => a !== null);
  }, [engineLines, settings.showArrows, settings.multiPv, engineEnabled]);

  const filteredLibrary = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return library.filter((item) => {
      if (libraryFilter === 'starred' && !item.starred) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceSite.toLowerCase().includes(q) ||
        item.openingLabel.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [library, libraryQuery, libraryFilter]);

  const movePairs = useMemo(() => {
    const rows: Array<{
      moveNumber: number;
      white?: { record: MoveRecord; ply: number };
      black?: { record: MoveRecord; ply: number };
    }> = [];
    moves.forEach((m, idx) => {
      const ply = idx + 1;
      if (m.color === 'w') {
        rows.push({ moveNumber: m.moveNumber, white: { record: m, ply } });
      } else {
        const last = rows[rows.length - 1];
        if (last && !last.black && last.moveNumber === m.moveNumber) {
          last.black = { record: m, ply };
        } else {
          rows.push({ moveNumber: m.moveNumber, black: { record: m, ply } });
        }
      }
    });
    return rows;
  }, [moves]);

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onImportPgnOrFen(importDraft);
    if (!res.ok) {
      setImportError(res.error || 'Invalid FEN or PGN.');
    } else {
      setImportError(null);
      setImportDraft('');
      onTabChange('analyze');
    }
  };

  const handleExportAllLibrary = () => {
    if (library.length === 0) return;
    const combined = library.map((item) => item.pgn).join('\n\n\n');
    onDownloadPgn(combined, 'gambitlens-library.pgn');
  };

  return (
    <aside
      aria-label="Chrome Side Panel Extension"
      className="flex flex-col w-full lg:w-[420px] xl:w-[436px] shrink-0 bg-[#FFFFFF] border-t lg:border-t-0 lg:border-l border-[#E4E7EC] h-full overflow-hidden"
    >
      {/* Chrome Side Panel Header Strip */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E4E7EC] bg-[#FFFFFF]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-semibold text-[#0F172A] truncate">
              {settings.extensionName}
            </span>
            <span className="text-xs text-[#64748B]" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-[#64748B] truncate">Side Panel</span>
          </div>
          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
            {sourceSite} <span aria-hidden="true">·</span> {detectorLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={onScanPage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF]"
          title="Scan active webpage for chess position (Alt+Shift+S)"
        >
          <ScanSearch className="w-3.5 h-3.5" />
          Scan Page
        </button>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="px-4 py-2 border-b border-[#E4E7EC] bg-[#F8F9FB]">
        <div
          role="tablist"
          aria-label="Side panel sections"
          className="grid grid-cols-4 gap-1 p-1 bg-[#EAECEF] rounded-md"
        >
          {(
            [
              { id: 'analyze', label: 'Analyze' },
              { id: 'pgn', label: 'PGN' },
              { id: 'library', label: `Library (${library.length})` },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E40AF] ${
                  active
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'analyze' && (
          <div className="p-4 space-y-4">
            {/* Opening & Turn Quiet Metadata */}
            <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
              <span className="font-medium text-[#0F172A] truncate">{openingLabel}</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                {fen.split(' ')[1] === 'w' ? 'White to move' : 'Black to move'} · Ply {plyIndex}/
                {moves.length}
              </span>
            </div>

            {/* EvalBar + Interactive ChessBoard */}
            <div className="flex gap-2.5 items-stretch">
              <EvalBar
                scoreCp={topLine?.scoreCp ?? null}
                mateIn={topLine?.mateIn ?? null}
                orientation={orientation}
                isAnalyzing={isAnalyzing}
              />
              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={fen}
                  orientation={orientation}
                  theme={settings.boardTheme}
                  lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
                  arrows={arrows}
                  interactive
                  onMove={onMove}
                />
              </div>
            </div>

            {/* Compact Playback & Board Toolbar */}
            <div className="flex items-center justify-between gap-1 py-1.5 px-2 bg-[#F8F9FB] border border-[#E4E7EC] rounded-md">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onJumpToPly(0)}
                  disabled={plyIndex === 0}
                  aria-label="First position"
                  title="First move (Home)"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToPly(Math.max(0, plyIndex - 1))}
                  disabled={plyIndex === 0}
                  aria-label="Previous move"
                  title="Previous move (Left Arrow)"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToPly(Math.min(moves.length, plyIndex + 1))}
                  disabled={plyIndex >= moves.length}
                  aria-label="Next move"
                  title="Next move (Right Arrow)"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToPly(moves.length)}
                  disabled={plyIndex >= moves.length}
                  aria-label="Latest move"
                  title="Last move (End)"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onFlipBoard}
                  aria-label="Flip board"
                  title="Flip board (Alt+Shift+F)"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] transition-colors cursor-pointer"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onSavePosition}
                  aria-label="Save position locally"
                  title="Save position to local library"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    isSaved
                      ? 'text-[#15803D] bg-[#ECFDF3] hover:bg-[#DCFCE7]'
                      : 'text-[#334155] hover:bg-[#EAECEF]'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-3.5 h-3.5" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                  {isSaved ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={onResetBoard}
                  aria-label="Reset board"
                  title="Reset to starting position"
                  className="p-1.5 rounded text-[#334155] hover:bg-[#EAECEF] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Stockfish UCI Engine Analysis Section */}
            <div className="border-t border-[#E4E7EC] pt-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Stockfish UCI Analysis
                  </h3>
                  <p className="font-mono text-[11px] text-[#64748B] tabular-nums truncate">
                    {engineEnabled
                      ? `Depth ${topLine?.depth ?? 0}/${settings.depth} · ${settings.multiPv} PV · ${
                          topLine?.nps ? `${(topLine.nps / 1000).toFixed(1)}k nps` : 'Searching'
                        }`
                      : 'Engine paused'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onToggleEngine}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    engineEnabled
                      ? 'border-[#D8DEE6] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8F9FB]'
                      : 'border-[#1E40AF] bg-[#1E40AF] text-white hover:bg-[#1D3A9A]'
                  }`}
                  title="Toggle Stockfish evaluation (Alt+Shift+E)"
                >
                  {engineEnabled ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Analyze
                    </>
                  )}
                </button>
              </div>

              {/* Multi-PV Candidate Lines */}
              <div className="divide-y divide-[#EEF0F4] border border-[#E4E7EC] rounded-md bg-[#FFFFFF]">
                {engineLines.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-[#64748B]">
                    {engineEnabled
                      ? 'Evaluating legal candidate lines...'
                      : 'Press Analyze or Alt+Shift+E to compute principal variations.'}
                  </div>
                ) : (
                  engineLines.slice(0, settings.multiPv).map((line) => {
                    const scoreStr = formatEvalScore(line.scoreCp, line.mateIn);
                    const isPositive =
                      line.mateIn !== null ? line.mateIn > 0 : (line.scoreCp ?? 0) >= 0;
                    const firstUci = line.pvUci[0];

                    return (
                      <button
                        key={line.multipv}
                        type="button"
                        onClick={() => firstUci && onPlayUciMove(firstUci)}
                        title="Click to play this move on the board"
                        className="w-full flex items-baseline gap-2.5 px-3 py-2 text-left hover:bg-[#F8F9FB] transition-colors cursor-pointer"
                      >
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums w-12 shrink-0 ${
                            isPositive ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {scoreStr}
                        </span>
                        <span className="font-mono text-xs text-[#0F172A] truncate flex-1">
                          {line.pvSan.length > 0 ? line.pvSan.join(' ') : line.pvUci.join(' ')}
                        </span>
                        <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums shrink-0">
                          d{line.depth}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Move List Strip */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#0F172A]">Move Transcript</span>
                  <button
                    type="button"
                    onClick={() => onCopyText(pgn, 'PGN')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy PGN
                  </button>
                </div>

                <div className="max-h-28 overflow-y-auto border border-[#E4E7EC] rounded-md bg-[#F8F9FB] p-2 font-mono text-xs tabular-nums">
                  {movePairs.length === 0 ? (
                    <span className="text-[#64748B] font-sans text-xs">
                      No moves recorded yet. Play a move on the board or scan a game page.
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-x-2 gap-y-1">
                      {movePairs.map((pair) => (
                        <span key={`${pair.moveNumber}-${pair.white?.ply ?? pair.black?.ply}`} className="inline-flex items-center gap-1">
                          <span className="text-[#94A3B8] select-none">{pair.moveNumber}.</span>
                          {pair.white ? (
                            <button
                              type="button"
                              onClick={() => onJumpToPly(pair.white!.ply)}
                              className={`px-1 rounded transition-colors cursor-pointer ${
                                plyIndex === pair.white.ply
                                  ? 'bg-[#1E40AF] text-white font-medium'
                                  : 'text-[#0F172A] hover:bg-[#E4E7EC]'
                              }`}
                            >
                              {pair.white.record.san}
                            </button>
                          ) : (
                            <span className="text-[#94A3B8]">...</span>
                          )}
                          {pair.black && (
                            <button
                              type="button"
                              onClick={() => onJumpToPly(pair.black!.ply)}
                              className={`px-1 rounded transition-colors cursor-pointer ${
                                plyIndex === pair.black.ply
                                  ? 'bg-[#1E40AF] text-white font-medium'
                                  : 'text-[#0F172A] hover:bg-[#E4E7EC]'
                              }`}
                            >
                              {pair.black.record.san}
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Collapsible UCI Stream Inspector */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowUciConsole((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  UCI Protocol Stream
                  {showUciConsole ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showUciConsole && (
                  <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[#E4E7EC] bg-[#0F172A] text-[#E2E8F0] p-2.5 font-mono text-[10px] leading-relaxed space-y-0.5">
                    {uciLog.slice(-14).map((entry, idx) => (
                      <div
                        key={idx}
                        className={
                          entry.startsWith('>') ? 'text-[#93C5FD]' : 'text-[#CBD5E1]'
                        }
                      >
                        {entry}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'pgn' && (
          <div className="p-4 space-y-5">
            {/* PGN Header Fields */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0F172A]">PGN Game Headers</h3>
                <span className="text-[11px] text-[#64748B]">Auto-synced to export</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['Event', headers.Event],
                    ['Site', headers.Site],
                    ['White', headers.White],
                    ['Black', headers.Black],
                    ['Date', headers.Date],
                    ['Result', headers.Result],
                  ] as const
                ).map(([field, val]) => (
                  <label key={field} className="block space-y-1">
                    <span className="block text-[11px] font-medium text-[#64748B]">{field}</span>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => onUpdateHeaders({ [field]: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Generated PGN Output */}
            <div className="space-y-2 border-t border-[#E4E7EC] pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">Generated PGN</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onCopyText(pgn, 'PGN')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F172A] bg-[#F8F9FB] hover:bg-[#EAECEF] border border-[#E4E7EC] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDownloadPgn(
                        pgn,
                        `${headers.Event.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'game'}.pgn`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Export .pgn
                  </button>
                </div>
              </div>
              <textarea
                readOnly
                rows={7}
                value={pgn}
                className="w-full p-2.5 font-mono text-[11px] leading-relaxed text-[#0F172A] bg-[#F8F9FB] border border-[#E4E7EC] rounded-md resize-none focus:outline-none"
              />
            </div>

            {/* Active FEN Readout */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">Current Position FEN</span>
                <button
                  type="button"
                  onClick={() => onCopyText(fen, 'FEN')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy FEN
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={fen}
                className="w-full px-2.5 py-1.5 font-mono text-[11px] text-[#334155] bg-[#F8F9FB] border border-[#E4E7EC] rounded-md"
              />
            </div>

            {/* Import PGN / FEN Form */}
            <form onSubmit={handleImportSubmit} className="space-y-2 border-t border-[#E4E7EC] pt-4">
              <label htmlFor="pgn-import-box" className="block text-xs font-semibold text-[#0F172A]">
                Load External PGN or FEN
              </label>
              <textarea
                id="pgn-import-box"
                rows={4}
                value={importDraft}
                onChange={(e) => {
                  setImportDraft(e.target.value);
                  if (importError) setImportError(null);
                }}
                placeholder="Paste a FEN string or PGN movetext (e.g. 1. e4 e5 2. Nf3 Nc6)..."
                className="w-full p-2.5 font-mono text-[11px] text-[#0F172A] bg-[#FFFFFF] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
              />
              {importError && (
                <p className="text-xs text-[#B91C1C]" role="alert">
                  {importError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-2 px-3 text-xs font-medium text-[#0F172A] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-md transition-colors cursor-pointer"
              >
                Load Position onto Board
              </button>
            </form>
          </div>
        )}

        {activeTab === 'library' && (
          <div className="p-4 space-y-4">
            {/* Search & Filter Row */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Search saved PGNs, openings, notes..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex p-0.5 bg-[#EAECEF] rounded-md">
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      libraryFilter === 'all'
                        ? 'bg-[#FFFFFF] text-[#0F172A]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    All ({library.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('starred')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      libraryFilter === 'starred'
                        ? 'bg-[#FFFFFF] text-[#0F172A]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Starred ({library.filter((i) => i.starred).length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportAllLibrary}
                  disabled={library.length === 0}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline disabled:opacity-40 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export All
                </button>
              </div>
            </div>

            {/* Saved Items List */}
            {filteredLibrary.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-[#D8DEE6] rounded-md space-y-2.5">
                <p className="text-sm font-medium text-[#0F172A]">
                  {library.length === 0 ? 'No saved positions yet' : 'No matching positions'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {library.length === 0
                    ? 'Scan any webpage board and save it locally to build your study collection.'
                    : 'Try clearing your search term or switching the filter to All.'}
                </p>
                {library.length === 0 && (
                  <button
                    type="button"
                    onClick={onScanPage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-md cursor-pointer"
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    Scan Active Page
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E7EC] border-t border-b border-[#E4E7EC]">
                {filteredLibrary.map((item) => {
                  const isEditing = editingNoteId === item.id;
                  return (
                    <div key={item.id} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onLoadSavedPosition(item)}
                            className="text-left text-xs font-semibold text-[#0F172A] hover:text-[#1E40AF] transition-colors truncate block max-w-full cursor-pointer"
                          >
                            {item.title}
                          </button>
                          <p className="text-[11px] text-[#64748B] font-mono tabular-nums mt-0.5 truncate">
                            {item.sourceSite} · {item.evalSummary} · {item.moves.length} plies
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleStarSaved(item.id)}
                            aria-label={item.starred ? 'Unstar position' : 'Star position'}
                            className={`p-1 rounded hover:bg-[#F1F3F6] cursor-pointer ${
                              item.starred ? 'text-[#B45309]' : 'text-[#94A3B8]'
                            }`}
                          >
                            <Star
                              className="w-3.5 h-3.5"
                              fill={item.starred ? 'currentColor' : 'none'}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSaved(item.id)}
                            aria-label="Delete saved position"
                            className="p-1 rounded text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-1.5">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            className="w-full p-2 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#1E40AF] rounded focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateSavedNote(item.id, noteDraft);
                                setEditingNoteId(null);
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium text-white bg-[#1E40AF] rounded cursor-pointer"
                            >
                              Save Note
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-2 py-1 text-[11px] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {item.notes || 'No study notes added.'}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] font-medium text-[#64748B]">
                        <button
                          type="button"
                          onClick={() => onLoadSavedPosition(item)}
                          className="text-[#1E40AF] hover:underline cursor-pointer"
                        >
                          Load Board
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(item.id);
                            setNoteDraft(item.notes);
                          }}
                          className="hover:text-[#0F172A] cursor-pointer"
                        >
                          Edit Note
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopyText(item.pgn, 'PGN')}
                          className="hover:text-[#0F172A] cursor-pointer"
                        >
                          Copy PGN
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-[#64748B]">
              Stored locally in browser storage (maps to <code className="font-mono">chrome.storage.local</code> in the exported extension).
            </p>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="p-4 space-y-5">
            {/* Engine Parameters */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Stockfish Engine Parameters
              </h3>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#475569]">Search Depth</span>
                  <span className="font-mono font-medium tabular-nums text-[#0F172A]">
                    Depth {settings.depth}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={24}
                  step={2}
                  value={settings.depth}
                  onChange={(e) => onUpdateSettings({ depth: Number(e.target.value) })}
                  className="w-full accent-[#1E40AF] cursor-pointer"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs text-[#475569]">Candidate Lines (MultiPV)</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onUpdateSettings({ multiPv: n })}
                      className={`py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        settings.multiPv === n
                          ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                          : 'border-[#D8DEE6] bg-[#FFFFFF] text-[#334155] hover:bg-[#F8F9FB]'
                      }`}
                    >
                      {n} {n === 1 ? 'Line' : 'Lines'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="block text-xs text-[#475569]">Native Threads</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={settings.threads}
                    onChange={(e) =>
                      onUpdateSettings({ threads: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-2.5 py-1.5 font-mono text-xs tabular-nums border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="block text-xs text-[#475569]">Hash Table (MB)</span>
                  <input
                    type="number"
                    min={16}
                    max={4096}
                    step={64}
                    value={settings.hashMb}
                    onChange={(e) =>
                      onUpdateSettings({ hashMb: Math.max(16, Number(e.target.value) || 64) })
                    }
                    className="w-full px-2.5 py-1.5 font-mono text-xs tabular-nums border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                  />
                </label>
              </div>
            </div>

            {/* Native Messaging Host Target */}
            <div className="space-y-2.5 border-t border-[#E4E7EC] pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0F172A]">Native Stockfish Host</h3>
                <button
                  type="button"
                  onClick={onOpenNativeHostSetup}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline cursor-pointer"
                >
                  Configure Host
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <label className="block space-y-1">
                <span className="block text-[11px] text-[#64748B]">Native Host Identifier</span>
                <input
                  type="text"
                  value={settings.hostName}
                  onChange={(e) => onUpdateSettings({ hostName: e.target.value })}
                  className="w-full px-2.5 py-1.5 font-mono text-xs border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[11px] text-[#64748B]">Local Stockfish Binary Path</span>
                <input
                  type="text"
                  value={settings.stockfishPath}
                  onChange={(e) => onUpdateSettings({ stockfishPath: e.target.value })}
                  className="w-full px-2.5 py-1.5 font-mono text-xs border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
                />
              </label>
            </div>

            {/* Board Theme & Behavior Toggles */}
            <div className="space-y-3 border-t border-[#E4E7EC] pt-4">
              <h3 className="text-xs font-semibold text-[#0F172A]">Board & Scanner Preferences</h3>

              <div className="space-y-1.5">
                <span className="block text-xs text-[#475569]">Board Palette</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'sage', label: 'Studio Sage' },
                      { id: 'walnut', label: 'Warm Walnut' },
                      { id: 'slate', label: 'Cool Slate' },
                    ] as Array<{ id: BoardThemeId; label: string }>
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => onUpdateSettings({ boardTheme: option.id })}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        settings.boardTheme === option.id
                          ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                          : 'border-[#D8DEE6] bg-[#FFFFFF] text-[#334155] hover:bg-[#F8F9FB]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  {
                    key: 'showArrows',
                    label: 'Show best-move arrows',
                    desc: 'Draw primary and secondary UCI candidate arrows on the board',
                  },
                  {
                    key: 'autoScan',
                    label: 'Auto-scan on tab change',
                    desc: 'Capture webpage chess positions automatically when switching tabs',
                  },
                  {
                    key: 'soundEnabled',
                    label: 'Move & scan sound effects',
                    desc: 'Play subtle synthesized wood-tap tones on moves and scans',
                  },
                ] as const
              ).map((toggle) => {
                const checked = settings[toggle.key];
                return (
                  <label
                    key={toggle.key}
                    className="flex items-start justify-between gap-3 py-1 cursor-pointer"
                  >
                    <div>
                      <span className="block text-xs font-medium text-[#0F172A]">
                        {toggle.label}
                      </span>
                      <span className="block text-[11px] text-[#64748B]">{toggle.desc}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => onUpdateSettings({ [toggle.key]: e.target.checked })}
                      className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#1E40AF] cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
