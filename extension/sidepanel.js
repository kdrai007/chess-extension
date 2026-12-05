// GambitLens — Side Panel Controller (Native Stockfish UCI + Local Storage)
const HOST_NAME = "com.gambitlens.stockfish";
const DEFAULT_THREADS = 4;
const DEFAULT_HASH = 256;
const DEFAULT_MULTIPV = 3;

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function buildPieceSvg(pieceChar) {
  const isWhite = pieceChar === pieceChar.toUpperCase();
  const type = pieceChar.toUpperCase();
  const fill = isWhite ? '#FFFFFF' : '#1E242E';
  const stroke = isWhite ? '#1E242E' : '#0B0F17';
  const detail = isWhite ? '#1E242E' : '#E2E8F0';

  if (type === 'P') {
    return (
      '<svg viewBox="0 0 45 45" aria-hidden="true">' +
      '<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="' +
      fill + '" stroke="' + stroke + '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>' +
      (!isWhite ? '<path d="M14.5 36.5h16" stroke="' + detail + '" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>' : '') +
      '</svg>'
    );
  }
  if (type === 'R') {
    return (
      '<svg viewBox="0 0 45 45" aria-hidden="true">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/>' +
      '<path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>' +
      '</g><g stroke="' + detail + '" stroke-width="1.2" stroke-linecap="round" opacity="' + (isWhite ? '0.65' : '0.5') + '">' +
      '<path d="M14 17h17M14 29.5h17M12.5 32h20"/></g></svg>'
    );
  }
  if (type === 'N') {
    return (
      '<svg viewBox="0 0 45 45" aria-hidden="true">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>' +
      '<path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/>' +
      '</g><circle cx="15" cy="15.5" r="1.2" fill="' + detail + '"/>' +
      '<path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39" fill="none" stroke="' +
      detail + '" stroke-width="1.15" opacity="' + (isWhite ? '0.45' : '0.55') + '"/></svg>'
    );
  }
  if (type === 'B') {
    return (
      '<svg viewBox="0 0 45 45" aria-hidden="true">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/>' +
      '<path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>' +
      '<circle cx="22.5" cy="8" r="2.5"/></g>' +
      '<path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke="' +
      detail + '" stroke-width="1.4" stroke-linecap="round" opacity="' + (isWhite ? '0.85' : '0.65') + '"/></svg>'
    );
  }
  if (type === 'Q') {
    return (
      '<svg viewBox="0 0 45 45" aria-hidden="true">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/>' +
      '<circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/>' +
      '<path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/>' +
      '<path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>' +
      '</g><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="' +
      detail + '" stroke-width="1.25" stroke-linecap="round" opacity="' + (isWhite ? '0.7' : '0.55') + '"/></svg>'
    );
  }
  return (
    '<svg viewBox="0 0 45 45" aria-hidden="true">' +
    '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M22.5 11.63V6M20 8h5" fill="none"/>' +
    '<path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>' +
    '<path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>' +
    '</g><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke="' +
    detail + '" stroke-width="1.25" stroke-linecap="round" opacity="' + (isWhite ? '0.75' : '0.55') + '"/></svg>'
  );
}

let currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let currentPgn = '[Event "GambitLens"]\n[Site "Chrome Side Panel"]\n\n*';
let orientation = 'w';
let analyzing = false;
let activeStockfishPath = "/home/kdrai/.local/bin/stockfish/stockfish-linux-x86-64-universal";
let activeDepth = 18;
const pvMap = new Map();

const boardGridEl = document.getElementById('board-grid');
const boardArrowsEl = document.getElementById('board-arrows');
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

function squareCenter(square) {
  if (!/^[a-h][1-8]$/.test(square)) return null;
  const fileIdx = square.charCodeAt(0) - 97;
  const rankIdx = 8 - Number(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function renderBoardArrows() {
  const sorted = Array.from(pvMap.values()).sort((a, b) => a.multipv - b.multipv);
  const arrows = sorted
    .slice(0, DEFAULT_MULTIPV)
    .map((line, index) => {
      const firstMove = (line.pv || '').split(' ')[0] || '';
      if (firstMove.length < 4) return null;
      return {
        from: firstMove.slice(0, 2),
        to: firstMove.slice(2, 4),
        primary: index === 0,
      };
    })
    .filter(Boolean);

  if (arrows.length === 0) {
    boardArrowsEl.innerHTML = '';
    return;
  }

  let svgMarkup =
    '<defs>' +
    '<marker id="arrow-head-primary" markerWidth="4.2" markerHeight="4.2" refX="2.7" refY="2.1" orient="auto">' +
    '<polygon points="0 0, 4.2 2.1, 0 4.2" fill="#1E40AF" fill-opacity="0.82"/>' +
    '</marker>' +
    '<marker id="arrow-head-secondary" markerWidth="4.2" markerHeight="4.2" refX="2.7" refY="2.1" orient="auto">' +
    '<polygon points="0 0, 4.2 2.1, 0 4.2" fill="#0F766E" fill-opacity="0.48"/>' +
    '</marker>' +
    '</defs>';

  for (const arrow of arrows) {
    const p1 = squareCenter(arrow.from);
    const p2 = squareCenter(arrow.to);
    if (!p1 || !p2) continue;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const shorten = 22;
    const x2 = p2.x - (dx / len) * shorten;
    const y2 = p2.y - (dy / len) * shorten;
    svgMarkup +=
      '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + x2 + '" y2="' + y2 +
      '" stroke="' + (arrow.primary ? '#1E40AF' : '#0F766E') +
      '" stroke-opacity="' + (arrow.primary ? '0.82' : '0.45') +
      '" stroke-width="' + (arrow.primary ? '15' : '11') +
      '" stroke-linecap="round" marker-end="url(#' +
      (arrow.primary ? 'arrow-head-primary' : 'arrow-head-secondary') + ')"/>';
  }
  boardArrowsEl.innerHTML = svgMarkup;
}

function renderBoard(fen) {
  const placement = (fen.split(' ')[0] || '').split('/');
  const grid = [];
  for (let r = 0; r < 8; r++) {
    const row = [];
    for (const ch of (placement[r] || '8')) {
      if (/\d/.test(ch)) {
        for (let k = 0; k < Number(ch); k++) row.push('');
      } else {
        row.push(ch);
      }
    }
    grid.push(row);
  }
  const rows = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const cols = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];

  boardGridEl.innerHTML = '';
  rows.forEach((r, visualRow) => {
    cols.forEach((c, visualCol) => {
      const sq = document.createElement('div');
      sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');

      if (visualCol === 0) {
        const rankLabel = document.createElement('span');
        rankLabel.className = 'coord-rank';
        rankLabel.textContent = RANKS[r];
        sq.appendChild(rankLabel);
      }
      if (visualRow === 7) {
        const fileLabel = document.createElement('span');
        fileLabel.className = 'coord-file';
        fileLabel.textContent = FILES[c];
        sq.appendChild(fileLabel);
      }

      const piece = grid[r][c];
      if (piece && /^[KQRBNPkqrbnp]$/.test(piece)) {
        const wrap = document.createElement('div');
        wrap.className = 'piece-wrap';
        wrap.innerHTML = buildPieceSvg(piece);
        sq.appendChild(wrap);
      }
      boardGridEl.appendChild(sq);
    });
  });
  fenOut.value = fen;
  pgnOut.value = currentPgn;
  renderBoardArrows();
}

function startAnalysis() {
  analyzing = true;
  pvMap.clear();
  renderBoardArrows();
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
  renderBoardArrows();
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
    return headers.join('\n') + '\n\n' + moves + ' *';
  }

  headers.push('[SetUp "1"]');
  headers.push('[FEN "' + data.fen + '"]');
  return headers.join('\n') + '\n\n*';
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
      const depth = Number((line.match(/\bdepth\s+(\d+)/) || [])[1] || 0);
      const multipv = Number((line.match(/\bmultipv\s+(\d+)/) || [])[1] || 1);
      const cp = (line.match(/\bscore\s+cp\s+(-?\d+)/) || [])[1];
      const mate = (line.match(/\bscore\s+mate\s+(-?\d+)/) || [])[1];
      const pv = (line.match(/\bpv\s+(.+)$/) || [])[1] || '';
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
