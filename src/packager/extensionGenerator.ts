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
  const safeStockfishPath = settings.stockfishPath.trim() || '/opt/homebrew/bin/stockfish';

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: safeName,
      version: '1.0.0',
      description:
        'Chrome Side Panel chess scanner and native Stockfish UCI analyzer with webpage PGN extraction.',
      permissions: [
        'sidePanel',
        'nativeMessaging',
        'activeTab',
        'scripting',
        'storage',
        'contextMenus',
      ],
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
// Manages Native Messaging bridge to local Stockfish, Context Menus, Commands, and active-tab DOM scans.

const DEFAULT_HOST_NAME = ${JSON.stringify(safeHost)};
let nativePort = null;
let currentHostName = DEFAULT_HOST_NAME;

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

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
});

function broadcast(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function connectNativeStockfish(hostName) {
  if (nativePort && currentHostName === hostName) {
    return nativePort;
  }
  disconnectNativeStockfish();
  currentHostName = hostName || DEFAULT_HOST_NAME;

  try {
    nativePort = chrome.runtime.connectNative(currentHostName);
    broadcast({ type: 'NATIVE_STATUS', connected: true, hostName: currentHostName });

    nativePort.onMessage.addListener((msg) => {
      if (msg && typeof msg.line === 'string') {
        broadcast({ type: 'STOCKFISH_LINE', line: msg.line });
      } else if (msg && msg.error) {
        broadcast({ type: 'NATIVE_STATUS', connected: false, error: msg.error, hostName: currentHostName });
      }
    });

    nativePort.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Host disconnected';
      nativePort = null;
      broadcast({ type: 'NATIVE_STATUS', connected: false, error: err, hostName: currentHostName });
    });

    return nativePort;
  } catch (err) {
    nativePort = null;
    broadcast({ type: 'NATIVE_STATUS', connected: false, error: String(err), hostName: currentHostName });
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
}

async function scanActiveTab(tabId, selectionText) {
  let targetTabId = tabId;
  if (!targetTabId) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    targetTabId = tabs[0] && tabs[0].id;
  }
  if (!targetTabId) return { ok: false, error: 'No active tab found.' };

  try {
    await chrome.scripting.executeScript({
      target: { tabId: targetTabId },
      files: ['content.js'],
    });
    const result = await chrome.tabs.sendMessage(targetTabId, {
      type: 'SCAN_CHESS_PAGE',
      selectionText: selectionText || '',
    });
    if (result && result.ok) {
      broadcast({ type: 'SCANNED_POSITION', payload: result.data });
    }
    return result;
  } catch (err) {
    return { ok: false, error: 'Unable to access this page: ' + String(err) };
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (tab && tab.windowId) {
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
    await scanActiveTab(null, '');
  } else if (command === 'toggle-engine') {
    broadcast({ type: 'COMMAND_TOGGLE_ENGINE' });
  } else if (command === 'flip-board') {
    broadcast({ type: 'COMMAND_FLIP_BOARD' });
  }
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.type === 'CONNECT_NATIVE') {
    const port = connectNativeStockfish(request.hostName || DEFAULT_HOST_NAME);
    sendResponse({ ok: Boolean(port) });
    return true;
  }

  if (request.type === 'SEND_UCI') {
    const port = connectNativeStockfish(request.hostName || currentHostName);
    if (!port) {
      sendResponse({ ok: false, error: 'Native Stockfish host is not connected.' });
      return true;
    }
    port.postMessage({ command: request.command, stockfishPath: request.stockfishPath });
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
// Supports Lichess (cg-board), Chess.com (wc-chess-board), generic 8x8 HTML boards, and FEN/PGN blocks.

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

  function scanLichess() {
    const board = document.querySelector('cg-board');
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    if (rect.width < 80) return null;

    const container = board.closest('.cg-wrap');
    const isFlipped = Boolean(container && container.classList.contains('orientation-black'));
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let count = 0;

    board.querySelectorAll('piece').forEach((p) => {
      const cls = p.className.toLowerCase();
      const color = cls.includes('white') ? 'white' : cls.includes('black') ? 'black' : null;
      const role = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].find((r) => cls.includes(r));
      if (!color || !role) return;

      const pRect = p.getBoundingClientRect();
      const colVisual = Math.round(((pRect.left - rect.left) / rect.width) * 8);
      const rowVisual = Math.round(((pRect.top - rect.top) / rect.height) * 8);
      const col = isFlipped ? 7 - colVisual : colVisual;
      const row = isFlipped ? 7 - rowVisual : rowVisual;
      if (row >= 0 && row < 8 && col >= 0 && col < 8) {
        grid[row][col] = PIECE_MAP[color + ' ' + role];
        count++;
      }
    });

    if (count < 2) return null;
    flashElement(board);

    const movesSan = Array.from(document.querySelectorAll('l4x kwdb, rm6 l4x kwdb, .moves move'))
      .map((n) => n.textContent.trim())
      .filter((t) => t && !/^\\d+\\./.test(t));

    const turn = movesSan.length % 2 === 1 ? 'b' : 'w';
    return {
      fen: gridToPlacement(grid) + ' ' + turn + ' KQkq - 0 ' + (Math.floor(movesSan.length / 2) + 1),
      movesSan,
      orientation: isFlipped ? 'b' : 'w',
      detector: 'Lichess cg-board DOM',
      site: location.hostname,
      title: document.title,
    };
  }

  function scanChessCom() {
    const board = document.querySelector('wc-chess-board, chess-board');
    if (!board) return null;
    const isFlipped = board.classList.contains('flipped');
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let count = 0;

    board.querySelectorAll('.piece').forEach((el) => {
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

    const movesSan = Array.from(document.querySelectorAll('wc-simple-move-list .node, .move-text-component'))
      .map((el) => el.textContent.trim().replace(/^\\d+\\.+\\s*/, ''))
      .filter(Boolean);

    const turn = movesSan.length % 2 === 1 ? 'b' : 'w';
    return {
      fen: gridToPlacement(grid) + ' ' + turn + ' KQkq - 0 ' + (Math.floor(movesSan.length / 2) + 1),
      movesSan,
      orientation: isFlipped ? 'b' : 'w',
      detector: 'Chess.com wc-chess-board DOM',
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
      <div>
        <h1>${safeName}</h1>
        <p id="status-subtitle">Native Stockfish · Ready</p>
      </div>
      <button id="btn-scan" class="btn-primary" title="Alt+Shift+S">Scan Page</button>
    </header>

    <main class="sp-main">
      <section class="board-row">
        <div class="eval-bar" aria-label="Evaluation bar">
          <div id="eval-white" class="eval-white" style="height: 50%"></div>
          <span id="eval-label" class="eval-label">0.00</span>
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
          <span id="engine-meta" class="mono-muted">Host: ${safeHost}</span>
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
            <button id="btn-copy-fen" class="link-btn">Copy FEN</button>
          </div>
        </div>
        <textarea id="pgn-output" rows="5" readonly></textarea>
        <input id="fen-output" type="text" readonly />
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
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #F8F9FB;
  color: #0F172A;
  font-size: 13px;
}
.sp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #FFFFFF;
  border-bottom: 1px solid #E4E7EC;
}
.sp-header h1 { margin: 0; font-size: 14px; font-weight: 700; }
.sp-header p { margin: 2px 0 0; font-size: 11px; color: #64748B; }
.sp-main { padding: 14px; display: flex; flex-direction: column; gap: 14px; }
.btn-primary {
  background: #1E40AF; color: #FFFFFF; border: none; border-radius: 6px;
  padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer;
}
.btn-primary:hover { background: #1D3A9A; }
.btn-secondary {
  flex: 1; background: #FFFFFF; color: #0F172A; border: 1px solid #D8DEE6;
  border-radius: 6px; padding: 6px 8px; font-size: 12px; font-weight: 500; cursor: pointer;
}
.btn-secondary:hover { background: #F1F3F6; }
.board-row { display: flex; gap: 8px; align-items: stretch; }
.eval-bar {
  position: relative; width: 24px; border-radius: 5px; overflow: hidden;
  background: #1E242E; border: 1px solid #D8DEE6; display: flex; flex-direction: column; justify-content: flex-end;
}
.eval-white { width: 100%; background: #FFFFFF; transition: height 220ms ease; }
.eval-label {
  position: absolute; left: 0; right: 0; bottom: 4px; text-align: center;
  font-family: ui-monospace, monospace; font-size: 9px; font-weight: 700; color: #0F172A;
}
.chess-board {
  flex: 1; aspect-ratio: 1; display: grid; grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr); border: 1px solid #D8DEE6; border-radius: 6px; overflow: hidden;
}
.sq { display: flex; align-items: center; justify-content: center; font-size: 24px; line-height: 1; user-select: none; }
.sq.light { background: #F3EFE6; }
.sq.dark { background: #B5C2B7; }
.toolbar { display: flex; gap: 6px; }
.panel-section { border-top: 1px solid #E4E7EC; padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }
.section-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.section-head h2 { margin: 0; font-size: 12px; font-weight: 600; }
.mono-muted { font-family: ui-monospace, monospace; font-size: 11px; color: #64748B; font-variant-numeric: tabular-nums; }
.pv-list { border: 1px solid #E4E7EC; border-radius: 6px; background: #FFFFFF; overflow: hidden; }
.pv-row { display: flex; gap: 10px; padding: 7px 10px; border-bottom: 1px solid #EEF0F4; font-family: ui-monospace, monospace; font-size: 11px; }
.pv-row:last-child { border-bottom: none; }
.pv-score { font-weight: 700; width: 46px; color: #15803D; }
.empty-row { padding: 10px; color: #64748B; font-size: 12px; }
textarea, input[type="text"] {
  width: 100%; font-family: ui-monospace, monospace; font-size: 11px;
  border: 1px solid #D8DEE6; border-radius: 6px; padding: 7px 9px; background: #FFFFFF; color: #0F172A;
}
.btn-group { display: flex; gap: 10px; }
.link-btn { background: none; border: none; color: #1E40AF; font-size: 11px; font-weight: 600; cursor: pointer; padding: 0; }
.saved-list { display: flex; flex-direction: column; gap: 6px; }
.saved-item {
  display: flex; justify-content: space-between; align-items: center; gap: 8px;
  padding: 8px 10px; background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 6px;
}
`;

  const sidepanelJs = `// ${safeName} — Side Panel Controller (Native Stockfish UCI + Local Storage)
const HOST_NAME = ${JSON.stringify(safeHost)};
const DEFAULT_DEPTH = ${settings.depth};
const DEFAULT_MULTIPV = ${settings.multiPv};
const DEFAULT_THREADS = ${settings.threads};
const DEFAULT_HASH = ${settings.hashMb};
const STOCKFISH_PATH = ${JSON.stringify(safeStockfishPath)};

const UNICODE_PIECES = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};

let currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let currentPgn = '[Event "GambitLens"]\\n[Site "Chrome Side Panel"]\\n\\n*';
let orientation = 'w';
let analyzing = false;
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

function sendUci(command) {
  chrome.runtime.sendMessage({
    type: 'SEND_UCI',
    hostName: HOST_NAME,
    stockfishPath: STOCKFISH_PATH,
    command,
  });
}

function startAnalysis() {
  analyzing = true;
  pvMap.clear();
  statusSubtitle.textContent = 'Native Stockfish · Searching depth ' + DEFAULT_DEPTH;
  sendUci('stop');
  sendUci('uci');
  sendUci('setoption name Threads value ' + DEFAULT_THREADS);
  sendUci('setoption name Hash value ' + DEFAULT_HASH);
  sendUci('setoption name MultiPV value ' + DEFAULT_MULTIPV);
  sendUci('position fen ' + currentFen);
  sendUci('go depth ' + DEFAULT_DEPTH);
}

function stopAnalysis() {
  analyzing = false;
  sendUci('stop');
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
    score.className = 'pv-score';
    score.textContent = line.scoreText;
    const moves = document.createElement('span');
    moves.textContent = 'd' + line.depth + ' · ' + line.pv;
    row.appendChild(score);
    row.appendChild(moves);
    pvList.appendChild(row);
  }
  const top = sorted[0];
  evalLabel.textContent = top.scoreText;
  evalWhite.style.height = top.whitePct + '%';
}

function buildPgnFromScan(data) {
  const moves = (data.movesSan || [])
    .map((m, i) => (i % 2 === 0 ? Math.floor(i / 2) + 1 + '. ' + m : m))
    .join(' ');
  return [
    '[Event "' + (data.title || 'Webpage Scan') + '"]',
    '[Site "' + (data.site || 'Web') + '"]',
    '[SetUp "1"]',
    '[FEN "' + data.fen + '"]',
    '',
    moves ? moves + ' *' : '*',
  ].join('\\n');
}

function applyScannedData(data) {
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
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'saved-item';
      const label = document.createElement('span');
      label.textContent = item.title;
      const loadBtn = document.createElement('button');
      loadBtn.className = 'link-btn';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => {
        currentFen = item.fen;
        currentPgn = item.pgn;
        renderBoard(currentFen);
        startAnalysis();
      });
      card.appendChild(label);
      card.appendChild(loadBtn);
      savedList.appendChild(card);
    }
  });
}

document.getElementById('btn-scan').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'TRIGGER_SCAN' }, (res) => {
    if (!res || !res.ok) {
      statusSubtitle.textContent = (res && res.error) || 'No chessboard detected on active tab.';
    }
  });
});

document.getElementById('btn-analyze').addEventListener('click', startAnalysis);
document.getElementById('btn-stop').addEventListener('click', stopAnalysis);
document.getElementById('btn-flip').addEventListener('click', () => {
  orientation = orientation === 'w' ? 'b' : 'w';
  renderBoard(currentFen);
});
document.getElementById('btn-copy-pgn').addEventListener('click', () => {
  navigator.clipboard.writeText(currentPgn);
});
document.getElementById('btn-copy-fen').addEventListener('click', () => {
  navigator.clipboard.writeText(currentFen);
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
  if (msg.type === 'SCANNED_POSITION' && msg.payload) {
    applyScannedData(msg.payload);
  } else if (msg.type === 'COMMAND_TOGGLE_ENGINE') {
    if (analyzing) stopAnalysis(); else startAnalysis();
  } else if (msg.type === 'COMMAND_FLIP_BOARD') {
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard(currentFen);
  } else if (msg.type === 'NATIVE_STATUS' && !msg.connected) {
    statusSubtitle.textContent = 'Native Host offline · ' + (msg.error || 'Run install script');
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
      if (mate) {
        const mVal = Number(mate) * side;
        scoreText = mVal > 0 ? 'M' + mVal : '-M' + Math.abs(mVal);
        whitePct = mVal > 0 ? 96 : 4;
      } else if (cp) {
        const cpVal = Number(cp) * side;
        scoreText = (cpVal >= 0 ? '+' : '') + (cpVal / 100).toFixed(2);
        whitePct = Math.max(5, Math.min(95, 50 + cpVal / 18));
      }
      pvMap.set(multipv, { multipv, depth, scoreText, whitePct, pv: pv.split(' ').slice(0, 6).join(' ') });
      renderPvLines();
    }
  }
});

renderBoard(currentFen);
loadSavedPositions();
`;

  const hostPathDisplay =
    settings.hostOs === 'windows'
      ? 'C:\\\\GambitLens\\\\native-host\\\\stockfish_host.bat'
      : '/ABSOLUTE/PATH/TO/native-host/stockfish_host.py';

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
${safeName} Native Messaging <-> Local Stockfish UCI Bridge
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


def send_message(payload: dict) -> None:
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


def resolve_binary(override_path: str | None) -> str:
    candidates = [
        override_path,
        os.environ.get("STOCKFISH_PATH"),
        DEFAULT_STOCKFISH_PATH,
        shutil.which("stockfish"),
        "/opt/homebrew/bin/stockfish",
        "/usr/local/bin/stockfish",
        "/usr/games/stockfish",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return DEFAULT_STOCKFISH_PATH


def main() -> None:
    proc = None
    active_bin = None

    def ensure_engine(override_path=None):
        nonlocal proc, active_bin
        target = resolve_binary(override_path)
        if proc and proc.poll() is None and active_bin == target:
            return proc
        if proc and proc.poll() is None:
            proc.terminate()
        if not os.path.isfile(target):
            send_message({"error": f"Stockfish binary not found at: {target}"})
            return None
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
            assert engine_proc.stdout is not None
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
EXT_ID="${safeExtId}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BRIDGE_PATH="$SCRIPT_DIR/stockfish_host.py"

chmod +x "$BRIDGE_PATH"

if [[ "$(uname -s)" == "Darwin" ]]; then
  TARGET_DIRS=(
    "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
    "$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
    "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
  )
else
  TARGET_DIRS=(
    "$HOME/.config/google-chrome/NativeMessagingHosts"
    "$HOME/.config/chromium/NativeMessagingHosts"
    "$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts"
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
  echo "Registered native host in: $DIR/$HOST_NAME.json"
done

echo "Done! Reload ${safeName} in chrome://extensions and open the Side Panel."
`;

  const stockfishHostBat = `@echo off
python "%~dp0stockfish_host.py" %*
`;

  const installWinBat = `@echo off
setlocal
set HOST_NAME=${safeHost}
set EXT_ID=${safeExtId}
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
echo Registered %HOST_NAME% in Windows Registry for Chrome!
pause
`;

  const readmeMd = `# ${safeName} — Chrome Side Panel Chess Scanner & Native Stockfish

## 1. Load the Extension in Chrome
1. Unzip this archive to a permanent folder on your machine.
2. Open Chrome and navigate to \`chrome://extensions\`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the \`extension/\` folder.
5. Copy the generated 32-character **Extension ID** shown on the extension card.

## 2. Install Local Stockfish
- **macOS (Homebrew)**: \`brew install stockfish\`
- **Linux (Ubuntu/Debian)**: \`sudo apt install stockfish\`
- **Windows**: Download the official binary from stockfishchess.org and note its path.

## 3. Register the Native Messaging Host
1. Verify your Extension ID and Stockfish binary path inside \`native-host/\` (or re-export from GambitLens Studio with your exact ID).
2. **macOS / Linux**: Run \`bash native-host/install_macos_linux.sh\`
3. **Windows**: Double-click \`native-host/install_windows.bat\`

## 4. Scan & Analyze
- Open any Lichess, Chess.com, or chess blog tab.
- Click the **${safeName}** toolbar icon to open the Chrome Side Panel.
- Press \`Alt+Shift+S\` or right-click the page and select **Scan Chess Position to Side Panel**.
`;

  return [
    {
      path: 'extension/manifest.json',
      group: 'extension',
      language: 'json',
      summary: 'Manifest V3 configuration with sidePanel, nativeMessaging, contextMenus, storage, and keyboard commands.',
      content: manifestJson,
    },
    {
      path: 'extension/background.js',
      group: 'extension',
      language: 'javascript',
      summary: 'MV3 service worker managing persistent chrome.runtime.connectNative Stockfish ports, shortcuts, and context menus.',
      content: backgroundJs,
    },
    {
      path: 'extension/content.js',
      group: 'extension',
      language: 'javascript',
      summary: 'Active-tab DOM chess position scanner for Lichess, Chess.com, generic boards, and FEN/PGN blocks.',
      content: contentJs,
    },
    {
      path: 'extension/sidepanel.html',
      group: 'extension',
      language: 'html',
      summary: 'Chrome Side Panel markup for the board, eval bar, Multi-PV engine lines, PGN export, and local library.',
      content: sidepanelHtml,
    },
    {
      path: 'extension/sidepanel.css',
      group: 'extension',
      language: 'css',
      summary: 'Clean crisp light studio stylesheet scoped for the Chrome Side Panel viewport.',
      content: sidepanelCss,
    },
    {
      path: 'extension/sidepanel.js',
      group: 'extension',
      language: 'javascript',
      summary: 'Side Panel controller driving native Stockfish UCI streaming and chrome.storage.local persistence.',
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
      summary: 'Zero-dependency Python 3 stdio bridge translating Chrome Native Messaging JSON frames to Stockfish UCI.',
      content: stockfishHostPy,
    },
    {
      path: 'native-host/install_macos_linux.sh',
      group: 'native-host',
      language: 'bash',
      summary: 'macOS & Linux installer script registering the native host for Chrome, Chromium, and Brave.',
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
      summary: 'Step-by-step Load Unpacked and Native Stockfish registration guide.',
      content: readmeMd,
    },
  ];
}
