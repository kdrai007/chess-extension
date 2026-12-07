// GambitLens — Interactive Side Panel Controller (Legal Moves, Board Editor, Book OCR & Native Stockfish UCI)
const HOST_NAME = "com.gambitlens.stockfish";
const DEFAULT_THREADS = 4;
const DEFAULT_HASH = 256;
const DEFAULT_MULTIPV = 3;
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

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

let game = new window.GambitChess(START_FEN);
let rootFen = START_FEN;
let moveHistory = [];
let plyIndex = 0;
let scanMeta = { title: 'GambitLens', site: 'Chrome Side Panel', fromStartPos: true };

let orientation = 'w';
let analyzing = false;
let activeSearchId = 0;
let lastBestDepth = 0;
let selectedSquare = null;
let dragFrom = null;
let pendingPromotion = null;
let editMode = false;
let palettePiece = 'Q';

let activeStockfishPath = '';
let activeDepth = 18;
let activeGeminiKey = '';
const pvMap = new Map();

const ARROW_COLORS = {
  green: '#16A34A',
  red: '#DC2626',
  blue: '#2563EB',
  amber: '#D97706',
};
const userArrows = new Map();
const userHighlights = new Map();
let rightDragFrom = null;
let rightDragCurrent = null;
let rightDragColor = 'green';

const cropStorage = chrome.storage.session || chrome.storage.local;

const evalBarEl = document.getElementById('eval-bar');
const boardEl = document.getElementById('board');
const boardGridEl = document.getElementById('board-grid');
const boardArrowsEl = document.getElementById('board-arrows');
const promoPickerEl = document.getElementById('promo-picker');
const turnBadgeEl = document.getElementById('turn-badge');
const btnNavStart = document.getElementById('btn-nav-start');
const btnNavPrev = document.getElementById('btn-nav-prev');
const btnNavNext = document.getElementById('btn-nav-next');
const btnNavEnd = document.getElementById('btn-nav-end');
const btnEdit = document.getElementById('btn-edit');
const editorPanelEl = document.getElementById('editor-panel');
const piecePaletteEl = document.getElementById('piece-palette');
const btnTurnToggle = document.getElementById('btn-turn-toggle');
const pgnMovesEl = document.getElementById('pgn-moves');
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
const cfgGeminiInput = document.getElementById('cfg-gemini-key');

function currentFen() {
  return game.fen();
}

function rebuildPgn() {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    '[Event "' + String(scanMeta.title || 'GambitLens').replace(/"/g, "'") + '"]',
    '[Site "' + String(scanMeta.site || 'Chrome Side Panel').replace(/"/g, "'") + '"]',
    '[Date "' + today + '"]',
    '[White "White"]',
    '[Black "Black"]',
    '[Result "*"]',
  ];

  const rootParts = rootFen.split(' ');
  const startParts = START_FEN.split(' ');
  const isStdRoot =
    rootParts[0] === startParts[0] &&
    rootParts[1] === 'w' &&
    rootParts[2] === 'KQkq' &&
    rootParts[3] === '-' &&
    (Number(rootParts[5]) || 1) === 1;
  if (!isStdRoot) {
    headers.push('[SetUp "1"]');
    headers.push('[FEN "' + rootFen + '"]');
  }

  const activeMoves = moveHistory;
  if (activeMoves.length === 0) {
    return headers.join('\n') + '\n\n*';
  }

  const startTurn = rootParts[1] === 'b' ? 'b' : 'w';
  const startMoveNum = Math.max(1, Number(rootParts[5]) || 1);
  const tokens = [];
  let moveNum = startMoveNum;
  let turn = startTurn;

  for (let i = 0; i < activeMoves.length; i++) {
    if (turn === 'w') {
      tokens.push(moveNum + '. ' + activeMoves[i].san);
      turn = 'b';
    } else {
      if (i === 0) {
        tokens.push(moveNum + '... ' + activeMoves[i].san);
      } else {
        tokens.push(activeMoves[i].san);
      }
      turn = 'w';
      moveNum++;
    }
  }
  return headers.join('\n') + '\n\n' + tokens.join(' ') + ' *';
}

function renderPgnMoves() {
  pgnMovesEl.innerHTML = '';
  if (moveHistory.length === 0) {
    pgnMovesEl.classList.add('hidden');
    return;
  }
  pgnMovesEl.classList.remove('hidden');

  const rootParts = rootFen.split(' ');
  let moveNum = Math.max(1, Number(rootParts[5]) || 1);
  let turn = rootParts[1] === 'b' ? 'b' : 'w';

  for (let i = 0; i < moveHistory.length; i++) {
    if (turn === 'w') {
      const numSpan = document.createElement('span');
      numSpan.className = 'pgn-move-num';
      numSpan.textContent = moveNum + '.';
      pgnMovesEl.appendChild(numSpan);
      turn = 'b';
    } else {
      if (i === 0) {
        const numSpan = document.createElement('span');
        numSpan.className = 'pgn-move-num';
        numSpan.textContent = moveNum + '...';
        pgnMovesEl.appendChild(numSpan);
      }
      turn = 'w';
      moveNum++;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pgn-move-btn' + (plyIndex === i + 1 ? ' active' : '');
    btn.textContent = moveHistory[i].san;
    btn.title = 'Jump to ply ' + (i + 1);
    btn.addEventListener('click', () => jumpToPly(i + 1));
    pgnMovesEl.appendChild(btn);
  }
  const activeBtn = pgnMovesEl.querySelector('.pgn-move-btn.active');
  if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
    activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function squareCenter(square) {
  if (!/^[a-h][1-8]$/.test(square)) return null;
  const fileIdx = square.charCodeAt(0) - 97;
  const rankIdx = 8 - Number(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function getArrowColorFromEvent(e) {
  if (e.shiftKey) return 'red';
  if (e.altKey) return 'blue';
  if (e.ctrlKey || e.metaKey) return 'amber';
  return 'green';
}

function squareFromClientPoint(clientX, clientY) {
  const rect = boardGridEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
    return null;
  }
  const visualCol = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
  const visualRow = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
  const c = orientation === 'w' ? visualCol : 7 - visualCol;
  const r = orientation === 'w' ? visualRow : 7 - visualRow;
  return FILES[c] + RANKS[r];
}

function clearUserAnnotations(shouldRender = true) {
  const hadAny = userArrows.size > 0 || userHighlights.size > 0 || rightDragFrom !== null;
  userArrows.clear();
  userHighlights.clear();
  rightDragFrom = null;
  rightDragCurrent = null;
  if (hadAny && shouldRender) {
    renderBoardArrows();
  }
}

function toggleUserHighlight(sq, color) {
  if (userHighlights.get(sq) === color) {
    userHighlights.delete(sq);
  } else {
    userHighlights.set(sq, color);
  }
}

function toggleUserArrow(from, to, color) {
  const key = from + '->' + to;
  const existing = userArrows.get(key);
  if (existing && existing.color === color) {
    userArrows.delete(key);
  } else {
    userArrows.set(key, { from, to, color });
  }
}

function buildArrowLineMarkup(from, to, stroke, opacity, width, markerId) {
  const p1 = squareCenter(from);
  const p2 = squareCenter(to);
  if (!p1 || !p2) return '';
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const shorten = 22;
  const x2 = p2.x - (dx / len) * shorten;
  const y2 = p2.y - (dy / len) * shorten;
  return (
    '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + stroke +
    '" stroke-opacity="' + opacity +
    '" stroke-width="' + width +
    '" stroke-linecap="round" marker-end="url(#' + markerId + ')"/>'
  );
}

function renderBoardArrows() {
  if (editMode) {
    boardArrowsEl.innerHTML = '';
    return;
  }
  const sorted = Array.from(pvMap.values()).sort((a, b) => a.multipv - b.multipv);
  const engineArrows = sorted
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

  const hasPreview = Boolean(rightDragFrom && rightDragCurrent);
  if (engineArrows.length === 0 && userArrows.size === 0 && userHighlights.size === 0 && !hasPreview) {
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
    '</marker>';

  for (const [name, hex] of Object.entries(ARROW_COLORS)) {
    svgMarkup +=
      '<marker id="user-head-' + name + '" markerWidth="4.2" markerHeight="4.2" refX="2.7" refY="2.1" orient="auto">' +
      '<polygon points="0 0, 4.2 2.1, 0 4.2" fill="' + hex + '" fill-opacity="0.86"/>' +
      '</marker>' +
      '<marker id="user-preview-' + name + '" markerWidth="4.2" markerHeight="4.2" refX="2.7" refY="2.1" orient="auto">' +
      '<polygon points="0 0, 4.2 2.1, 0 4.2" fill="' + hex + '" fill-opacity="0.52"/>' +
      '</marker>';
  }
  svgMarkup += '</defs>';

  for (const [sq, color] of userHighlights.entries()) {
    const c = squareCenter(sq);
    const hex = ARROW_COLORS[color] || ARROW_COLORS.green;
    if (!c) continue;
    svgMarkup +=
      '<circle cx="' + c.x + '" cy="' + c.y + '" r="41" fill="none" stroke="' + hex +
      '" stroke-width="6.5" stroke-opacity="0.78"/>';
  }

  for (const arrow of engineArrows) {
    svgMarkup += buildArrowLineMarkup(
      arrow.from,
      arrow.to,
      arrow.primary ? '#1E40AF' : '#0F766E',
      arrow.primary ? '0.82' : '0.45',
      arrow.primary ? '15' : '11',
      arrow.primary ? 'arrow-head-primary' : 'arrow-head-secondary'
    );
  }

  for (const arrow of userArrows.values()) {
    const hex = ARROW_COLORS[arrow.color] || ARROW_COLORS.green;
    svgMarkup += buildArrowLineMarkup(
      arrow.from,
      arrow.to,
      hex,
      '0.84',
      '14',
      'user-head-' + (ARROW_COLORS[arrow.color] ? arrow.color : 'green')
    );
  }

  if (hasPreview) {
    const cname = ARROW_COLORS[rightDragColor] ? rightDragColor : 'green';
    const hex = ARROW_COLORS[cname];
    if (rightDragCurrent === rightDragFrom) {
      const c = squareCenter(rightDragFrom);
      if (c) {
        svgMarkup +=
          '<circle cx="' + c.x + '" cy="' + c.y + '" r="41" fill="none" stroke="' + hex +
          '" stroke-width="6.5" stroke-opacity="0.52"/>';
      }
    } else {
      svgMarkup += buildArrowLineMarkup(
        rightDragFrom,
        rightDragCurrent,
        hex,
        '0.52',
        '14',
        'user-preview-' + cname
      );
    }
  }

  boardArrowsEl.innerHTML = svgMarkup;
}

function updateTurnAndNav() {
  const legalCount = game.legalMoves().length;
  const inCheck = game.inCheck();
  if (editMode) {
    turnBadgeEl.textContent = 'Editing · ' + (game.turn === 'w' ? 'White' : 'Black') + ' to move';
  } else if (legalCount === 0) {
    turnBadgeEl.textContent = inCheck
      ? 'Checkmate · ' + (game.turn === 'w' ? 'Black' : 'White') + ' wins'
      : 'Stalemate';
  } else {
    turnBadgeEl.textContent =
      (game.turn === 'w' ? 'White to move' : 'Black to move') + (inCheck ? ' · Check' : '');
  }

  btnTurnToggle.textContent = 'Turn: ' + (game.turn === 'w' ? 'White' : 'Black');
  btnNavStart.disabled = plyIndex <= 0;
  btnNavPrev.disabled = plyIndex <= 0;
  btnNavNext.disabled = plyIndex >= moveHistory.length;
  btnNavEnd.disabled = plyIndex >= moveHistory.length;
}

function cancelPromotionPicker() {
  pendingPromotion = null;
  promoPickerEl.classList.add('hidden');
  selectedSquare = null;
  dragFrom = null;
}

promoPickerEl.addEventListener('click', (e) => {
  if (e.target === promoPickerEl) {
    cancelPromotionPicker();
    renderBoard();
  }
});

function showPromotionPicker(fromSq, toSq) {
  pendingPromotion = { fromSq, toSq };
  const isWhite = game.turn === 'w';
  const choices = ['q', 'r', 'b', 'n'];
  promoPickerEl.innerHTML = '';
  for (const pr of choices) {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.title = 'Promote to ' + pr.toUpperCase();
    btn.innerHTML = buildPieceSvg(isWhite ? pr.toUpperCase() : pr);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pending = pendingPromotion;
      pendingPromotion = null;
      promoPickerEl.classList.add('hidden');
      if (pending) executeMove(pending.fromSq, pending.toSq, pr);
    });
    promoPickerEl.appendChild(btn);
  }
  promoPickerEl.classList.remove('hidden');
}

function executeMoveSequence(uciList) {
  if (!Array.isArray(uciList) || uciList.length === 0) return false;
  if (plyIndex < moveHistory.length) {
    moveHistory = moveHistory.slice(0, plyIndex);
  }
  let moved = 0;
  for (const uci of uciList) {
    if (!uci || uci.length < 4) break;
    const result = game.move(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    if (!result) break;
    moveHistory.push({
      from: result.from,
      to: result.to,
      uci: result.uci,
      san: result.san,
      fen: result.fen,
    });
    moved++;
  }
  if (moved === 0) return false;
  plyIndex = moveHistory.length;
  selectedSquare = null;
  dragFrom = null;
  clearUserAnnotations(false);
  renderBoard();
  startAnalysis();
  return true;
}

function executeMove(fromSq, toSq, promotion) {
  const result = game.move(fromSq, toSq, promotion);
  if (!result) return false;

  if (plyIndex < moveHistory.length) {
    moveHistory = moveHistory.slice(0, plyIndex);
  }
  moveHistory.push({
    from: result.from,
    to: result.to,
    uci: result.uci,
    san: result.san,
    fen: result.fen,
  });
  plyIndex = moveHistory.length;
  selectedSquare = null;
  dragFrom = null;
  clearUserAnnotations(false);
  renderBoard();
  startAnalysis();
  return true;
}

function tryUserMove(fromSq, toSq) {
  const legal = game.legalMoves(fromSq).filter((m) => m.to === toSq);
  if (legal.length === 0) return false;
  if (legal.some((m) => m.promotion)) {
    showPromotionPicker(fromSq, toSq);
    return true;
  }
  return executeMove(fromSq, toSq);
}

function handleSquareClick(sq) {
  if (editMode) {
    const r = RANKS.indexOf(sq[1]);
    const c = FILES.indexOf(sq[0]);
    if (r < 0 || c < 0) return;
    game.grid[r][c] = palettePiece ? (game.grid[r][c] === palettePiece ? null : palettePiece) : null;
    rootFen = game.fen();
    moveHistory = [];
    plyIndex = 0;
    pvMap.clear();
    renderBoard();
    return;
  }

  const pieceInfo = game.get(sq);
  if (selectedSquare && game.legalMoves(selectedSquare).some((m) => m.to === sq)) {
    tryUserMove(selectedSquare, sq);
    return;
  }
  if (selectedSquare === sq) {
    selectedSquare = null;
    renderBoard();
    return;
  }
  if (pieceInfo && pieceInfo.color === game.turn) {
    selectedSquare = sq;
  } else {
    selectedSquare = null;
  }
  renderBoard();
}

function clearDragHints() {
  boardGridEl.querySelectorAll('.drag-hint').forEach((el) => el.remove());
  boardGridEl.querySelectorAll('.sq.selected').forEach((el) => {
    if (!selectedSquare || el.dataset.sq !== selectedSquare) {
      el.classList.remove('selected');
    }
  });
}

function showDragHints(originSq) {
  clearDragHints();
  const targets = new Set(game.legalMoves(originSq).map((m) => m.to));
  boardGridEl.querySelectorAll('.sq').forEach((sqEl) => {
    const sqName = sqEl.dataset.sq;
    if (sqName === originSq) sqEl.classList.add('selected');
    if (targets.has(sqName)) {
      const hint = document.createElement('span');
      hint.className = (game.get(sqName) ? 'legal-capture' : 'legal-dot') + ' drag-hint';
      sqEl.appendChild(hint);
    }
  });
}

function updateCastlingButtons() {
  document.querySelectorAll('.castle-btn').forEach((btn) => {
    const flag = btn.dataset.castle;
    btn.classList.toggle('active', Boolean(game.castling && game.castling[flag]));
  });
}

function renderBoard() {
  const rows = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const cols = orientation === 'w' ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];

  evalBarEl.classList.toggle('flipped', orientation === 'b');

  const lastMove = plyIndex > 0 ? moveHistory[plyIndex - 1] : null;
  const activeOrigin = !editMode ? (dragFrom || selectedSquare) : null;
  const legalTargets = new Set(
    activeOrigin ? game.legalMoves(activeOrigin).map((m) => m.to) : []
  );
  const checkedSq = !editMode ? game.checkedKingSquare() : null;

  boardGridEl.innerHTML = '';
  rows.forEach((r, visualRow) => {
    cols.forEach((c, visualCol) => {
      const sqName = FILES[c] + RANKS[r];
      const sq = document.createElement('div');
      sq.dataset.sq = sqName;
      const isLast = lastMove && (lastMove.from === sqName || lastMove.to === sqName);
      const isSelected = !editMode && selectedSquare === sqName;

      sq.className =
        'sq ' +
        ((r + c) % 2 === 0 ? 'light' : 'dark') +
        (isLast ? ' last-move' : '') +
        (isSelected ? ' selected' : '');

      sq.addEventListener('click', () => handleSquareClick(sqName));
      sq.addEventListener('dragover', (e) => {
        if (!editMode && dragFrom) e.preventDefault();
      });
      sq.addEventListener('drop', (e) => {
        if (!dragFrom) return;
        e.preventDefault();
        if (editMode) return;
        const src = e.dataTransfer.getData('text/plain') || dragFrom;
        dragFrom = null;
        clearDragHints();
        if (src && src !== sqName) {
          tryUserMove(src, sqName);
        }
      });

      if (checkedSq === sqName) {
        const chk = document.createElement('div');
        chk.className = 'sq-check';
        sq.appendChild(chk);
      }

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

      const piece = game.grid[r][c];
      if (piece && /^[KQRBNPkqrbnp]$/.test(piece)) {
        const wrap = document.createElement('div');
        const pieceColor = piece === piece.toUpperCase() ? 'w' : 'b';
        const canDrag = !editMode && pieceColor === game.turn;
        wrap.className = 'piece-wrap' + (canDrag ? ' draggable' : '');
        wrap.innerHTML = buildPieceSvg(piece);
        if (canDrag) {
          wrap.draggable = true;
          wrap.addEventListener('dragstart', (e) => {
            dragFrom = sqName;
            selectedSquare = sqName;
            e.dataTransfer.setData('text/plain', sqName);
            showDragHints(sqName);
          });
          wrap.addEventListener('dragend', () => {
            dragFrom = null;
            clearDragHints();
          });
        }
        sq.appendChild(wrap);
      }

      if (legalTargets.has(sqName)) {
        const hint = document.createElement('span');
        hint.className = piece ? 'legal-capture' : 'legal-dot';
        sq.appendChild(hint);
      }

      boardGridEl.appendChild(sq);
    });
  });

  fenOut.value = currentFen();
  pgnOut.value = rebuildPgn();
  renderPgnMoves();
  updateCastlingButtons();
  updateTurnAndNav();
  renderBoardArrows();
}

function jumpToPly(targetPly) {
  const clamped = Math.max(0, Math.min(moveHistory.length, targetPly));
  plyIndex = clamped;
  selectedSquare = null;
  clearUserAnnotations(false);
  const targetFen = clamped === 0 ? rootFen : moveHistory[clamped - 1].fen;
  game.load(targetFen);
  renderBoard();
  if (analyzing) startAnalysis();
}

function buildEditorPalette() {
  const items = [
    'K', 'Q', 'R', 'B', 'N', 'P', null,
    'k', 'q', 'r', 'b', 'n', 'p',
  ];
  piecePaletteEl.innerHTML = '';
  for (const code of items) {
    const btn = document.createElement('button');
    btn.className = 'pal-btn' + (palettePiece === code ? ' selected' : '');
    btn.title = code ? code : 'Erase square';
    if (code) {
      btn.innerHTML = buildPieceSvg(code);
    } else {
      btn.textContent = '✕';
    }
    btn.addEventListener('click', () => {
      palettePiece = code;
      buildEditorPalette();
    });
    piecePaletteEl.appendChild(btn);
  }
}

function setEditMode(active) {
  editMode = active;
  selectedSquare = null;
  clearUserAnnotations(false);
  btnEdit.classList.toggle('active', active);
  editorPanelEl.classList.toggle('hidden', !active);
  if (active) {
    buildEditorPalette();
    stopAnalysis();
    statusSubtitle.textContent = 'Board Editor · Tap squares to place or remove pieces';
  }
  renderBoard();
}

function startAnalysis() {
  if (!game.findKing('w') || !game.findKing('b')) {
    statusSubtitle.textContent = 'Need both White and Black kings to analyze';
    return;
  }
  analyzing = true;
  activeSearchId += 1;
  lastBestDepth = 0;
  pvMap.clear();
  renderBoardArrows();
  statusSubtitle.textContent = 'Native Stockfish · Searching depth ' + activeDepth;
  chrome.runtime.sendMessage(
    {
      type: 'ANALYZE_POSITION',
      hostName: HOST_NAME,
      stockfishPath: activeStockfishPath,
      fen: currentFen(),
      depth: activeDepth,
      multiPv: DEFAULT_MULTIPV,
      threads: DEFAULT_THREADS,
      hashMb: DEFAULT_HASH,
      searchId: activeSearchId,
    },
    (res) => {
      if (chrome.runtime.lastError || (res && !res.ok)) {
        analyzing = false;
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
  activeSearchId += 1;
  chrome.runtime.sendMessage({
    type: 'SEND_UCI',
    hostName: HOST_NAME,
    stockfishPath: activeStockfishPath,
    command: 'stop',
  });
  statusSubtitle.textContent = 'Native Stockfish · Paused';
}

function uciTokensToSanItems(uciTokens) {
  const scratch = new window.GambitChess(currentFen());
  const items = [];
  let moveNum = scratch.fullmove;
  let turn = scratch.turn;

  for (let i = 0; i < uciTokens.length && i < 8; i++) {
    const uci = uciTokens[i];
    if (!uci || uci.length < 4) break;
    const mv = scratch.move(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    if (!mv) break;
    let label = mv.san;
    if (turn === 'w') {
      label = moveNum + '. ' + mv.san;
      turn = 'b';
    } else {
      if (i === 0) label = moveNum + '... ' + mv.san;
      turn = 'w';
      moveNum++;
    }
    items.push({ uci: mv.uci, san: mv.san, label });
  }
  return items;
}

function renderPvLines() {
  const sorted = Array.from(pvMap.values()).sort((a, b) => a.multipv - b.multipv);
  if (sorted.length === 0) return;
  pvList.innerHTML = '';
  for (const line of sorted) {
    const row = document.createElement('div');
    row.className = 'pv-row';
    row.title = 'Click a move to play up to it into the PGN';

    const score = document.createElement('span');
    score.className = 'pv-score' + (line.isNegative ? ' neg' : '');
    score.textContent = line.scoreText;

    const movesWrap = document.createElement('div');
    movesWrap.className = 'pv-moves';

    const depthSpan = document.createElement('span');
    depthSpan.className = 'pv-depth';
    depthSpan.textContent = 'd' + line.depth;
    movesWrap.appendChild(depthSpan);

    const sanItems = Array.isArray(line.sanItems) ? line.sanItems : [];
    const uciSeq = sanItems.map((it) => it.uci);

    if (sanItems.length > 0) {
      sanItems.forEach((item, idx) => {
        const mBtn = document.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'pv-move-btn';
        mBtn.textContent = item.label;
        mBtn.title = 'Play up to ' + item.san;
        mBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!editMode) executeMoveSequence(uciSeq.slice(0, idx + 1));
        });
        movesWrap.appendChild(mBtn);
      });
    } else {
      const raw = document.createElement('span');
      raw.textContent = line.pv;
      movesWrap.appendChild(raw);
    }

    row.appendChild(score);
    row.appendChild(movesWrap);

    if (uciSeq.length > 1) {
      const appendBtn = document.createElement('button');
      appendBtn.type = 'button';
      appendBtn.className = 'pv-append-btn';
      appendBtn.textContent = '+Line';
      appendBtn.title = 'Play full follow-up line into PGN';
      appendBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!editMode) executeMoveSequence(uciSeq);
      });
      row.appendChild(appendBtn);
    }

    row.addEventListener('click', () => {
      const firstUci = (line.pv || '').split(' ')[0];
      if (firstUci && firstUci.length >= 4 && !editMode) {
        executeMove(firstUci.slice(0, 2), firstUci.slice(2, 4), firstUci[4]);
      }
    });
    pvList.appendChild(row);
  }
  const top = sorted[0];
  evalLabel.textContent = top.scoreText;
  evalLabel.className = 'eval-label ' + (top.isNegative ? 'light-text' : 'dark-text');
  evalWhite.style.height = top.whitePct + '%';
  renderBoardArrows();
}

function stripNestedPgnParens(text) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') depth++;
    else if (ch === ')') { if (depth > 0) depth--; }
    else if (depth === 0) out += ch;
  }
  return out;
}

function parsePgnInput(rawText) {
  if (!rawText) return null;
  const fenTag = rawText.match(/\[FEN\s+"([^"]+)"\]/i);
  const eventTag = rawText.match(/\[Event\s+"([^"]+)"\]/i);
  const siteTag = rawText.match(/\[Site\s+"([^"]+)"\]/i);
  let stripped = rawText
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\r\n]*/g, ' ');
  stripped = stripNestedPgnParens(stripped);

  const tokens = stripped
    .replace(/\d+\.{1,3}/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(
      (t) =>
        t &&
        !/^e\.p\.$/i.test(t) &&
        !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) &&
        !/^\$\d+$/.test(t)
    );

  if (tokens.length === 0 && !fenTag) return null;
  return {
    fen: fenTag ? fenTag[1].trim() : START_FEN,
    movesSan: tokens,
    fromStartPos: !fenTag,
    fenIsRoot: true,
    title: eventTag ? eventTag[1] : 'Loaded PGN',
    site: siteTag ? siteTag[1] : 'Manual PGN',
    detector: 'PGN Loaded',
  };
}

function applyScannedData(data) {
  if (!data || !data.fen) return;

  scanMeta = {
    title: data.title || 'Webpage Scan',
    site: data.site || 'Web',
    fromStartPos: Boolean(data.fromStartPos),
  };

  let replayed = false;

  if (Array.isArray(data.moveHistory) && data.moveHistory.length > 0) {
    try {
      const targetRoot = data.rootFen || START_FEN;
      const clampedPly = Math.max(0, Math.min(data.moveHistory.length, data.plyIndex ?? data.moveHistory.length));
      const targetFen = clampedPly === 0 ? targetRoot : data.moveHistory[clampedPly - 1].fen;
      game.load(targetFen);
      rootFen = targetRoot;
      moveHistory = data.moveHistory.slice();
      plyIndex = clampedPly;
      replayed = true;
    } catch (_) {}
  }

  if (!replayed && Array.isArray(data.movesSan) && data.movesSan.length > 0) {
    try {
      const initialFen = data.fromStartPos ? START_FEN : data.fen;
      const replayGame = new window.GambitChess(initialFen);
      const normalizedRoot = replayGame.fen();
      const history = [];
      let allOk = true;
      for (const san of data.movesSan) {
        const mv = replayGame.moveSan(san);
        if (!mv) {
          allOk = false;
          break;
        }
        history.push({ from: mv.from, to: mv.to, uci: mv.uci, san: mv.san, fen: mv.fen });
      }

      if (data.fenIsRoot) {
        if (allOk && history.length > 0) {
          game = replayGame;
          rootFen = normalizedRoot;
          moveHistory = history;
          plyIndex = history.length;
          replayed = true;
        }
      } else {
        const scannedParts = data.fen.trim().split(/\s+/);
        const scannedPlacement = scannedParts[0];
        const scannedTurn = scannedParts[1];
        if (allOk && history.length > 0 && replayGame.fen().split(' ')[0] === scannedPlacement) {
          game = replayGame;
          rootFen = normalizedRoot;
          moveHistory = history;
          plyIndex = history.length;
          replayed = true;
        } else {
          // Search mainline plies (0..history.length) for exact placement match
          let matchPly = -1;
          for (let k = history.length; k >= 0; k--) {
            const candidateFen = k === 0 ? normalizedRoot : history[k - 1].fen;
            const cParts = candidateFen.split(' ');
            if (cParts[0] === scannedPlacement && (!scannedTurn || cParts[1] === scannedTurn)) {
              matchPly = k;
              break;
            }
          }
          if (matchPly === -1) {
            for (let k = history.length; k >= 0; k--) {
              const candidateFen = k === 0 ? normalizedRoot : history[k - 1].fen;
              if (candidateFen.split(' ')[0] === scannedPlacement) {
                matchPly = k;
                break;
              }
            }
          }
          if (matchPly !== -1) {
            const matchedFen = matchPly === 0 ? normalizedRoot : history[matchPly - 1].fen;
            game.load(matchedFen);
            rootFen = normalizedRoot;
            moveHistory = history;
            plyIndex = matchPly;
            replayed = true;
          }
        }
      }
    } catch (_) {}
  }

  if (!replayed) {
    try {
      game.load(data.fen);
    } catch (err) {
      statusSubtitle.textContent = 'Invalid FEN scanned: ' + String(err);
      return;
    }
    rootFen = game.fen();
    moveHistory = [];
    plyIndex = 0;
  }

  orientation = data.orientation || 'w';
  selectedSquare = null;
  clearUserAnnotations(false);
  statusSubtitle.textContent = (data.site || 'Web') + ' · ' + (data.detector || 'Scanned');
  renderBoard();
  if (game.findKing('w') && game.findKing('b')) {
    startAnalysis();
  }
}

function cropImageToDataUrl(dataUrl, rect) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scaleX = rect.vw ? img.width / rect.vw : (rect.dpr || 1);
      const scaleY = rect.vh ? img.height / rect.vh : (rect.dpr || 1);
      const sx = Math.max(0, Math.round(rect.x * scaleX));
      const sy = Math.max(0, Math.round(rect.y * scaleY));
      const sw = Math.min(img.width - sx, Math.round(rect.width * scaleX));
      const sh = Math.min(img.height - sy, Math.round(rect.height * scaleY));
      if (sw < 16 || sh < 16) {
        reject(new Error('Selected region is too small.'));
        return;
      }
      const maxEdge = 1024;
      const down = Math.min(1, maxEdge / Math.max(sw, sh));
      const outW = Math.max(16, Math.round(sw * down));
      const outH = Math.max(16, Math.round(sh * down));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not decode captured screenshot.'));
    img.src = dataUrl;
  });
}

function scanImageWithNativeHost(dataUrl) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: 'SCAN_IMAGE_NATIVE',
        hostName: HOST_NAME,
        stockfishPath: activeStockfishPath,
        dataUrl,
      },
      (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: 'No response from native scanner.' });
      }
    );
  });
}

function downscaleImageDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxEdge = 1024;
      const down = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const outW = Math.max(16, Math.round(img.width * down));
      const outH = Math.max(16, Math.round(img.height * down));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, outW, outH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not decode pasted/dropped image.'));
    img.src = dataUrl;
  });
}

async function processImageDataUrl(dataUrl, site, title) {
  statusSubtitle.textContent = activeGeminiKey
    ? 'Reading diagram with Gemini Vision...'
    : 'Recognizing diagram with ONNX model...';
  try {
    const prepared = await downscaleImageDataUrl(dataUrl);
    let ocrResult = null;
    let detectedOrientation = 'w';
    let detectorLabel = '';

    if (activeGeminiKey) {
      ocrResult = await window.GambitBoardOCR.recognizeDataUrlWithGemini(prepared, activeGeminiKey);
      detectedOrientation = ocrResult.orientation || 'w';
      detectorLabel = ocrResult.mode;
    } else {
      const nativeRes = await scanImageWithNativeHost(prepared);
      if (nativeRes && nativeRes.ok && nativeRes.result && nativeRes.result.fen) {
        ocrResult = { fen: nativeRes.result.fen };
        detectedOrientation = nativeRes.result.orientation || 'w';
        const pct = Math.round((nativeRes.result.confidence || 0) * 100);
        detectorLabel = nativeRes.result.detector + (pct > 0 ? ' · ' + pct + '% conf' : '');
      } else {
        ocrResult = await window.GambitBoardOCR.recognizeDataUrlLocal(prepared);
        detectedOrientation = ocrResult.orientation || 'w';
        detectorLabel = ocrResult.mode + ' (verify with Edit)';
      }
    }

    applyScannedData({
      fen: ocrResult.fen,
      movesSan: [],
      fromStartPos: false,
      orientation: detectedOrientation,
      site: site || 'Book / PDF',
      title: title || 'Diagram Scan',
      detector: detectorLabel,
    });
  } catch (err) {
    statusSubtitle.textContent = 'Diagram scan error: ' + String(err.message || err);
  }
}

async function processCapturedRegion(payload) {
  if (!payload || !payload.dataUrl || !payload.rect) return;
  statusSubtitle.textContent = activeGeminiKey
    ? 'Reading diagram with Gemini Vision...'
    : 'Recognizing diagram with ONNX model...';

  try {
    const cropped = await cropImageToDataUrl(payload.dataUrl, payload.rect);
    cropStorage.remove(['gambitlens_last_crop']).catch(() => {});
    await processImageDataUrl(cropped, payload.site || 'Book / PDF', payload.title || 'Diagram Scan');
  } catch (err) {
    statusSubtitle.textContent = 'Book scan error: ' + String(err.message || err);
  }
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
        if (Array.isArray(item.moveHistory) && item.moveHistory.length > 0) {
          applyScannedData({
            fen: item.fen,
            rootFen: item.rootFen || START_FEN,
            moveHistory: item.moveHistory,
            plyIndex: item.plyIndex,
            orientation: item.orientation || 'w',
            title: item.title,
            site: 'Saved Library',
            detector: 'Loaded PGN',
          });
          return;
        }
        const parsedPgn = item.pgn ? parsePgnInput(item.pgn) : null;
        if (parsedPgn && parsedPgn.movesSan.length > 0) {
          applyScannedData({
            ...parsedPgn,
            orientation: item.orientation || 'w',
            title: item.title,
            site: 'Saved Library',
            detector: 'Loaded PGN',
          });
          return;
        }
        applyScannedData({
          fen: item.fen,
          orientation: item.orientation || 'w',
          title: item.title,
          site: 'Saved Library',
          detector: 'Loaded',
        });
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
      if (typeof res.gambitlens_cfg.stockfishPath === 'string') {
        activeStockfishPath = res.gambitlens_cfg.stockfishPath;
      }
      if (res.gambitlens_cfg.depth) activeDepth = Number(res.gambitlens_cfg.depth) || activeDepth;
      if (typeof res.gambitlens_cfg.geminiKey === 'string') activeGeminiKey = res.gambitlens_cfg.geminiKey;
    }
    cfgPathInput.value = activeStockfishPath;
    cfgDepthInput.value = String(activeDepth);
    cfgGeminiInput.value = activeGeminiKey;

    cropStorage.get(['gambitlens_last_crop'], (cropRes) => {
      const lastCrop = cropRes && cropRes.gambitlens_last_crop;
      if (lastCrop && lastCrop.dataUrl) {
        const cropAge = Date.now() - (lastCrop.capturedAt || 0);
        if (cropAge < 60000) {
          processCapturedRegion(lastCrop);
          return;
        }
      }
      if (res.gambitlens_last_scan && res.gambitlens_last_scan.fen) {
        const ageMs = Date.now() - (res.gambitlens_last_scan.scannedAt || 0);
        if (ageMs < 60000) {
          applyScannedData(res.gambitlens_last_scan);
        }
      }
    });
  });
}

function saveConfig() {
  activeStockfishPath = cfgPathInput.value.trim();
  activeDepth = Math.max(8, Math.min(30, Number(cfgDepthInput.value) || 18));
  activeGeminiKey = cfgGeminiInput.value.trim();
  chrome.storage.local.set({
    gambitlens_cfg: {
      stockfishPath: activeStockfishPath,
      depth: activeDepth,
      geminiKey: activeGeminiKey,
    },
  });
}

cfgPathInput.addEventListener('change', saveConfig);
cfgDepthInput.addEventListener('change', saveConfig);
cfgGeminiInput.addEventListener('change', saveConfig);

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

document.getElementById('btn-scan-region').addEventListener('click', () => {
  saveConfig();
  statusSubtitle.textContent = 'Drag a box around the chessboard diagram...';
  chrome.runtime.sendMessage({ type: 'START_REGION_SCAN' }, (res) => {
    if (chrome.runtime.lastError) {
      statusSubtitle.textContent = 'Region scan error: ' + chrome.runtime.lastError.message;
      return;
    }
    if (!res || !res.ok) {
      statusSubtitle.textContent = (res && res.error) || 'Could not start region scan.';
    }
  });
});

btnNavStart.addEventListener('click', () => jumpToPly(0));
btnNavPrev.addEventListener('click', () => jumpToPly(plyIndex - 1));
btnNavNext.addEventListener('click', () => jumpToPly(plyIndex + 1));
btnNavEnd.addEventListener('click', () => jumpToPly(moveHistory.length));

btnEdit.addEventListener('click', () => setEditMode(!editMode));
document.getElementById('btn-editor-done').addEventListener('click', () => {
  setEditMode(false);
  if (game.findKing('w') && game.findKing('b')) {
    startAnalysis();
  }
});
document.getElementById('btn-editor-start').addEventListener('click', () => {
  game.load(START_FEN);
  rootFen = START_FEN;
  moveHistory = [];
  plyIndex = 0;
  renderBoard();
});
document.getElementById('btn-editor-clear').addEventListener('click', () => {
  game.load('8/8/8/8/8/8/8/8 w - - 0 1');
  rootFen = game.fen();
  moveHistory = [];
  plyIndex = 0;
  renderBoard();
});
btnTurnToggle.addEventListener('click', () => {
  game.turn = game.turn === 'w' ? 'b' : 'w';
  game.epSquare = null;
  rootFen = game.fen();
  moveHistory = [];
  plyIndex = 0;
  renderBoard();
});

turnBadgeEl.addEventListener('click', () => {
  game.turn = game.turn === 'w' ? 'b' : 'w';
  game.epSquare = null;
  rootFen = game.fen();
  moveHistory = [];
  plyIndex = 0;
  pvMap.clear();
  renderBoard();
  if (!editMode && game.findKing('w') && game.findKing('b')) {
    startAnalysis();
  }
});

document.getElementById('btn-editor-rotate').addEventListener('click', () => {
  const flipped = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      flipped[7 - r][7 - c] = game.grid[r][c];
    }
  }
  game.grid = flipped;
  game.epSquare = null;
  orientation = orientation === 'w' ? 'b' : 'w';
  rootFen = game.fen();
  moveHistory = [];
  plyIndex = 0;
  renderBoard();
});

document.querySelectorAll('.castle-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const flag = btn.dataset.castle;
    if (!flag || !game.castling) return;
    game.castling[flag] = !game.castling[flag];
    rootFen = game.fen();
    moveHistory = [];
    plyIndex = 0;
    renderBoard();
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
  if (editMode) setEditMode(false);
  startAnalysis();
});
document.getElementById('btn-stop').addEventListener('click', stopAnalysis);
document.getElementById('btn-flip').addEventListener('click', () => {
  orientation = orientation === 'w' ? 'b' : 'w';
  renderBoard();
});
document.getElementById('btn-copy-pgn').addEventListener('click', () => {
  navigator.clipboard.writeText(rebuildPgn()).then(() => {
    statusSubtitle.textContent = 'Copied PGN to clipboard';
  });
});
document.getElementById('btn-download-pgn').addEventListener('click', () => {
  const blob = new Blob([rebuildPgn()], { type: 'application/x-chess-pgn' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gambitlens-scan.pgn';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.getElementById('btn-copy-fen').addEventListener('click', () => {
  navigator.clipboard.writeText(currentFen()).then(() => {
    statusSubtitle.textContent = 'Copied FEN to clipboard';
  });
});
document.getElementById('btn-load-pgn').addEventListener('click', () => {
  const parsed = parsePgnInput(pgnOut.value);
  if (!parsed) {
    statusSubtitle.textContent = 'Invalid or empty PGN';
    return;
  }
  applyScannedData(parsed);
});
document.getElementById('btn-load-fen').addEventListener('click', () => {
  const candidate = fenOut.value.trim();
  try {
    const test = new window.GambitChess(candidate);
    applyScannedData({
      fen: test.fen(),
      movesSan: [],
      fromStartPos: false,
      site: 'Manual FEN',
      title: 'Manual Position',
      detector: 'FEN Loaded',
    });
  } catch (err) {
    statusSubtitle.textContent = 'Invalid FEN: ' + String(err.message || err);
  }
});
document.getElementById('btn-save').addEventListener('click', () => {
  chrome.storage.local.get(['gambitlens_saved'], (res) => {
    const items = Array.isArray(res.gambitlens_saved) ? res.gambitlens_saved : [];
    items.unshift({
      id: String(Date.now()),
      title: 'Position · ' + new Date().toLocaleTimeString(),
      fen: currentFen(),
      pgn: rebuildPgn(),
      rootFen,
      moveHistory,
      plyIndex,
      orientation,
    });
    chrome.storage.local.set({ gambitlens_saved: items.slice(0, 50) }, loadSavedPositions);
  });
});

const shortcutsPanelEl = document.getElementById('shortcuts-panel');
const btnShortcuts = document.getElementById('btn-shortcuts');

function toggleShortcutsPanel(force) {
  const nextHidden = typeof force === 'boolean' ? !force : !shortcutsPanelEl.classList.contains('hidden');
  shortcutsPanelEl.classList.toggle('hidden', nextHidden);
  btnShortcuts.classList.toggle('active', !nextHidden);
}

btnShortcuts.addEventListener('click', () => toggleShortcutsPanel());
document.getElementById('btn-shortcuts-close').addEventListener('click', () => toggleShortcutsPanel(false));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!promoPickerEl.classList.contains('hidden')) {
      e.preventDefault();
      cancelPromotionPicker();
      renderBoard();
      return;
    }
    if (!shortcutsPanelEl.classList.contains('hidden')) {
      e.preventDefault();
      toggleShortcutsPanel(false);
      return;
    }
    if (editMode) {
      e.preventDefault();
      setEditMode(false);
      return;
    }
    if (userArrows.size > 0 || userHighlights.size > 0 || rightDragFrom) {
      e.preventDefault();
      clearUserAnnotations(true);
      return;
    }
  }

  const active = document.activeElement;
  const tag = (active && active.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable)) {
    return;
  }

  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    toggleShortcutsPanel();
    return;
  }

  if (editMode) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const k = e.key.toLowerCase();
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    jumpToPly(plyIndex - 1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    jumpToPly(plyIndex + 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    jumpToPly(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    jumpToPly(moveHistory.length);
  } else if (e.key === ' ' || k === 'a') {
    e.preventDefault();
    if (analyzing) stopAnalysis(); else startAnalysis();
  } else if (k === 'f') {
    e.preventDefault();
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard();
  } else if (k === 't') {
    e.preventDefault();
    turnBadgeEl.click();
  } else if (k === 'e') {
    e.preventDefault();
    setEditMode(true);
  } else if (k === 's') {
    e.preventDefault();
    document.getElementById('btn-scan').click();
  } else if (k === 'b') {
    e.preventDefault();
    document.getElementById('btn-scan-region').click();
  } else if (k === '1' || k === '2' || k === '3') {
    const sorted = Array.from(pvMap.values()).sort((a, b) => a.multipv - b.multipv);
    const line = sorted[Number(k) - 1];
    const firstUci = line && (line.pv || '').split(/\s+/)[0];
    if (firstUci && firstUci.length >= 4) {
      e.preventDefault();
      executeMove(firstUci.slice(0, 2), firstUci.slice(2, 4), firstUci[4]);
    }
  }
});

document.addEventListener('paste', (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (!file) continue;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          processImageDataUrl(reader.result, 'Clipboard Paste', 'Pasted Diagram');
        }
      };
      reader.readAsDataURL(file);
      return;
    }
  }
});

boardEl.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

boardEl.addEventListener('mousedown', (e) => {
  if (editMode || !promoPickerEl.classList.contains('hidden')) return;
  if (e.button === 2) {
    e.preventDefault();
    const sq = squareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;
    rightDragFrom = sq;
    rightDragCurrent = sq;
    rightDragColor = getArrowColorFromEvent(e);
    renderBoardArrows();
  } else if (e.button === 0) {
    if (userArrows.size > 0 || userHighlights.size > 0) {
      clearUserAnnotations(true);
    }
  }
});

window.addEventListener('mousemove', (e) => {
  if (!rightDragFrom) return;
  const sq = squareFromClientPoint(e.clientX, e.clientY);
  const nextColor = getArrowColorFromEvent(e);
  if (sq !== rightDragCurrent || nextColor !== rightDragColor) {
    rightDragCurrent = sq;
    rightDragColor = nextColor;
    renderBoardArrows();
  }
});

window.addEventListener('mouseup', (e) => {
  if (!rightDragFrom || e.button !== 2) return;
  const fromSq = rightDragFrom;
  const toSq = squareFromClientPoint(e.clientX, e.clientY) || rightDragCurrent;
  const color = getArrowColorFromEvent(e);
  rightDragFrom = null;
  rightDragCurrent = null;
  if (fromSq && toSq) {
    if (fromSq === toSq) {
      toggleUserHighlight(fromSq, color);
    } else {
      toggleUserArrow(fromSq, toSq, color);
    }
  }
  renderBoardArrows();
});

window.addEventListener('blur', () => {
  if (rightDragFrom) {
    rightDragFrom = null;
    rightDragCurrent = null;
    renderBoardArrows();
  }
});

boardEl.addEventListener('dragover', (e) => {
  if (dragFrom) return;
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
    boardEl.classList.add('drop-hover');
  }
});
boardEl.addEventListener('dragleave', () => {
  boardEl.classList.remove('drop-hover');
});
boardEl.addEventListener('drop', (e) => {
  boardEl.classList.remove('drop-hover');
  if (dragFrom) return;
  const files = e.dataTransfer && e.dataTransfer.files;
  if (!files || files.length === 0) return;
  const imgFile = Array.from(files).find((f) => f.type && f.type.startsWith('image/'));
  if (!imgFile) return;
  e.preventDefault();
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      processImageDataUrl(reader.result, 'Dropped Image', imgFile.name || 'Dropped Diagram');
    }
  };
  reader.readAsDataURL(imgFile);
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || !msg.type) return;
  if (msg.type === 'SCANNED_POSITION' && msg.payload) {
    applyScannedData(msg.payload);
  } else if (msg.type === 'REGION_CAPTURED' && msg.payload) {
    processCapturedRegion(msg.payload);
  } else if (msg.type === 'REGION_CANCELLED') {
    statusSubtitle.textContent = 'Diagram selection cancelled';
  } else if (msg.type === 'COMMAND_TOGGLE_ENGINE') {
    if (analyzing) stopAnalysis(); else startAnalysis();
  } else if (msg.type === 'COMMAND_FLIP_BOARD') {
    orientation = orientation === 'w' ? 'b' : 'w';
    renderBoard();
  } else if (msg.type === 'NATIVE_STATUS') {
    if (msg.connected) {
      statusSubtitle.textContent =
        'Native Stockfish connected' + (msg.binaryPath ? ' · ' + msg.binaryPath : '');
    } else {
      const reason = msg.error || 'Run native-host/install_macos_linux.sh with your Extension ID';
      statusSubtitle.textContent = 'Native Host offline · ' + reason;
      pvList.innerHTML = '';
      const row = document.createElement('div');
      row.className = 'empty-row';
      row.appendChild(document.createTextNode('Native host error: ' + reason + '. Run '));
      const code = document.createElement('code');
      code.textContent = 'bash native-host/install_macos_linux.sh ' + chrome.runtime.id;
      row.appendChild(code);
      row.appendChild(document.createTextNode(' and verify Stockfish is installed.'));
      pvList.appendChild(row);
    }
  } else if (msg.type === 'STOCKFISH_LINE' && typeof msg.line === 'string') {
    if (!analyzing || editMode) return;
    if (msg.searchId && msg.searchId !== activeSearchId) return;

    const line = msg.line;
    if (line.startsWith('bestmove ')) {
      analyzing = false;
      const bm = line.split(/\s+/)[1] || '';
      statusSubtitle.textContent =
        bm === '(none)'
          ? 'Native Stockfish · No legal moves'
          : 'Native Stockfish · Depth ' + (lastBestDepth || activeDepth) + ' complete';
      return;
    }

    if (line.startsWith('info ') && line.includes(' pv ')) {
      const depth = Number((line.match(/\bdepth\s+(\d+)/) || [])[1] || 0);
      const multipv = Number((line.match(/\bmultipv\s+(\d+)/) || [])[1] || 1);
      const cp = (line.match(/\bscore\s+cp\s+(-?\d+)/) || [])[1];
      const mate = (line.match(/\bscore\s+mate\s+(-?\d+)/) || [])[1];
      const pv = (line.match(/\bpv\s+(.+)$/) || [])[1] || '';
      const pvTokens = pv.trim().split(/\s+/).filter(Boolean);
      const firstUci = pvTokens[0] || '';
      const isFirstLegal =
        firstUci.length >= 4 &&
        game.legalMoves().some((m) => (m.from + m.to + (m.promotion || '')) === firstUci);
      if (!isFirstLegal) return;

      if (depth > lastBestDepth) lastBestDepth = depth;
      const side = currentFen().split(' ')[1] === 'b' ? -1 : 1;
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
      const sanItems = uciTokensToSanItems(pvTokens);
      pvMap.set(multipv, {
        multipv,
        depth,
        scoreText,
        whitePct,
        isNegative,
        pv: pvTokens.slice(0, 8).join(' '),
        sanItems,
      });
      renderPvLines();
    }
  }
});

renderBoard();
loadConfigAndLastScan();
loadSavedPositions();
