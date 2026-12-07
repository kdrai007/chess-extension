// GambitLens — Active Tab DOM Chess Position & PGN Scanner
// Supports Lichess (cg-board), Chess.com (wc-chess-board & shadow DOM), generic 8x8/Unicode boards, and FEN/PGN blocks.

(() => {
  const hostObj = typeof window !== 'undefined' ? window : globalThis;
  if (hostObj.__GAMBITLENS_CONTENT_INSTALLED__) return;
  hostObj.__GAMBITLENS_CONTENT_INSTALLED__ = true;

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

  function findMatchingPageFen(placement) {
    const inputs = document.querySelectorAll(
      'input.copyable, input[name="fen"], input[data-fen], .fen input, input[readonly]'
    );
    for (const inp of inputs) {
      const val = (inp.value || inp.getAttribute('data-fen') || '').trim();
      if (!val) continue;
      const m = val.match(
        /^([rnbqkpRNBQKP1-8]+\/){7}[rnbqkpRNBQKP1-8]+\s+[wb]\s+[-KQkq]+\s+[-a-h1-8]+(?:\s+\d+\s+\d+)?$/
      );
      if (m && val.split(/\s+/)[0] === placement) {
        return val;
      }
    }
    return null;
  }

  function inferTurnFromLichessLastMove(board, rect, isFlipped, grid) {
    const lastSquares = board.querySelectorAll('square.last-move');
    for (const sqEl of lastSquares) {
      const sRect = sqEl.getBoundingClientRect();
      if (sRect.width <= 0 || sRect.height <= 0) continue;
      const centerX = sRect.left + sRect.width / 2 - rect.left;
      const centerY = sRect.top + sRect.height / 2 - rect.top;
      const colVisual = Math.floor((centerX / rect.width) * 8);
      const rowVisual = Math.floor((centerY / rect.height) * 8);
      const col = isFlipped ? 7 - colVisual : colVisual;
      const row = isFlipped ? 7 - rowVisual : rowVisual;
      if (row >= 0 && row < 8 && col >= 0 && col < 8 && grid[row][col]) {
        const ch = grid[row][col];
        return ch === ch.toUpperCase() ? 'b' : 'w';
      }
    }
    return null;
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

    const placement = gridToPlacement(grid);
    const moveContainer = document.querySelector('rm6 l4x, l4x, .tview2');
    const movesSan = [];
    let inVariation = false;

    if (moveContainer) {
      const activeAny = moveContainer.querySelector('kwdb.a1t, move.active, move.current');
      if (activeAny && activeAny.closest('interrupt, lines, .variation, .variations, .tview2-var')) {
        inVariation = true;
      }
      if (!inVariation) {
        const nodes = moveContainer.querySelectorAll('kwdb, move');
        for (const n of nodes) {
          if (n.closest('interrupt, lines, .variation, .variations, .tview2-var')) continue;
          const san = (n.textContent || '')
            .trim()
            .replace(/^\d+\.{1,3}\s*/, '')
            .replace(/[?!]+$/g, '');
          if (san && !/^\d+\.?$/.test(san) && !/^\$/.test(san) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) {
            movesSan.push(san);
          }
          if (
            n.classList.contains('a1t') ||
            n.classList.contains('active') ||
            n.classList.contains('current')
          ) {
            break;
          }
        }
      }
    }

    const customFenPath =
      location.pathname.includes('/training') ||
      location.pathname.includes('/practice') ||
      location.pathname.includes('/fromPosition');
    const matchedFen = findMatchingPageFen(placement);
    const lastMoveTurn = inferTurnFromLichessLastMove(board, rect, isFlipped, grid);
    const turn = matchedFen
      ? matchedFen.split(/\s+/)[1]
      : lastMoveTurn || (movesSan.length % 2 === 1 ? 'b' : 'w');
    const castling = inferCastlingRights(grid);
    const fen =
      matchedFen ||
      placement + ' ' + turn + ' ' + castling + ' - 0 ' + (Math.floor(movesSan.length / 2) + 1);

    return {
      fen,
      movesSan: inVariation ? [] : movesSan,
      fromStartPos: !inVariation && movesSan.length > 0 && !customFenPath,
      fenIsRoot: false,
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

    const placement = gridToPlacement(grid);
    let lastMoveTurn = null;
    for (const hl of searchRoot.querySelectorAll('.highlight')) {
      const sqClass = Array.from(hl.classList).find((c) => /^square-[1-8][1-8]$/.test(c));
      if (!sqClass) continue;
      const col = Number(sqClass[7]) - 1;
      const row = 8 - Number(sqClass[8]);
      if (row >= 0 && row < 8 && col >= 0 && col < 8 && grid[row][col]) {
        const ch = grid[row][col];
        lastMoveTurn = ch === ch.toUpperCase() ? 'b' : 'w';
        break;
      }
    }

    const moveList = document.querySelector(
      'wc-simple-move-list, chess-move-list, .move-list-wrapper, .move-list'
    );
    const movesSan = [];
    let inVariation = false;

    if (moveList) {
      const selectedAny = moveList.querySelector('.selected, .active');
      if (
        selectedAny &&
        selectedAny.closest('.variation, .variation-component, .secondary-ply, .move-list-variation, [class*="variation"]')
      ) {
        inVariation = true;
      }
      if (!inVariation) {
        let rawNodes = Array.from(moveList.querySelectorAll('.main-line-ply'));
        if (rawNodes.length === 0) rawNodes = Array.from(moveList.querySelectorAll('.node'));
        if (rawNodes.length === 0) rawNodes = Array.from(moveList.querySelectorAll('.move-text-component'));

        const leafNodes = rawNodes.filter(
          (el) =>
            !el.closest('.variation, .variation-component, .secondary-ply, .move-list-variation, [class*="variation"]') &&
            !rawNodes.some((other) => other !== el && other.contains(el))
        );

        for (const el of leafNodes) {
          const fig = el.querySelector('[data-figurine]');
          const prefix = fig ? fig.getAttribute('data-figurine') || '' : '';
          const text = (el.textContent || '')
            .trim()
            .replace(/^\d+\.{1,3}\s*/, '')
            .replace(/[?!]+$/g, '');
          if (text && !/^\d+\.?$/.test(text) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(text)) {
            const san = prefix && !/^[KQRBN♔♕♖♗♘]/.test(text) ? prefix + text : text;
            movesSan.push(san);
          }
          if (
            el.classList.contains('selected') ||
            el.classList.contains('active') ||
            el.querySelector('.selected, .active')
          ) {
            break;
          }
        }
      }
    }

    const customFenPath =
      location.pathname.includes('/puzzles') || location.pathname.includes('/daily-chess-puzzle');
    const matchedFen = findMatchingPageFen(placement);
    const turn = matchedFen
      ? matchedFen.split(/\s+/)[1]
      : lastMoveTurn || (movesSan.length % 2 === 1 ? 'b' : 'w');
    const castling = inferCastlingRights(grid);
    const fen =
      matchedFen ||
      placement + ' ' + turn + ' ' + castling + ' - 0 ' + (Math.floor(movesSan.length / 2) + 1);

    return {
      fen,
      movesSan: inVariation ? [] : movesSan,
      fromStartPos: !inVariation && movesSan.length > 0 && !customFenPath,
      fenIsRoot: false,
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

  function stripNestedVariations(text) {
    let out = '';
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        if (depth > 0) depth--;
      } else if (depth === 0) {
        out += ch;
      }
    }
    return out;
  }

  function normalizePgnToken(rawToken) {
    let t = String(rawToken || '')
      .trim()
      .replace(/[♔♚]/g, 'K')
      .replace(/[♕♛]/g, 'Q')
      .replace(/[♖♜]/g, 'R')
      .replace(/[♗♝]/g, 'B')
      .replace(/[♘♞]/g, 'N')
      .replace(/[♙♟]/g, '')
      .replace(/e\.p\.$/i, '')
      .replace(/[?!]+$/g, '');
    if (!t || /^e\.p\.$/i.test(t)) return '';
    if (/^[0o]-[0o]-[0o]([+#])?$/i.test(t)) {
      return 'O-O-O' + (t.endsWith('#') ? '#' : t.endsWith('+') ? '+' : '');
    }
    if (/^[0o]-[0o]([+#])?$/i.test(t)) {
      return 'O-O' + (t.endsWith('#') ? '#' : t.endsWith('+') ? '+' : '');
    }
    t = t.replace(/^([^=]*[a-h][18])=?([qrbnQRBN])([+#])?$/, (_, head, pr, chk) => {
      return head + '=' + pr.toUpperCase() + (chk || '');
    });
    return t;
  }

  function parsePgnMovesFromText(rawText) {
    if (!rawText) return null;
    const fenTag = rawText.match(/\[FEN\s+"([^"]+)"\]/i);
    let stripped = rawText
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/;[^\r\n]*/g, ' ');
    stripped = stripNestedVariations(stripped);

    const moveStart = fenTag
      ? stripped.search(/\b\d+\.(?:\.\.)?\s*[a-hKQRBNO0♔♕♖♗♘♙]/i)
      : stripped.search(/\b1\.\s*[a-hKQRBNO0♔♕♖♗♘♙]/i);
    if (moveStart === -1 && !fenTag) return null;
    const body = moveStart !== -1 ? stripped.slice(moveStart) : stripped;
    const tokens = body
      .replace(/\d+\.{1,3}/g, ' ')
      .split(/\s+/)
      .map(normalizePgnToken)
      .filter(
        (t) =>
          t &&
          !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) &&
          !/^\$\d+$/.test(t) &&
          /^(O-O(-O)?([+#])?|[KQRBN]?[a-h]?[1-8]?[-x]?[a-h][1-8](=[QRBN])?[+#]?)$/.test(t)
      );
    if (tokens.length < 2 && !fenTag) return null;
    return {
      fen: fenTag ? fenTag[1].trim() : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      movesSan: tokens,
      fromStartPos: !fenTag,
      fenIsRoot: true,
    };
  }

  function scanTextFenOrPgn(rawText, label) {
    if (!rawText) return null;
    const pgn = parsePgnMovesFromText(rawText);
    if (pgn && (pgn.movesSan.length >= 2 || (!pgn.fromStartPos && pgn.movesSan.length >= 1))) {
      return {
        fen: pgn.fen,
        movesSan: pgn.movesSan,
        fromStartPos: pgn.fromStartPos,
        fenIsRoot: true,
        orientation: 'w',
        detector: label + ' (PGN)',
        site: location.hostname,
        title: document.title,
      };
    }
    const fenMatch = rawText.match(
      /([rnbqkpRNBQKP1-8]+\/){7}[rnbqkpRNBQKP1-8]+\s+[wb]\s+[-KQkq]+\s+[-a-h1-8]+(?:\s+\d+\s+\d+)?/
    );
    if (fenMatch) {
      return {
        fen: fenMatch[0].trim(),
        movesSan: [],
        fromStartPos: false,
        fenIsRoot: true,
        orientation: 'w',
        detector: label,
        site: location.hostname,
        title: document.title,
      };
    }
    return null;
  }

  function scanEmbeddedPgnContainers() {
    const candidates = document.querySelectorAll('textarea, pre, code, .pgn, [data-pgn]');
    for (const el of candidates) {
      const txt = el.getAttribute('data-pgn') || el.value || el.textContent || '';
      if (!txt || txt.length < 10) continue;
      if (/\[Event\s+"|\[FEN\s+"|\b1\.\s*[a-hKQRBNO0]/.test(txt)) {
        const res = scanTextFenOrPgn(txt, 'Embedded PGN');
        if (res && res.movesSan && res.movesSan.length > 0) return res;
      }
    }
    return null;
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'SCAN_CHESS_PAGE') {
        const fromSelection = scanTextFenOrPgn(msg.selectionText, 'Selected FEN Text');
        let result = null;
        if (msg.preferPgn) {
          result =
            fromSelection ||
            scanLichess() ||
            scanChessCom() ||
            scanEmbeddedPgnContainers() ||
            scanTextFenOrPgn(document.body ? document.body.innerText : '', 'Page Text PGN Scanner');
        } else {
          result =
            fromSelection ||
            scanLichess() ||
            scanChessCom() ||
            scanGenericBoard() ||
            scanEmbeddedPgnContainers() ||
            scanTextFenOrPgn(document.body ? document.body.innerText : '', 'Page Text FEN Scanner');
        }

        if (result) {
          sendResponse({ ok: true, data: result });
        } else {
          sendResponse({ ok: false, error: 'No chessboard or FEN found on this page.' });
        }
        return true;
      }
      return false;
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parsePgnMovesFromText, normalizePgnToken, stripNestedVariations };
  }
})();
