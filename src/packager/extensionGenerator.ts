import type { ExtensionSettings } from '../types/chess';

export interface GeneratedFile {
  path: string;
  group: 'extension' | 'native-host' | 'docs';
  language: 'json' | 'javascript' | 'html' | 'css' | 'python' | 'bash' | 'batch' | 'markdown';
  summary: string;
  content: string;
}

export function generateExtensionBundle(settings: ExtensionSettings): GeneratedFile[] {
  const safeName = settings.extensionName.trim() || 'GambitLens';
  const safeHost = settings.hostName.trim() || 'com.gambitlens.stockfish';
  const safeExtId = settings.extensionId.trim() || 'REPLACE_WITH_YOUR_EXTENSION_ID';
  const safeStockfishPath =
    settings.stockfishPath.trim() ||
    (settings.hostOs === 'windows'
      ? 'C:\\Stockfish\\stockfish-windows-x86-64-avx2.exe'
      : settings.hostOs === 'macos'
        ? '/opt/homebrew/bin/stockfish'
        : '/usr/games/stockfish');

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: safeName,
      version: '1.1.0',
      description:
        'Chrome Side Panel chess scanner and native Stockfish UCI analyzer with webpage PGN extraction.',
      permissions: [
        'sidePanel',
        'nativeMessaging',
        'activeTab',
        'tabs',
        'scripting',
        'storage',
        'contextMenus',
      ],
      host_permissions: ['http://*/*', 'https://*/*'],
      background: {
        service_worker: 'background.js',
      },
      side_panel: {
        default_path: 'sidepanel.html',
      },
      action: {
        default_title: `Open ${safeName} Side Panel`,
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
      commands: {
        'scan-page': {
          suggested_key: {
            default: 'Alt+Shift+S',
            mac: 'Alt+Shift+S',
          },
          description: 'Scan chess position from active webpage into Side Panel',
        },
        'toggle-engine': {
          suggested_key: {
            default: 'Alt+Shift+E',
            mac: 'Alt+Shift+E',
          },
          description: 'Start or pause native Stockfish evaluation',
        },
        'flip-board': {
          suggested_key: {
            default: 'Alt+Shift+F',
            mac: 'Alt+Shift+F',
          },
          description: 'Flip board perspective in Side Panel',
        },
      },
    },
    null,
    2
  );

  const backgroundJs = `// ${safeName} — Manifest V3 Background Service Worker
// Manages Chrome Side Panel registration, Native Stockfish UCI host, Context Menus, Commands, and active-tab scans.

const DEFAULT_HOST_NAME = ${JSON.stringify(safeHost)};
let nativePort = null;
let currentHostName = DEFAULT_HOST_NAME;
let engineReady = false;
let pendingCommands = [];

function configureSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
  if (chrome.sidePanel && chrome.sidePanel.setOptions) {
    chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: true }).catch(() => {});
  }
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'gambitlens-scan-page',
      title: 'Scan Chess Position to Side Panel',
      contexts: ['page', 'image', 'frame'],
    });
    chrome.contextMenus.create({
      id: 'gambitlens-extract-pgn',
      title: 'Extract Webpage PGN to Side Panel',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'gambitlens-analyze-selection',
      title: 'Analyze Selected FEN / PGN in ${safeName}',
      contexts: ['selection'],
    });
  });
}

// Configure Side Panel immediately on service worker wake-up, install, and browser startup
configureSidePanel();

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel();
  registerContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel();
  registerContextMenus();
});

function broadcast(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function flushPendingCommands(stockfishPath) {
  if (!nativePort || !engineReady) return;
  while (pendingCommands.length > 0) {
    const item = pendingCommands.shift();
    try {
      nativePort.postMessage({
        command: item.command,
        stockfishPath: item.stockfishPath || stockfishPath,
      });
    } catch (_) {
      break;
    }
  }
}

function connectNativeStockfish(hostName, stockfishPath) {
  const targetHost = hostName || DEFAULT_HOST_NAME;
  if (nativePort && currentHostName === targetHost) {
    return nativePort;
  }
  disconnectNativeStockfish();
  currentHostName = targetHost;
  engineReady = false;
  pendingCommands = [];

  try {
    nativePort = chrome.runtime.connectNative(currentHostName);

    nativePort.onMessage.addListener((msg) => {
      if (!msg) return;
      if (msg.pong) {
        broadcast({
          type: 'NATIVE_STATUS',
          connected: true,
          hostName: currentHostName,
          binaryPath: msg.binaryPath || '',
        });
        return;
      }
      if (typeof msg.line === 'string') {
        if (msg.line === 'uciok') {
          nativePort.postMessage({ command: 'isready', stockfishPath });
        } else if (msg.line === 'readyok') {
          engineReady = true;
          broadcast({ type: 'NATIVE_STATUS', connected: true, hostName: currentHostName });
          flushPendingCommands(stockfishPath);
        }
        broadcast({ type: 'STOCKFISH_LINE', line: msg.line });
      } else if (msg.error) {
        engineReady = false;
        broadcast({
          type: 'NATIVE_STATUS',
          connected: false,
          error: msg.error,
          hostName: currentHostName,
        });
      }
    });

    nativePort.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError
        ? chrome.runtime.lastError.message
        : 'Native host disconnected';
      nativePort = null;
      engineReady = false;
      pendingCommands = [];
      broadcast({
        type: 'NATIVE_STATUS',
        connected: false,
        error: err,
        hostName: currentHostName,
      });
    });

    nativePort.postMessage({ command: 'uci', stockfishPath });
    return nativePort;
  } catch (err) {
    nativePort = null;
    engineReady = false;
    broadcast({
      type: 'NATIVE_STATUS',
      connected: false,
      error: String(err),
      hostName: currentHostName,
    });
    return null;
  }
}

function disconnectNativeStockfish() {
  if (nativePort) {
    try {
      nativePort.postMessage({ command: 'quit' });
      nativePort.disconnect();
    } catch (_) {}
    nativePort = null;
  }
  engineReady = false;
  pendingCommands = [];
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('https://chrome.google.com/webstore') ||
    url.startsWith('https://chromewebstore.google.com')
  );
}

async function scanActiveTab(tabId, selectionText) {
  let targetTab = null;
  if (tabId) {
    try {
      targetTab = await chrome.tabs.get(tabId);
    } catch (_) {}
  }
  if (!targetTab) {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    targetTab = tabs[0] || null;
  }
  if (!targetTab || !targetTab.id) {
    return { ok: false, error: 'No active browser tab found.' };
  }
  if (isRestrictedUrl(targetTab.url || '')) {
    return {
      ok: false,
      error: 'Cannot scan internal Chrome pages. Open a chess website (e.g. Lichess or Chess.com) first.',
    };
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ['content.js'],
    });
    const result = await chrome.tabs.sendMessage(targetTab.id, {
      type: 'SCAN_CHESS_PAGE',
      selectionText: selectionText || '',
    });
    if (result && result.ok && result.data) {
      // Persist latest scan so cold-opened Side Panel never misses the payload
      await chrome.storage.local.set({
        gambitlens_last_scan: { ...result.data, scannedAt: Date.now() },
      });
      broadcast({ type: 'SCANNED_POSITION', payload: result.data });
    }
    return result || { ok: false, error: 'No response from webpage scanner.' };
  } catch (err) {
    return { ok: false, error: 'Unable to scan this page: ' + String(err) };
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (tab && tab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
  if (info.menuItemId === 'gambitlens-analyze-selection') {
    await scanActiveTab(tab && tab.id, info.selectionText || '');
  } else {
    await scanActiveTab(tab && tab.id, '');
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'scan-page') {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const activeTab = tabs[0];
    if (activeTab && activeTab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
      chrome.sidePanel.open({ windowId: activeTab.windowId }).catch(() => {});
    }
    await scanActiveTab(activeTab && activeTab.id, '');
  } else if (command === 'toggle-engine') {
    broadcast({ type: 'COMMAND_TOGGLE_ENGINE' });
  } else if (command === 'flip-board') {
    broadcast({ type: 'COMMAND_FLIP_BOARD' });
  }
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || !request.type) return false;

  if (request.type === 'PING_NATIVE') {
    const port = connectNativeStockfish(request.hostName || DEFAULT_HOST_NAME, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Could not connect to native messaging host.' });
      return true;
    }
    try {
      port.postMessage({ ping: true, stockfishPath: request.stockfishPath });
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
    return true;
  }

  if (request.type === 'ANALYZE_POSITION') {
    const port = connectNativeStockfish(request.hostName || currentHostName, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Native Stockfish host is not connected.' });
      return true;
    }
    const cmds = [
      'stop',
      'setoption name Threads value ' + (request.threads || 4),
      'setoption name Hash value ' + (request.hashMb || 256),
      'setoption name MultiPV value ' + (request.multiPv || 3),
      'position fen ' + request.fen,
      'go depth ' + (request.depth || 18),
    ];
    if (engineReady) {
      for (const command of cmds) {
        port.postMessage({ command, stockfishPath: request.stockfishPath });
      }
    } else {
      pendingCommands = cmds.map((command) => ({
        command,
        stockfishPath: request.stockfishPath,
      }));
    }
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'SEND_UCI') {
    const port = connectNativeStockfish(request.hostName || currentHostName, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Native Stockfish host is not connected.' });
      return true;
    }
    if (engineReady || request.command === 'stop' || request.command === 'uci') {
      port.postMessage({ command: request.command, stockfishPath: request.stockfishPath });
    } else {
      pendingCommands.push({ command: request.command, stockfishPath: request.stockfishPath });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'DISCONNECT_NATIVE') {
    disconnectNativeStockfish();
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'TRIGGER_SCAN') {
    scanActiveTab(null, '').then((res) => sendResponse(res));
    return true;
  }

  return false;
});
`;

  const contentJs = `// ${safeName} — Active Tab DOM Chess Position & PGN Scanner
// Supports Lichess (cg-board), Chess.com (wc-chess-board & shadow DOM), generic 8x8/Unicode boards, and FEN/PGN blocks.

(() => {
  if (window.__GAMBITLENS_CONTENT_INSTALLED__) return;
  window.__GAMBITLENS_CONTENT_INSTALLED__ = true;

  const PIECE_MAP = {
    'white king': 'K', 'white queen': 'Q', 'white rook': 'R',
    'white bishop': 'B', 'white knight': 'N', 'white pawn': 'P',
    'black king': 'k', 'black queen': 'q', 'black rook': 'r',
    'black bishop': 'b', 'black knight': 'n', 'black pawn': 'p',
    wk: 'K', wq: 'Q', wr: 'R', wb: 'B', wn: 'N', wp: 'P',
    bk: 'k', bq: 'q', br: 'r', bb: 'b', bn: 'n', bp: 'p',
    '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
    '♚': 'k', '♛': 'q', '♜': 'r', '♝': 'b', '♞': 'n', '♟': 'p',
  };

  function gridToPlacement(grid) {
    return grid
      .map((row) => {
        let out = '';
        let empty = 0;
        for (const cell of row) {
          if (!cell) empty++;
          else {
            if (empty) { out += String(empty); empty = 0; }
            out += cell;
          }
        }
        if (empty) out += String(empty);
        return out;
      })
      .join('/');
  }

  function inferCastlingRights(grid) {
    let rights = '';
    if (grid[7][4] === 'K' && grid[7][7] === 'R') rights += 'K';
    if (grid[7][4] === 'K' && grid[7][0] === 'R') rights += 'Q';
    if (grid[0][4] === 'k' && grid[0][7] === 'r') rights += 'k';
    if (grid[0][4] === 'k' && grid[0][0] === 'r') rights += 'q';
    return rights || '-';
  }

  function flashElement(el) {
    if (!el) return;
    const prevOutline = el.style.outline;
    const prevOffset = el.style.outlineOffset;
    el.style.outline = '3px solid #1E40AF';
    el.style.outlineOffset = '2px';
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOffset;
    }, 850);
  }

  function pickLargestVisible(elements) {
    let best = null;
    let bestArea = 0;
    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (rect.width >= 100 && rect.height >= 100 && area > bestArea) {
        best = el;
        bestArea = area;
      }
    });
    return best;
  }

  function scanLichess() {
    const board = pickLargestVisible(document.querySelectorAll('cg-board'));
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    const container = board.closest('.cg-wrap');
    const isFlipped = Boolean(container && container.classList.contains('orientation-black'));
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let count = 0;

    board.querySelectorAll('piece').forEach((p) => {
      const cls = String(p.getAttribute('class') || '').toLowerCase();
      if (cls.includes('ghost')) return;
      const color = cls.includes('white') ? 'white' : cls.includes('black') ? 'black' : null;
      const role = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].find((r) => cls.includes(r));
      if (!color || !role) return;

      const pRect = p.getBoundingClientRect();
      const centerX = pRect.left + pRect.width / 2 - rect.left;
      const centerY = pRect.top + pRect.height / 2 - rect.top;
      const colVisual = Math.floor((centerX / rect.width) * 8);
      const rowVisual = Math.floor((centerY / rect.height) * 8);
      const col = isFlipped ? 7 - colVisual : colVisual;
      const row = isFlipped ? 7 - rowVisual : rowVisual;
      if (row >= 0 && row < 8 && col >= 0 && col < 8) {
        grid[row][col] = PIECE_MAP[color + ' ' + role];
        count++;
      }
    });

    if (count < 2) return null;
    flashElement(board);

    const movesSan = Array.from(document.querySelectorAll('l4x kwdb, rm6 l4x kwdb, .tview2 move'))
      .map((n) => (n.textContent || '').trim().replace(/[?!]+$/g, ''))
      .filter((t) => t && !/^\\d+\\.?/.test(t) && !/^\\$/.test(t));

    const turn = movesSan.length % 2 === 1 ? 'b' : 'w';
    const castling = inferCastlingRights(grid);
    return {
      fen: gridToPlacement(grid) + ' ' + turn + ' ' + castling + ' - 0 ' + (Math.floor(movesSan.length / 2) + 1),
      movesSan,
      fromStartPos: movesSan.length > 0 && !location.pathname.includes('/training'),
      orientation: isFlipped ? 'b' : 'w',
      detector: 'Lichess cg-board DOM',
      site: location.hostname,
      title: document.title,
    };
  }

  function scanChessCom() {
    const board = pickLargestVisible(document.querySelectorAll('wc-chess-board, chess-board'));
    if (!board) return null;
    const isFlipped = board.classList.contains('flipped');
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let count = 0;

    const searchRoot = board.shadowRoot || board;
    searchRoot.querySelectorAll('.piece').forEach((el) => {
      const classes = Array.from(el.classList);
      const sqClass = classes.find((c) => /^square-[1-8][1-8]$/.test(c));
      const pieceClass = classes.find((c) => /^[wb][kqrbnp]$/i.test(c));
      if (!sqClass || !pieceClass) return;
      const col = Number(sqClass[7]) - 1;
      const row = 8 - Number(sqClass[8]);
      const mapped = PIECE_MAP[pieceClass.toLowerCase()];
      if (mapped && row >= 0 && row < 8 && col >= 0 && col < 8) {
        grid[row][col] = mapped;
        count++;
      }
    });

    if (count < 2) return null;
    flashElement(board);

    const moveNodes = document.querySelectorAll(
      'wc-simple-move-list .node, .main-line-ply, .move-text-component'
    );
    const movesSan = Array.from(moveNodes)
      .map((el) => {
        const fig = el.querySelector('[data-figurine]');
        const prefix = fig ? fig.getAttribute('data-figurine') || '' : '';
        const text = (el.textContent || '').trim().replace(/^\\d+\\.+\\s*/, '').replace(/[?!]+$/g, '');
        if (!text) return '';
        if (prefix && !/^[KQRBN]/.test(text)) return prefix + text;
        return text;
      })
      .filter(Boolean);

    const turn = movesSan.length % 2 === 1 ? 'b' : 'w';
    const castling = inferCastlingRights(grid);
    return {
      fen: gridToPlacement(grid) + ' ' + turn + ' ' + castling + ' - 0 ' + (Math.floor(movesSan.length / 2) + 1),
      movesSan,
      fromStartPos: movesSan.length > 0 && !location.pathname.includes('/puzzles'),
      orientation: isFlipped ? 'b' : 'w',
      detector: 'Chess.com wc-chess-board DOM',
      site: location.hostname,
      title: document.title,
    };
  }

  function scanGenericBoard() {
    const board = document.querySelector('[data-chess-board]');
    const squareNodes = (board || document).querySelectorAll('[data-square]');
    if (squareNodes.length < 16) return null;

    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let count = 0;
    squareNodes.forEach((el) => {
      const sq = (el.getAttribute('data-square') || '').toLowerCase();
      if (!/^[a-h][1-8]$/.test(sq)) return;
      const col = sq.charCodeAt(0) - 97;
      const row = 8 - Number(sq[1]);
      const attrPiece = (el.getAttribute('data-piece') || '').toLowerCase();
      if (attrPiece && PIECE_MAP[attrPiece]) {
        grid[row][col] = PIECE_MAP[attrPiece];
        count++;
        return;
      }
      const txt = (el.textContent || '').trim();
      for (const ch of txt) {
        if (PIECE_MAP[ch]) {
          grid[row][col] = PIECE_MAP[ch];
          count++;
          break;
        }
      }
    });

    if (count < 2) return null;
    if (board) flashElement(board);
    const castling = inferCastlingRights(grid);
    return {
      fen: gridToPlacement(grid) + ' w ' + castling + ' - 0 1',
      movesSan: [],
      fromStartPos: false,
      orientation: 'w',
      detector: 'HTML 8x8 Chess DOM',
      site: location.hostname,
      title: document.title,
    };
  }

  function scanTextFenOrPgn(rawText, label) {
    if (!rawText) return null;
    const fenMatch = rawText.match(
      /([rnbqkpRNBQKP1-8]+\\/){7}[rnbqkpRNBQKP1-8]+\\s+[wb]\\s+[-KQkq]+\\s+[-a-h1-8]+(?:\\s+\\d+\\s+\\d+)?/
    );
    if (fenMatch) {
      return {
        fen: fenMatch[0].trim(),
        movesSan: [],
        fromStartPos: false,
        orientation: 'w',
        detector: label,
        site: location.hostname,
        title: document.title,
      };
    }
    return null;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'SCAN_CHESS_PAGE') {
      const fromSelection = scanTextFenOrPgn(msg.selectionText, 'Selected FEN Text');
      const result =
        fromSelection ||
        scanLichess() ||
        scanChessCom() ||
        scanGenericBoard() ||
        scanTextFenOrPgn(document.body ? document.body.innerText : '', 'Page Text FEN Scanner');

      if (result) {
        sendResponse({ ok: true, data: result });
      } else {
        sendResponse({ ok: false, error: 'No chessboard or FEN found on this page.' });
      }
      return true;
    }
    return false;
  });
})();
`;

  const sidepanelHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeName}</title>
    <link rel="stylesheet" href="sidepanel.css" />
  </head>
  <body>
    <header class="sp-header">
      <div class="header-meta">
        <h1>${safeName}</h1>
        <p id="status-subtitle">Native Stockfish · Ready</p>
      </div>
      <button id="btn-scan" class="btn-primary" title="Scan active tab (Alt+Shift+S)">Scan Page</button>
    </header>

    <main class="sp-main">
      <section class="board-row">
        <div class="eval-bar" aria-label="Evaluation bar">
          <div id="eval-white" class="eval-white" style="height: 50%"></div>
          <span id="eval-label" class="eval-label dark-text">0.00</span>
        </div>
        <div id="board" class="chess-board" aria-label="Scanned chessboard"></div>
      </section>

      <section class="toolbar">
        <button id="btn-analyze" class="btn-secondary">Analyze</button>
        <button id="btn-stop" class="btn-secondary">Stop</button>
        <button id="btn-flip" class="btn-secondary">Flip</button>
        <button id="btn-save" class="btn-secondary">Save</button>
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Stockfish Lines</h2>
          <button id="btn-test-host" class="link-btn">Test Native Host</button>
        </div>
        <div id="pv-list" class="pv-list">
          <div class="empty-row">Click Scan Page or Analyze to query native Stockfish.</div>
        </div>
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Extracted PGN &amp; FEN</h2>
          <div class="btn-group">
            <button id="btn-copy-pgn" class="link-btn">Copy PGN</button>
            <button id="btn-download-pgn" class="link-btn">.pgn</button>
            <button id="btn-copy-fen" class="link-btn">Copy FEN</button>
          </div>
        </div>
        <textarea id="pgn-output" rows="5" readonly></textarea>
        <div class="fen-row">
          <input id="fen-output" type="text" placeholder="Paste FEN and click Load" />
          <button id="btn-load-fen" class="btn-inline">Load</button>
        </div>
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Native Stockfish Config</h2>
          <span id="engine-meta" class="mono-muted">${safeHost}</span>
        </div>
        <div class="config-grid">
          <label>
            <span>Stockfish Binary Path</span>
            <input id="cfg-stockfish-path" type="text" />
          </label>
          <label>
            <span>Depth</span>
            <input id="cfg-depth" type="number" min="8" max="30" />
          </label>
        </div>
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Local Saved Positions</h2>
          <span id="saved-count" class="mono-muted">0 saved</span>
        </div>
        <div id="saved-list" class="saved-list"></div>
      </section>
    </main>
    <script src="sidepanel.js"></script>
  </body>
</html>
`;

  const sidepanelCss = `/* ${safeName} — Clean Crisp Light Studio Chrome Side Panel Styles */
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #F8F9FB;
  color: #0F172A;
  font-size: 13px;
}
.sp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  background: #FFFFFF;
  border-bottom: 1px solid #E4E7EC;
}
.header-meta { min-width: 0; }
.sp-header h1 { margin: 0; font-size: 14px; font-weight: 700; }
.sp-header p {
  margin: 2px 0 0;
  font-size: 11px;
  color: #64748B;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sp-main { padding: 14px; display: flex; flex-direction: column; gap: 14px; }
.btn-primary {
  background: #1E40AF; color: #FFFFFF; border: none; border-radius: 6px;
  padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.btn-primary:hover { background: #1D3A9A; }
.btn-secondary {
  flex: 1; background: #FFFFFF; color: #0F172A; border: 1px solid #D8DEE6;
  border-radius: 6px; padding: 6px 8px; font-size: 12px; font-weight: 500; cursor: pointer;
}
.btn-secondary:hover { background: #F1F3F6; }
.btn-inline {
  background: #F1F3F6; color: #0F172A; border: 1px solid #D8DEE6;
  border-radius: 6px; padding: 6px 10px; font-size: 11px; font-weight: 600; cursor: pointer;
}
.btn-inline:hover { background: #E4E7EC; }
.board-row { display: flex; gap: 8px; align-items: stretch; }
.eval-bar {
  position: relative; width: 26px; border-radius: 5px; overflow: hidden;
  background: #1E242E; border: 1px solid #D8DEE6; display: flex; flex-direction: column; justify-content: flex-end;
}
.eval-white { width: 100%; background: #FFFFFF; transition: height 220ms ease; }
.eval-label {
  position: absolute; left: 0; right: 0; text-align: center;
  font-family: ui-monospace, monospace; font-size: 9px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.eval-label.dark-text { bottom: 4px; color: #0F172A; }
.eval-label.light-text { top: 4px; color: #F8FAFC; }
.chess-board {
  flex: 1; aspect-ratio: 1; display: grid; grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr); border: 1px solid #D8DEE6; border-radius: 6px; overflow: hidden;
}
.sq {
  position: relative; display: flex; align-items: center; justify-content: center;
  font-size: 24px; line-height: 1; user-select: none;
}
.sq.light { background: #F3EFE6; }
.sq.dark { background: #B5C2B7; }
.toolbar { display: flex; gap: 6px; }
.panel-section { border-top: 1px solid #E4E7EC; padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }
.section-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.section-head h2 { margin: 0; font-size: 12px; font-weight: 600; }
.mono-muted { font-family: ui-monospace, monospace; font-size: 11px; color: #64748B; font-variant-numeric: tabular-nums; }
.pv-list { border: 1px solid #E4E7EC; border-radius: 6px; background: #FFFFFF; overflow: hidden; }
.pv-row { display: flex; gap: 10px; padding: 7px 10px; border-bottom: 1px solid #EEF0F4; font-family: ui-monospace, monospace; font-size: 11px; font-variant-numeric: tabular-nums; }
.pv-row:last-child { border-bottom: none; }
.pv-score { font-weight: 700; width: 46px; flex-shrink: 0; color: #15803D; }
.pv-score.neg { color: #B91C1C; }
.empty-row { padding: 10px; color: #64748B; font-size: 12px; line-height: 1.4; }
textarea, input[type="text"], input[type="number"] {
  width: 100%; font-family: ui-monospace, monospace; font-size: 11px;
  border: 1px solid #D8DEE6; border-radius: 6px; padding: 7px 9px; background: #FFFFFF; color: #0F172A;
}
.fen-row { display: flex; gap: 6px; }
.config-grid { display: grid; grid-template-columns: 1fr 72px; gap: 8px; }
.config-grid label { display: flex; flex-direction: column; gap: 4px; }
.config-grid span { font-size: 11px; color: #64748B; }
.btn-group { display: flex; gap: 10px; }
.link-btn { background: none; border: none; color: #1E40AF; font-size: 11px; font-weight: 600; cursor: pointer; padding: 0; }
.link-btn.danger { color: #B91C1C; }
.saved-list { display: flex; flex-direction: column; gap: 6px; }
.saved-item {
  display: flex; justify-content: space-between; align-items: center; gap: 8px;
  padding: 8px 10px; background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 6px;
}
.saved-title { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

  const sidepanelJs = `// ${safeName} — Side Panel Controller (Native Stockfish UCI + Local Storage)
const HOST_NAME = ${JSON.stringify(safeHost)};
const DEFAULT_THREADS = ${settings.threads};
const DEFAULT_HASH = ${settings.hashMb};
const DEFAULT_MULTIPV = ${settings.multiPv};

const UNICODE_PIECES = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};

let currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let currentPgn = '[Event "${safeName}"]\\n[Site "Chrome Side Panel"]\\n\\n*';
let orientation = 'w';
let analyzing = false;
let activeStockfishPath = ${JSON.stringify(safeStockfishPath)};
let activeDepth = ${settings.depth};
const pvMap = new Map();

const boardEl = document.getElementById('board');
const pgnOut = document.getElementById('pgn-output');
const fenOut = document.getElementById('fen-output');
const pvList = document.getElementById('pv-list');
const statusSubtitle = document.getElementById('status-subtitle');
const evalWhite = document.getElementById('eval-white');
const evalLabel = document.getElementById('eval-label');
const savedList = document.getElementById('saved-list');
const savedCount = document.getElementById('saved-count');
const cfgPathInput = document.getElementById('cfg-stockfish-path');
const cfgDepthInput = document.getElementById('cfg-depth');

function renderBoard(fen) {
  const placement = (fen.split(' ')[0] || '').split('/');
  const grid = [];
  for (let r = 0; r < 8; r++) {
    const row = [];
    for (const ch of (placement[r] || '8')) {
      if (/\\d/.test(ch)) {
        for (let k = 0; k < Number(ch); k++) row.push('');
      } else {
        row.push(ch);
      }
    }
    grid.push(row);
  }
  const rows = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const cols = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];

  boardEl.innerHTML = '';
  for (const r of rows) {
    for (const c of cols) {
      const sq = document.createElement('div');
      sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      const piece = grid[r][c];
      sq.textContent = piece ? (UNICODE_PIECES[piece] || '') : '';
      boardEl.appendChild(sq);
    }
  }
  fenOut.value = fen;
  pgnOut.value = currentPgn;
}

function startAnalysis() {
  analyzing = true;
  pvMap.clear();
  statusSubtitle.textContent = 'Native Stockfish · Searching depth ' + activeDepth;
  chrome.runtime.sendMessage(
    {
      type: 'ANALYZE_POSITION',
      hostName: HOST_NAME,
      stockfishPath: activeStockfishPath,
      fen: currentFen,
      depth: activeDepth,
      multiPv: DEFAULT_MULTIPV,
      threads: DEFAULT_THREADS,
      hashMb: DEFAULT_HASH,
    },
    (res) => {
      if (chrome.runtime.lastError || (res && !res.ok)) {
        const msg =
          (res && res.error) ||
          (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
          'Native host unavailable.';
        statusSubtitle.textContent = 'Native Host offline · ' + msg;
      }
    }
  );
}

function stopAnalysis() {
  analyzing = false;
  chrome.runtime.sendMessage({
    type: 'SEND_UCI',
    hostName: HOST_NAME,
    stockfishPath: activeStockfishPath,
    command: 'stop',
  });
  statusSubtitle.textContent = 'Native Stockfish · Paused';
}

function renderPvLines() {
  const sorted = Array.from(pvMap.values()).sort((a, b) => a.multipv - b.multipv);
  if (sorted.length === 0) return;
  pvList.innerHTML = '';
  for (const line of sorted) {
    const row = document.createElement('div');
    row.className = 'pv-row';
    const score = document.createElement('span');
    score.className = 'pv-score' + (line.isNegative ? ' neg' : '');
    score.textContent = line.scoreText;
    const moves = document.createElement('span');
    moves.textContent = 'd' + line.depth + ' · ' + line.pv;
    row.appendChild(score);
    row.appendChild(moves);
    pvList.appendChild(row);
  }
  const top = sorted[0];
  evalLabel.textContent = top.scoreText;
  evalLabel.className = 'eval-label ' + (top.isNegative ? 'light-text' : 'dark-text');
  evalWhite.style.height = top.whitePct + '%';
}

function buildPgnFromScan(data) {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    '[Event "' + (data.title || 'Webpage Scan').replace(/"/g, "'") + '"]',
    '[Site "' + (data.site || 'Web') + '"]',
    '[Date "' + today + '"]',
    '[White "White"]',
    '[Black "Black"]',
    '[Result "*"]',
  ];

  const hasMoves = Array.isArray(data.movesSan) && data.movesSan.length > 0;
  if (hasMoves && data.fromStartPos) {
    const moves = data.movesSan
      .map((m, i) => (i % 2 === 0 ? Math.floor(i / 2) + 1 + '. ' + m : m))
      .join(' ');
    return headers.join('\\n') + '\\n\\n' + moves + ' *';
  }

  headers.push('[SetUp "1"]');
  headers.push('[FEN "' + data.fen + '"]');
  return headers.join('\\n') + '\\n\\n*';
}

function applyScannedData(data) {
  if (!data || !data.fen) return;
  currentFen = data.fen;
  orientation = data.orientation || 'w';
  currentPgn = buildPgnFromScan(data);
  statusSubtitle.textContent = (data.site || 'Web') + ' · ' + (data.detector || 'Scanned');
  renderBoard(currentFen);
  startAnalysis();
}

function loadSavedPositions() {
  chrome.storage.local.get(['gambitlens_saved'], (res) => {
    const items = Array.isArray(res.gambitlens_saved) ? res.gambitlens_saved : [];
    savedCount.textContent = items.length + ' saved';
    savedList.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-row';
      empty.textContent = 'No saved positions yet. Scan a board and click Save.';
      savedList.appendChild(empty);
      return;
    }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'saved-item';
      const label = document.createElement('span');
      label.className = 'saved-title';
      label.textContent = item.title;

      const actions = document.createElement('div');
      actions.className = 'btn-group';
      const loadBtn = document.createElement('button');
      loadBtn.className = 'link-btn';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => {
        currentFen = item.fen;
        currentPgn = item.pgn;
        renderBoard(currentFen);
        startAnalysis();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'link-btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const next = items.filter((entry) => entry.id !== item.id);
        chrome.storage.local.set({ gambitlens_saved: next }, loadSavedPositions);
      });

      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);
      card.appendChild(label);
      card.appendChild(actions);
      savedList.appendChild(card);
    }
  });
}

function loadConfigAndLastScan() {
  chrome.storage.local.get(['gambitlens_cfg', 'gambitlens_last_scan'], (res) => {
    if (res.gambitlens_cfg) {
      if (res.gambitlens_cfg.stockfishPath) activeStockfishPath = res.gambitlens_cfg.stockfishPath;
      if (res.gambitlens_cfg.depth) activeDepth = Number(res.gambitlens_cfg.depth) || activeDepth;
    }
    cfgPathInput.value = activeStockfishPath;
    cfgDepthInput.value = String(activeDepth);

    if (res.gambitlens_last_scan && res.gambitlens_last_scan.fen) {
      const ageMs = Date.now() - (res.gambitlens_last_scan.scannedAt || 0);
      if (ageMs < 60000) {
        applyScannedData(res.gambitlens_last_scan);
      }
    }
  });
}

function saveConfig() {
  activeStockfishPath = cfgPathInput.value.trim() || activeStockfishPath;
  activeDepth = Math.max(8, Math.min(30, Number(cfgDepthInput.value) || 18));
  chrome.storage.local.set({
    gambitlens_cfg: { stockfishPath: activeStockfishPath, depth: activeDepth },
  });
}

cfgPathInput.addEventListener('change', saveConfig);
cfgDepthInput.addEventListener('change', saveConfig);

document.getElementById('btn-scan').addEventListener('click', () => {
  statusSubtitle.textContent = 'Scanning active tab...';
  chrome.runtime.sendMessage({ type: 'TRIGGER_SCAN' }, (res) => {
    if (chrome.runtime.lastError) {
      statusSubtitle.textContent = 'Scan error: ' + chrome.runtime.lastError.message;
      return;
    }
    if (!res || !res.ok) {
      statusSubtitle.textContent = (res && res.error) || 'No chessboard detected on active tab.';
    }
  });
});

document.getElementById('btn-test-host').addEventListener('click', () => {
  saveConfig();
  statusSubtitle.textContent = 'Testing native host ' + HOST_NAME + '...';
  chrome.runtime.sendMessage({
    type: 'PING_NATIVE',
    hostName: HOST_NAME,
    stockfishPath: activeStockfishPath,
  });
});

document.getElementById('btn-analyze').addEventListener('click', () => {
  saveConfig();
  startAnalysis();
});
document.getElementById('btn-stop').addEventListener('click', stopAnalysis);
document.getElementById('btn-flip').addEventListener('click', () => {
  orientation = orientation === 'w' ? 'b' : 'w';
  renderBoard(currentFen);
});
document.getElementById('btn-copy-pgn').addEventListener('click', () => {
  navigator.clipboard.writeText(currentPgn).then(() => {
    statusSubtitle.textContent = 'Copied PGN to clipboard';
  });
});
document.getElementById('btn-download-pgn').addEventListener('click', () => {
  const blob = new Blob([currentPgn], { type: 'application/x-chess-pgn' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gambitlens-scan.pgn';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.getElementById('btn-copy-fen').addEventListener('click', () => {
  navigator.clipboard.writeText(currentFen).then(() => {
    statusSubtitle.textContent = 'Copied FEN to clipboard';
  });
});
document.getElementById('btn-load-fen').addEventListener('click', () => {
  const candidate = fenOut.value.trim();
  if (candidate.split('/').length === 8) {
    currentFen = candidate;
    currentPgn = buildPgnFromScan({ fen: candidate, movesSan: [], fromStartPos: false, site: 'Manual FEN', title: 'Manual Position' });
    renderBoard(currentFen);
    startAnalysis();
  } else {
    statusSubtitle.textContent = 'Enter a valid 8-rank FEN string to load.';
  }
});
document.getElementById('btn-save').addEventListener('click', () => {
  chrome.storage.local.get(['gambitlens_saved'], (res) => {
    const items = Array.isArray(res.gambitlens_saved) ? res.gambitlens_saved : [];
    items.unshift({
      id: String(Date.now()),
      title: 'Position · ' + new Date().toLocaleTimeString(),
      fen: currentFen,
      pgn: currentPgn,
    });
    chrome.storage.local.set({ gambitlens_saved: items.slice(0, 50) }, loadSavedPositions);
  });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || !msg.type) return;
  if (msg.type === 'SCANNED_POSITION' && msg.payload) {
    applyScannedData(msg.payload);
  } else if (msg.type === 'COMMAND_TOGGLE_ENGINE') {
    if (analyzing) stopAnalysis(); else startAnalysis();
  } else if (msg.type === 'COMMAND_FLIP_BOARD') {
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard(currentFen);
  } else if (msg.type === 'NATIVE_STATUS') {
    if (msg.connected) {
      statusSubtitle.textContent =
        'Native Stockfish connected' + (msg.binaryPath ? ' · ' + msg.binaryPath : '');
    } else {
      const reason = msg.error || 'Run native-host/install_macos_linux.sh with your Extension ID';
      statusSubtitle.textContent = 'Native Host offline · ' + reason;
      pvList.innerHTML =
        '<div class="empty-row">Native host error: ' +
        reason +
        '. Run <code>bash native-host/install_macos_linux.sh ' +
        chrome.runtime.id +
        '</code> and verify Stockfish is installed.</div>';
    }
  } else if (msg.type === 'STOCKFISH_LINE' && typeof msg.line === 'string') {
    const line = msg.line;
    if (line.startsWith('info ') && line.includes(' pv ')) {
      const depth = Number((line.match(/\\bdepth\\s+(\\d+)/) || [])[1] || 0);
      const multipv = Number((line.match(/\\bmultipv\\s+(\\d+)/) || [])[1] || 1);
      const cp = (line.match(/\\bscore\\s+cp\\s+(-?\\d+)/) || [])[1];
      const mate = (line.match(/\\bscore\\s+mate\\s+(-?\\d+)/) || [])[1];
      const pv = (line.match(/\\bpv\\s+(.+)$/) || [])[1] || '';
      const side = currentFen.split(' ')[1] === 'b' ? -1 : 1;
      let scoreText = '0.00';
      let whitePct = 50;
      let isNegative = false;
      if (mate) {
        const mVal = Number(mate) * side;
        isNegative = mVal < 0;
        scoreText = mVal > 0 ? 'M' + mVal : '-M' + Math.abs(mVal);
        whitePct = mVal > 0 ? 96 : 4;
      } else if (cp) {
        const cpVal = Number(cp) * side;
        isNegative = cpVal < 0;
        scoreText = (cpVal >= 0 ? '+' : '') + (cpVal / 100).toFixed(2);
        const clamped = Math.max(-1000, Math.min(1000, cpVal));
        whitePct = Math.max(4, Math.min(96, 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1)));
      }
      pvMap.set(multipv, {
        multipv,
        depth,
        scoreText,
        whitePct,
        isNegative,
        pv: pv.split(' ').slice(0, 6).join(' '),
      });
      renderPvLines();
    }
  }
});

renderBoard(currentFen);
loadConfigAndLastScan();
loadSavedPositions();
`;

  const hostPathDisplay =
    settings.hostOs === 'windows'
      ? 'C:\\\\GambitLens\\\\native-host\\\\stockfish_host.bat'
      : '/ABSOLUTE/PATH/TO/gambitlens/native-host/stockfish_host.py';

  const nativeHostJson = JSON.stringify(
    {
      name: safeHost,
      description: `${safeName} Native Stockfish UCI Bridge`,
      path: hostPathDisplay,
      type: 'stdio',
      allowed_origins: [`chrome-extension://${safeExtId}/`],
    },
    null,
    2
  );

  const stockfishHostPy = `#!/usr/bin/env python3
"""
${safeName} Native Messaging <-> Local Stockfish UCI Bridge (Python 3.6+ compatible)
Reads 4-byte little-endian length-prefixed JSON messages from Chrome stdin,
forwards UCI commands to the local Stockfish binary, and streams stdout lines back.
"""

import json
import os
import shutil
import struct
import subprocess
import sys
import threading

DEFAULT_STOCKFISH_PATH = ${JSON.stringify(safeStockfishPath)}
write_lock = threading.Lock()


def send_message(payload):
    encoded = json.dumps(payload).encode("utf-8")
    header = struct.pack("<I", len(encoded))
    with write_lock:
        sys.stdout.buffer.write(header)
        sys.stdout.buffer.write(encoded)
        sys.stdout.buffer.flush()


def read_message():
    raw_len = sys.stdin.buffer.read(4)
    if len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    raw_body = sys.stdin.buffer.read(msg_len)
    if not raw_body:
        return None
    return json.loads(raw_body.decode("utf-8"))


def resolve_binary(override_path=None):
    candidates = [
        override_path,
        os.environ.get("STOCKFISH_PATH"),
        DEFAULT_STOCKFISH_PATH,
        shutil.which("stockfish"),
        "/usr/games/stockfish",
        "/usr/bin/stockfish",
        "/usr/local/bin/stockfish",
        "/opt/homebrew/bin/stockfish",
        os.path.expanduser("~/.local/bin/stockfish"),
        "/snap/bin/stockfish",
    ]
    checked = []
    for path in candidates:
        if not path:
            continue
        expanded = os.path.expanduser(str(path))
        if expanded in checked:
            continue
        checked.append(expanded)
        if os.path.isfile(expanded) and os.access(expanded, os.X_OK):
            return expanded, checked
    return None, checked


def main():
    proc = None
    active_bin = None

    def ensure_engine(override_path=None):
        nonlocal proc, active_bin
        target, checked = resolve_binary(override_path)
        if not target:
            send_message(
                {
                    "error": "Stockfish executable not found. Install via 'sudo apt install stockfish' or set path. Checked: "
                    + ", ".join(checked[:4])
                }
            )
            return None
        if proc and proc.poll() is None and active_bin == target:
            return proc
        if proc and proc.poll() is None:
            proc.terminate()
        active_bin = target
        proc = subprocess.Popen(
            [target],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

        def reader(engine_proc):
            if engine_proc.stdout is None:
                return
            for line in engine_proc.stdout:
                cleaned = line.strip()
                if cleaned:
                    send_message({"line": cleaned})

        threading.Thread(target=reader, args=(proc,), daemon=True).start()
        return proc

    try:
        while True:
            msg = read_message()
            if msg is None:
                break
            if msg.get("ping"):
                found, checked = resolve_binary(msg.get("stockfishPath"))
                if found:
                    send_message({"pong": True, "binaryPath": found})
                else:
                    send_message(
                        {
                            "error": "Native host connected, but Stockfish binary not found. Checked: "
                            + ", ".join(checked[:4])
                        }
                    )
                continue
            cmd = str(msg.get("command", "")).strip()
            if not cmd:
                continue
            engine = ensure_engine(msg.get("stockfishPath"))
            if engine and engine.stdin:
                engine.stdin.write(cmd + "\\n")
                engine.stdin.flush()
            if cmd == "quit":
                break
    finally:
        if proc and proc.poll() is None:
            proc.terminate()


if __name__ == "__main__":
    main()
`;

  const installUnixSh = `#!/usr/bin/env bash
set -euo pipefail

HOST_NAME="${safeHost}"
EXT_ID="\${1:-${safeExtId}}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BRIDGE_PATH="$SCRIPT_DIR/stockfish_host.py"

if [[ "$EXT_ID" == "abcdefghijklmnopqrstuvwxyzabcdef" || "$EXT_ID" == "REPLACE_WITH_YOUR_EXTENSION_ID" ]]; then
  echo "Warning: Using placeholder Extension ID ($EXT_ID)."
  echo "Pass your real 32-char ID from chrome://extensions as an argument:"
  echo "  bash native-host/install_macos_linux.sh <YOUR_EXTENSION_ID>"
fi

# Ensure readable permissions for Linux Chrome sandboxed renderer & executable host script
chmod 755 "$EXT_ROOT" "$SCRIPT_DIR" "$BRIDGE_PATH"
if [[ -d "$EXT_ROOT/icons" ]]; then
  chmod 755 "$EXT_ROOT/icons"
  chmod 644 "$EXT_ROOT/icons/"*.png 2>/dev/null || true
fi
chmod 644 "$EXT_ROOT/manifest.json" "$EXT_ROOT/sidepanel.html" "$EXT_ROOT/sidepanel.css" "$EXT_ROOT/sidepanel.js" "$EXT_ROOT/background.js" "$EXT_ROOT/content.js" 2>/dev/null || true

if [[ "$(uname -s)" == "Darwin" ]]; then
  TARGET_DIRS=(
    "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
    "$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
    "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
  )
else
  TARGET_DIRS=(
    "$HOME/.config/google-chrome/NativeMessagingHosts"
    "$HOME/.config/google-chrome-beta/NativeMessagingHosts"
    "$HOME/.config/chromium/NativeMessagingHosts"
    "$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts"
    "$HOME/.config/vivaldi/NativeMessagingHosts"
    "$HOME/.config/microsoft-edge/NativeMessagingHosts"
    "$HOME/snap/chromium/common/chromium/NativeMessagingHosts"
  )
fi

for DIR in "\${TARGET_DIRS[@]}"; do
  mkdir -p "$DIR"
  cat > "$DIR/$HOST_NAME.json" <<EOF
{
  "name": "$HOST_NAME",
  "description": "${safeName} Native Stockfish UCI Bridge",
  "path": "$BRIDGE_PATH",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOF
  chmod 644 "$DIR/$HOST_NAME.json"
  echo "Registered native host: $DIR/$HOST_NAME.json"
done

STOCKFISH_BIN="$(command -v stockfish || true)"
if [[ -z "$STOCKFISH_BIN" ]]; then
  for CAND in /usr/games/stockfish /usr/bin/stockfish /usr/local/bin/stockfish /opt/homebrew/bin/stockfish; do
    if [[ -x "$CAND" ]]; then
      STOCKFISH_BIN="$CAND"
      break
    fi
  done
fi

if [[ -n "$STOCKFISH_BIN" ]]; then
  echo "Found Stockfish binary: $STOCKFISH_BIN"
else
  echo "Note: Stockfish binary not found yet. Install with: sudo apt install stockfish (Ubuntu/Debian) or sudo pacman -S stockfish (Arch)."
fi

echo "Done! Reload ${safeName} in chrome://extensions and open the Side Panel."
`;

  const stockfishHostBat = `@echo off
python "%~dp0stockfish_host.py" %*
`;

  const installWinBat = `@echo off
setlocal
set HOST_NAME=${safeHost}
set EXT_ID=%~1
if "%EXT_ID%"=="" set EXT_ID=${safeExtId}
set SCRIPT_DIR=%~dp0
set JSON_PATH=%SCRIPT_DIR%%HOST_NAME%.json
set BRIDGE_PATH=%SCRIPT_DIR%stockfish_host.bat
set ESCAPED_BRIDGE=%BRIDGE_PATH:\\=\\\\%

(
echo {
echo   "name": "%HOST_NAME%",
echo   "description": "${safeName} Native Stockfish UCI Bridge",
echo   "path": "%ESCAPED_BRIDGE%",
echo   "type": "stdio",
echo   "allowed_origins": [
echo     "chrome-extension://%EXT_ID%/"
echo   ]
echo }
) > "%JSON_PATH%"

REG ADD "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\%HOST_NAME%" /ve /t REG_SZ /d "%JSON_PATH%" /f
echo Registered %HOST_NAME% for extension %EXT_ID% in Windows Registry!
pause
`;

  const readmeMd = `# ${safeName} — Chrome Side Panel Chess Scanner & Native Stockfish

## 1. Extract & Load the Extension in Chrome (Linux / macOS / Windows)
1. Extract this ZIP into a **permanent folder** (for example \`~/gambitlens\`). Do not load from a temporary archive viewer or delete/move the folder afterward.
2. Open Chrome and navigate to \`chrome://extensions\`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder containing \`manifest.json\` (e.g. \`~/gambitlens\`).
5. Copy the generated 32-character **Extension ID** shown on the extension card.

## 2. Install Local Stockfish
- **Ubuntu / Debian / Linux Mint**: \`sudo apt update && sudo apt install stockfish\` (installs to \`/usr/games/stockfish\`)
- **Arch / Manjaro**: \`sudo pacman -S stockfish\` (installs to \`/usr/bin/stockfish\`)
- **Fedora**: \`sudo dnf install stockfish\`
- **macOS (Homebrew)**: \`brew install stockfish\`
- **Windows**: Download the official binary from stockfishchess.org and note its path.

## 3. Register the Native Messaging Host
- **Linux / macOS**: Run inside the extracted folder, passing your Chrome Extension ID:
  \`\`\`bash
  bash native-host/install_macos_linux.sh YOUR_32_CHAR_EXTENSION_ID
  \`\`\`
- **Windows**: Run:
  \`\`\`bat
  native-host\\install_windows.bat YOUR_32_CHAR_EXTENSION_ID
  \`\`\`

## 4. Troubleshooting on Linux
- If Chrome ever shows \`ERR_FILE_NOT_FOUND\` in the Side Panel, make sure the extracted folder was not moved/deleted and run \`chmod -R a+rX ~/gambitlens\`, then click **Remove** and **Load unpacked** again in \`chrome://extensions\`.
- If you use Flatpak or Snap Chrome, extract the folder inside your home directory (e.g. \`~/gambitlens\`) rather than \`/tmp\`.
`;

  return [
    {
      path: 'manifest.json',
      group: 'extension',
      language: 'json',
      summary: 'Manifest V3 root configuration with sidePanel, nativeMessaging, host_permissions, tabs, storage, and shortcuts.',
      content: manifestJson,
    },
    {
      path: 'background.js',
      group: 'extension',
      language: 'javascript',
      summary: 'MV3 service worker managing Side Panel behavior, synchronized Stockfish UCI native ports, storage handoff, and context menus.',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      group: 'extension',
      language: 'javascript',
      summary: 'Active-tab DOM chess scanner for Lichess, Chess.com (including Shadow DOM), generic 8x8 boards, and FEN/PGN blocks.',
      content: contentJs,
    },
    {
      path: 'sidepanel.html',
      group: 'extension',
      language: 'html',
      summary: 'Chrome Side Panel markup for the board, eval bar, Multi-PV engine lines, PGN/FEN export, host config, and saved library.',
      content: sidepanelHtml,
    },
    {
      path: 'sidepanel.css',
      group: 'extension',
      language: 'css',
      summary: 'Clean crisp light studio stylesheet scoped for the Chrome Side Panel viewport.',
      content: sidepanelCss,
    },
    {
      path: 'sidepanel.js',
      group: 'extension',
      language: 'javascript',
      summary: 'Side Panel controller driving native Stockfish UCI streaming, valid PGN building, and chrome.storage.local persistence.',
      content: sidepanelJs,
    },
    {
      path: `native-host/${safeHost}.json`,
      group: 'native-host',
      language: 'json',
      summary: 'Chrome Native Messaging host manifest mapping your Extension ID to the local stdio bridge.',
      content: nativeHostJson,
    },
    {
      path: 'native-host/stockfish_host.py',
      group: 'native-host',
      language: 'python',
      summary: 'Python 3.6+ zero-dependency stdio bridge translating Chrome Native Messaging JSON frames to Stockfish UCI.',
      content: stockfishHostPy,
    },
    {
      path: 'native-host/install_macos_linux.sh',
      group: 'native-host',
      language: 'bash',
      summary: 'Linux & macOS installer fixing permissions and registering Chrome, Chromium, Brave, Vivaldi, Edge, and Snap hosts.',
      content: installUnixSh,
    },
    {
      path: 'native-host/install_windows.bat',
      group: 'native-host',
      language: 'batch',
      summary: 'Windows batch script registering the native host manifest in HKCU Chrome NativeMessagingHosts.',
      content: installWinBat,
    },
    {
      path: 'native-host/stockfish_host.bat',
      group: 'native-host',
      language: 'batch',
      summary: 'Windows stdio launcher invoking Python stockfish_host.py.',
      content: stockfishHostBat,
    },
    {
      path: 'README.md',
      group: 'docs',
      language: 'markdown',
      summary: 'Step-by-step Load Unpacked, Linux permissions, and Native Stockfish registration guide.',
      content: readmeMd,
    },
  ];
}
