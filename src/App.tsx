import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type {
  ExtensionSettings,
  MoveRecord,
  PgnHeaders,
  SavedPosition,
  SidePanelTab,
  StudioView,
} from './types/chess';
import {
  DEFAULT_SETTINGS,
  WEBPAGE_FIXTURES,
  createSeedLibrary,
} from './data/webpageFixtures';
import {
  STANDARD_START_FEN,
  buildMovesFromSan,
  detectOpeningLabel,
  formatEvalScore,
  formatPgn,
  parsePgnOrFen,
  todayPgnDate,
} from './utils/chessHelpers';
import { playMoveSound } from './utils/sound';
import { scanDomContainerForChess } from './scanner/domScanner';
import { useStockfishEngine } from './engine/useStockfishEngine';
import { downloadExtensionZip } from './packager/zipExporter';
import { TopBar } from './components/TopBar';
import { BrowserSimulator } from './components/BrowserSimulator';
import { SidePanelExtension } from './components/SidePanelExtension';
import { ExtensionCodeView } from './components/ExtensionCodeView';
import { NativeHostView } from './components/NativeHostView';
import { ShortcutsView } from './components/ShortcutsView';

const SETTINGS_STORAGE_KEY = 'gambitlens_settings_v1';
const LIBRARY_STORAGE_KEY = 'gambitlens_library_v1';

function loadStoredSettings(): ExtensionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredLibrary(): SavedPosition[] {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return createSeedLibrary();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : createSeedLibrary();
  } catch {
    return createSeedLibrary();
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<StudioView>('simulator');
  const [sidePanelTab, setSidePanelTab] = useState<SidePanelTab>('analyze');
  const [activeFixtureId, setActiveFixtureId] = useState<string>(WEBPAGE_FIXTURES[0].id);

  // Persisted settings & library (localStorage mirrors chrome.storage.local)
  const [settings, setSettings] = useState<ExtensionSettings>(loadStoredSettings);
  const [library, setLibrary] = useState<SavedPosition[]>(loadStoredLibrary);

  // Initial active analysis state seeded from first fixture
  const initialBuilt = useMemo(() => {
    const first = WEBPAGE_FIXTURES[0];
    return buildMovesFromSan(first.initialFen, first.movesSan);
  }, []);

  const [initialFen, setInitialFen] = useState<string>(WEBPAGE_FIXTURES[0].initialFen);
  const [moves, setMoves] = useState<MoveRecord[]>(initialBuilt.moves);
  const [plyIndex, setPlyIndex] = useState<number>(initialBuilt.moves.length);
  const [headers, setHeaders] = useState<PgnHeaders>(WEBPAGE_FIXTURES[0].headers);
  const [orientation, setOrientation] = useState<'w' | 'b'>(WEBPAGE_FIXTURES[0].orientation);
  const [sourceSite, setSourceSite] = useState<string>(WEBPAGE_FIXTURES[0].siteLabel);
  const [detectorLabel, setDetectorLabel] = useState<string>('Lichess cg-board + Move List DOM');
  const [openingLabel, setOpeningLabel] = useState<string>(WEBPAGE_FIXTURES[0].openingLabel);
  const [engineEnabled, setEngineEnabled] = useState<boolean>(true);
  const [scanHighlightNonce, setScanHighlightNonce] = useState<number>(0);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // ignore quota errors
    }
  }, [library]);

  const activeFen = useMemo(() => {
    if (plyIndex === 0) return initialFen;
    return moves[plyIndex - 1]?.fenAfter ?? initialFen;
  }, [initialFen, moves, plyIndex]);

  const activePgn = useMemo(
    () => formatPgn(headers, initialFen, moves),
    [headers, initialFen, moves]
  );

  const engine = useStockfishEngine({
    fen: activeFen,
    depth: settings.depth,
    multiPv: settings.multiPv,
    threads: settings.threads,
    hashMb: settings.hashMb,
    enabled: engineEnabled,
  });

  const activeFixture = useMemo(
    () => WEBPAGE_FIXTURES.find((f) => f.id === activeFixtureId) ?? WEBPAGE_FIXTURES[0],
    [activeFixtureId]
  );

  const handleScanPage = useCallback(
    (selectedText?: string) => {
      // If user triggers scan from another view, switch to Simulator if DOM isn't mounted
      if (!pageContainerRef.current) {
        const built = buildMovesFromSan(activeFixture.initialFen, activeFixture.movesSan);
        setInitialFen(activeFixture.initialFen);
        setMoves(built.moves);
        setPlyIndex(built.moves.length);
        setHeaders(activeFixture.headers);
        setOrientation(activeFixture.orientation);
        setSourceSite(activeFixture.siteLabel);
        setDetectorLabel('Active Tab Snapshot');
        setOpeningLabel(activeFixture.openingLabel);
        setSidePanelTab('analyze');
        if (settings.soundEnabled) playMoveSound('scan');
        showToast(`Scanned ${activeFixture.siteLabel} · ${built.moves.length} plies`);
        return;
      }

      const result = scanDomContainerForChess(pageContainerRef.current, {
        url: activeFixture.url,
        siteLabel: activeFixture.siteLabel,
        pageTitle: activeFixture.title,
        selectedText,
      });

      if (!result) {
        showToast('No chessboard or FEN detected on the current page.');
        return;
      }

      setInitialFen(result.initialFen);
      setMoves(result.moves);
      setPlyIndex(result.moves.length);
      setHeaders(result.headers);
      setOrientation(result.orientation);
      setSourceSite(result.sourceSite);
      setDetectorLabel(result.detector);
      setOpeningLabel(result.openingLabel);
      setSidePanelTab('analyze');
      setScanHighlightNonce((n) => n + 1);
      if (settings.soundEnabled) playMoveSound('scan');
      showToast(
        result.moves.length > 0
          ? `Scanned ${result.sourceSite} · ${result.moves.length} plies`
          : `Scanned position from ${result.sourceSite}`
      );
    },
    [activeFixture, settings.soundEnabled, showToast]
  );

  // Auto-scan when switching tabs if enabled in Settings
  const handleSelectFixture = useCallback(
    (id: string) => {
      setActiveFixtureId(id);
      if (settings.autoScan) {
        window.setTimeout(() => {
          const targetFixture = WEBPAGE_FIXTURES.find((f) => f.id === id);
          if (!targetFixture || !pageContainerRef.current) return;
          const res = scanDomContainerForChess(pageContainerRef.current, {
            url: targetFixture.url,
            siteLabel: targetFixture.siteLabel,
            pageTitle: targetFixture.title,
          });
          if (res) {
            setInitialFen(res.initialFen);
            setMoves(res.moves);
            setPlyIndex(res.moves.length);
            setHeaders(res.headers);
            setOrientation(res.orientation);
            setSourceSite(res.sourceSite);
            setDetectorLabel(res.detector);
            setOpeningLabel(res.openingLabel);
            setScanHighlightNonce((n) => n + 1);
            if (settings.soundEnabled) playMoveSound('scan');
            showToast(`Auto-scanned ${res.sourceSite}`);
          }
        }, 60);
      }
    },
    [settings.autoScan, settings.soundEnabled, showToast]
  );

  const handleMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      const chess = new Chess();
      try {
        chess.load(activeFen);
        const moveNumber = chess.moveNumber();
        const color = chess.turn();
        const res = chess.move({ from, to, promotion });
        if (!res) return;

        const record: MoveRecord = {
          san: res.san,
          uci: `${res.from}${res.to}${res.promotion ?? ''}`,
          from: res.from,
          to: res.to,
          fenAfter: chess.fen(),
          color,
          moveNumber,
        };

        const truncated = moves.slice(0, plyIndex);
        const nextMoves = [...truncated, record];
        setMoves(nextMoves);
        setPlyIndex(nextMoves.length);
        setOpeningLabel(detectOpeningLabel(nextMoves.map((m) => m.san)));

        if (settings.soundEnabled) {
          if (chess.inCheck()) playMoveSound('check');
          else if (res.captured) playMoveSound('capture');
          else playMoveSound('move');
        }
      } catch {
        // ignore illegal move
      }
    },
    [activeFen, moves, plyIndex, settings.soundEnabled]
  );

  const handlePlayUciMove = useCallback(
    (uci: string) => {
      if (uci.length < 4) return;
      handleMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    },
    [handleMove]
  );

  const handleResetBoard = useCallback(() => {
    setInitialFen(STANDARD_START_FEN);
    setMoves([]);
    setPlyIndex(0);
    setHeaders({
      Event: 'Scratch Analysis',
      Site: 'GambitLens',
      Date: todayPgnDate(),
      White: 'White',
      Black: 'Black',
      Result: '*',
    });
    setSourceSite('local');
    setDetectorLabel('Manual Board');
    setOpeningLabel('Starting Position');
    showToast('Board reset to starting position');
  }, [showToast]);

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(`Copied ${label} to clipboard`))
        .catch(() => showToast(`Could not access clipboard for ${label}`));
    },
    [showToast]
  );

  const handleDownloadPgn = useCallback(
    (pgnText: string, filename: string) => {
      const blob = new Blob([pgnText], { type: 'application/x-chess-pgn;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${filename}`);
    },
    [showToast]
  );

  const handleExtractPgnToClipboard = useCallback(() => {
    if (!pageContainerRef.current) return;
    const res = scanDomContainerForChess(pageContainerRef.current, {
      url: activeFixture.url,
      siteLabel: activeFixture.siteLabel,
      pageTitle: activeFixture.title,
    });
    if (res) {
      setScanHighlightNonce((n) => n + 1);
      handleCopyText(res.pgn, 'Webpage PGN');
    } else {
      showToast('No chess position found to extract.');
    }
  }, [activeFixture, handleCopyText, showToast]);

  const handleImportPgnOrFen = useCallback(
    (raw: string) => {
      const parsed = parsePgnOrFen(raw);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      setInitialFen(parsed.initialFen);
      setMoves(parsed.moves);
      setPlyIndex(parsed.moves.length);
      setHeaders(parsed.headers);
      setSourceSite('manual import');
      setDetectorLabel('PGN / FEN Importer');
      setOpeningLabel(parsed.openingLabel);
      showToast('Loaded position onto board');
      return { ok: true };
    },
    [showToast]
  );

  const handleSavePosition = useCallback(() => {
    const topLine = engine.lines[0];
    const evalSummary = topLine
      ? formatEvalScore(topLine.scoreCp, topLine.mateIn)
      : '0.00';

    const existing = library.find((item) => item.fen === activeFen);
    if (existing) {
      showToast('Position is already saved in Library');
      return;
    }

    const newItem: SavedPosition = {
      id: `pos-${Date.now()}`,
      title:
        headers.Event && headers.Event !== 'Web Analysis'
          ? `${headers.Event} (Ply ${plyIndex})`
          : `${openingLabel} · Ply ${plyIndex}`,
      fen: activeFen,
      pgn: activePgn,
      initialFen,
      moves: moves.slice(0, plyIndex),
      headers,
      sourceSite,
      openingLabel,
      evalSummary,
      notes: '',
      starred: false,
      savedAt: new Date().toISOString(),
    };

    setLibrary((prev) => [newItem, ...prev]);
    showToast('Saved position to local Library');
  }, [
    engine.lines,
    library,
    activeFen,
    headers,
    plyIndex,
    openingLabel,
    activePgn,
    initialFen,
    moves,
    sourceSite,
    showToast,
  ]);

  const handleLoadSavedPosition = useCallback(
    (item: SavedPosition) => {
      setInitialFen(item.initialFen);
      setMoves(item.moves);
      setPlyIndex(item.moves.length);
      setHeaders(item.headers);
      setSourceSite(item.sourceSite);
      setDetectorLabel('Local Library');
      setOpeningLabel(item.openingLabel);
      setSidePanelTab('analyze');
      showToast(`Loaded "${item.title}"`);
    },
    [showToast]
  );

  const handleDownloadZip = useCallback(async () => {
    setIsExporting(true);
    try {
      const filename = await downloadExtensionZip(settings);
      showToast(`Downloaded ${filename}`);
    } catch {
      showToast('Failed to package extension ZIP.');
    } finally {
      setIsExporting(false);
    }
  }, [settings, showToast]);

  // Global keyboard shortcuts matching chrome.commands + side panel navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.altKey && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === 's') {
          e.preventDefault();
          handleScanPage();
          return;
        }
        if (key === 'e') {
          e.preventDefault();
          setEngineEnabled((prev) => {
            showToast(prev ? 'Stockfish paused' : 'Stockfish analyzing');
            return !prev;
          });
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          setOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
          return;
        }
      }

      if (inEditable) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlyIndex((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlyIndex((p) => Math.min(moves.length, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlyIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlyIndex(moves.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleScanPage, moves.length, showToast]);

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#F8F9FB] text-[#0F172A]">
      <TopBar
        activeView={activeView}
        onViewChange={setActiveView}
        onDownloadZip={handleDownloadZip}
        isExporting={isExporting}
      />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {activeView === 'simulator' && (
          <BrowserSimulator
            fixtures={WEBPAGE_FIXTURES}
            activeFixtureId={activeFixtureId}
            onSelectFixture={handleSelectFixture}
            pageContainerRef={pageContainerRef}
            scanHighlightNonce={scanHighlightNonce}
            onScanPage={handleScanPage}
            onExtractPgnToClipboard={handleExtractPgnToClipboard}
            onToggleEngine={() => setEngineEnabled((v) => !v)}
            onFlipSidePanelBoard={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
          />
        )}

        {activeView === 'extension' && (
          <ExtensionCodeView
            settings={settings}
            onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onCopyText={handleCopyText}
            onDownloadZip={handleDownloadZip}
            isExporting={isExporting}
          />
        )}

        {activeView === 'native-host' && (
          <NativeHostView
            settings={settings}
            onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onCopyText={handleCopyText}
            onDownloadZip={handleDownloadZip}
            isExporting={isExporting}
          />
        )}

        {activeView === 'shortcuts' && (
          <ShortcutsView
            onTestScan={() => {
              setActiveView('simulator');
              window.setTimeout(() => handleScanPage(), 40);
            }}
            onTestToggleEngine={() => {
              setEngineEnabled((prev) => {
                showToast(prev ? 'Stockfish paused' : 'Stockfish analyzing');
                return !prev;
              });
            }}
            onTestFlipBoard={() => {
              setOrientation((o) => (o === 'w' ? 'b' : 'w'));
              showToast('Flipped board perspective');
            }}
            onTestStepBack={() => setPlyIndex((p) => Math.max(0, p - 1))}
            onTestStepForward={() => setPlyIndex((p) => Math.min(moves.length, p + 1))}
            onOpenSimulator={() => setActiveView('simulator')}
          />
        )}

        <SidePanelExtension
          activeTab={sidePanelTab}
          onTabChange={setSidePanelTab}
          fen={activeFen}
          pgn={activePgn}
          moves={moves}
          plyIndex={plyIndex}
          headers={headers}
          orientation={orientation}
          sourceSite={sourceSite}
          detectorLabel={detectorLabel}
          openingLabel={openingLabel}
          engineEnabled={engineEnabled}
          isAnalyzing={engine.isAnalyzing}
          engineLines={engine.lines}
          uciLog={engine.uciLog}
          settings={settings}
          library={library}
          onScanPage={() => handleScanPage()}
          onMove={handleMove}
          onPlayUciMove={handlePlayUciMove}
          onJumpToPly={setPlyIndex}
          onFlipBoard={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
          onResetBoard={handleResetBoard}
          onToggleEngine={() => setEngineEnabled((v) => !v)}
          onUpdateHeaders={(patch) => setHeaders((prev) => ({ ...prev, ...patch }))}
          onImportPgnOrFen={handleImportPgnOrFen}
          onCopyText={handleCopyText}
          onDownloadPgn={handleDownloadPgn}
          onSavePosition={handleSavePosition}
          onLoadSavedPosition={handleLoadSavedPosition}
          onToggleStarSaved={(id) =>
            setLibrary((prev) =>
              prev.map((item) => (item.id === id ? { ...item, starred: !item.starred } : item))
            )
          }
          onUpdateSavedNote={(id, notes) => {
            setLibrary((prev) =>
              prev.map((item) => (item.id === id ? { ...item, notes } : item))
            );
            showToast('Updated study note');
          }}
          onDeleteSaved={(id) => {
            setLibrary((prev) => prev.filter((item) => item.id !== id));
            showToast('Removed from local Library');
          }}
          onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onOpenNativeHostSetup={() => setActiveView('native-host')}
        />
      </main>

      {/* Non-blocking Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-md shadow-lg pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
