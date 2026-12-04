import { Chess } from 'chess.js';
import type { PgnHeaders, ScanResult } from '../types/chess';
import {
  STANDARD_START_FEN,
  buildMovesFromSan,
  detectOpeningLabel,
  formatPgn,
  parsePgnOrFen,
  todayPgnDate,
} from '../utils/chessHelpers';

const UNICODE_PIECE_MAP: Record<string, string> = {
  '♔': 'K',
  '♕': 'Q',
  '♖': 'R',
  '♗': 'B',
  '♘': 'N',
  '♙': 'P',
  '♚': 'k',
  '♛': 'q',
  '♜': 'r',
  '♝': 'b',
  '♞': 'n',
  '♟': 'p',
};

const PIECE_CODE_TO_FEN: Record<string, string> = {
  wK: 'K',
  wQ: 'Q',
  wR: 'R',
  wB: 'B',
  wN: 'N',
  wP: 'P',
  bK: 'k',
  bQ: 'q',
  bR: 'r',
  bB: 'b',
  bN: 'n',
  bP: 'p',
  wk: 'K',
  wq: 'Q',
  wr: 'R',
  wb: 'B',
  wn: 'N',
  wp: 'P',
  bk: 'k',
  bq: 'q',
  br: 'r',
  bb: 'b',
  bn: 'n',
  bp: 'p',
};

function matrixToPlacement(grid: (string | null)[][]): string {
  const ranks: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rankStr = '';
    for (let c = 0; c < 8; c++) {
      const piece = grid[r][c];
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) {
          rankStr += String(empty);
          empty = 0;
        }
        rankStr += piece;
      }
    }
    if (empty > 0) rankStr += String(empty);
    ranks.push(rankStr);
  }
  return ranks.join('/');
}

function squareNameToCoords(sq: string): [number, number] | null {
  if (!/^[a-h][1-8]$/.test(sq)) return null;
  const col = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]);
  const row = 8 - rank;
  return [row, col];
}

function readHeadersFromContainer(
  root: HTMLElement,
  fallbackSite: string,
  fallbackTitle: string
): PgnHeaders {
  const whiteEl = root.querySelector('[data-player-white]');
  const blackEl = root.querySelector('[data-player-black]');
  const eventEl = root.querySelector('[data-chess-event]');
  const resultEl = root.querySelector('[data-chess-result]');

  return {
    Event: eventEl?.textContent?.trim() || fallbackTitle || 'Webpage Scan',
    Site: fallbackSite,
    Date: todayPgnDate(),
    White: whiteEl?.textContent?.trim() || 'White',
    Black: blackEl?.textContent?.trim() || 'Black',
    Result: resultEl?.textContent?.trim() || '*',
  };
}

function readMovesFromDom(root: HTMLElement): string[] {
  const moveNodes = root.querySelectorAll('[data-move-san]');
  if (moveNodes.length > 0) {
    return Array.from(moveNodes)
      .map((el) => el.getAttribute('data-move-san') || el.textContent?.trim() || '')
      .filter(Boolean);
  }
  return [];
}

function inferCastlingRights(grid: (string | null)[][]): string {
  let rights = '';
  if (grid[7][4] === 'K' && grid[7][7] === 'R') rights += 'K';
  if (grid[7][4] === 'K' && grid[7][0] === 'R') rights += 'Q';
  if (grid[0][4] === 'k' && grid[0][7] === 'r') rights += 'k';
  if (grid[0][4] === 'k' && grid[0][0] === 'r') rights += 'q';
  return rights || '-';
}

function reconstructBoardFromPieces(boardEl: HTMLElement): {
  placement: string;
  castling: string;
  pieceCount: number;
} | null {
  const grid: (string | null)[][] = Array.from({ length: 8 }, () =>
    Array<string | null>(8).fill(null)
  );
  let pieceCount = 0;

  // 1) Square elements carrying data-square + data-piece (or Unicode text)
  const squareEls = boardEl.querySelectorAll('[data-square]');
  if (squareEls.length > 0) {
    squareEls.forEach((el) => {
      const sq = el.getAttribute('data-square') || '';
      const coords = squareNameToCoords(sq);
      if (!coords) return;

      const pieceAttr = el.getAttribute('data-piece');
      if (pieceAttr && PIECE_CODE_TO_FEN[pieceAttr]) {
        grid[coords[0]][coords[1]] = PIECE_CODE_TO_FEN[pieceAttr];
        pieceCount++;
        return;
      }

      const txt = el.textContent?.trim() || '';
      for (const ch of txt) {
        if (UNICODE_PIECE_MAP[ch]) {
          grid[coords[0]][coords[1]] = UNICODE_PIECE_MAP[ch];
          pieceCount++;
          break;
        }
      }
    });
  }

  // 2) Chess.com-style .piece elements with square-XY and piece-code classes
  if (pieceCount === 0) {
    const pieceEls = boardEl.querySelectorAll('.piece');
    pieceEls.forEach((el) => {
      const classes = Array.from(el.classList);
      const sqClass = classes.find((c) => /^square-[1-8][1-8]$/.test(c));
      const pieceClass = classes.find((c) => /^[wb][kqrbnp]$/i.test(c));
      if (!sqClass || !pieceClass) return;
      const fileNum = Number(sqClass[7]);
      const rankNum = Number(sqClass[8]);
      const row = 8 - rankNum;
      const col = fileNum - 1;
      const fenChar = PIECE_CODE_TO_FEN[pieceClass];
      if (fenChar && row >= 0 && row < 8 && col >= 0 && col < 8) {
        grid[row][col] = fenChar;
        pieceCount++;
      }
    });
  }

  if (pieceCount < 2) return null;
  return {
    placement: matrixToPlacement(grid),
    castling: inferCastlingRights(grid),
    pieceCount,
  };
}

export function scanDomContainerForChess(
  root: HTMLElement | null,
  context: {
    url: string;
    siteLabel: string;
    pageTitle: string;
    selectedText?: string;
  }
): ScanResult | null {
  // Strategy 0: Explicit text selection containing FEN or PGN
  if (context.selectedText && context.selectedText.trim().length > 8) {
    const parsedSel = parsePgnOrFen(context.selectedText.trim());
    if (parsedSel.ok) {
      const headers: PgnHeaders = {
        ...parsedSel.headers,
        Site: context.siteLabel,
      };
      return {
        fen: parsedSel.finalFen,
        initialFen: parsedSel.initialFen,
        moves: parsedSel.moves,
        headers,
        pgn: formatPgn(headers, parsedSel.initialFen, parsedSel.moves),
        orientation: 'w',
        detector: 'Selected Text FEN/PGN Parser',
        sourceUrl: context.url,
        sourceSite: context.siteLabel,
        title: context.pageTitle,
        openingLabel: parsedSel.openingLabel,
      };
    }
  }

  if (!root) return null;

  const headers = readHeadersFromContainer(root, context.siteLabel, context.pageTitle);

  // Strategy 1: Structured DOM Board (Lichess cg-board, Chess.com wc-chess-board, or 8x8 diagram)
  const boardEl = root.querySelector<HTMLElement>('[data-chess-board]');
  if (boardEl) {
    const adapter = boardEl.getAttribute('data-chess-board') || 'generic';
    const orientation = boardEl.getAttribute('data-orientation') === 'b' ? 'b' : 'w';
    const turnAttr = boardEl.getAttribute('data-turn') === 'b' ? 'b' : 'w';
    const initialFenAttr = boardEl.getAttribute('data-initial-fen') || STANDARD_START_FEN;
    const domMoves = readMovesFromDom(root);

    const detectorLabel =
      adapter === 'lichess'
        ? 'Lichess cg-board + Move List DOM'
        : adapter === 'chesscom'
          ? 'Chess.com wc-chess-board DOM'
          : adapter === 'article'
            ? 'Embedded Diagram & PGN Block DOM'
            : 'HTML 8×8 Chess Grid DOM';

    // If move list is present, replay cleanly from initialFen to get exact castling/en-passant + full PGN
    if (domMoves.length > 0) {
      const { moves, finalFen } = buildMovesFromSan(initialFenAttr, domMoves);
      if (moves.length > 0) {
        return {
          fen: finalFen,
          initialFen: initialFenAttr,
          moves,
          headers,
          pgn: formatPgn(headers, initialFenAttr, moves),
          orientation,
          detector: detectorLabel,
          sourceUrl: context.url,
          sourceSite: context.siteLabel,
          title: context.pageTitle,
          openingLabel: detectOpeningLabel(moves.map((m) => m.san)),
          boardSelector: `[data-chess-board="${adapter}"]`,
        };
      }
    }

    // Reconstruct directly from square/piece DOM attributes
    const reconstructed = reconstructBoardFromPieces(boardEl);
    if (reconstructed) {
      const fullFen = `${reconstructed.placement} ${turnAttr} ${reconstructed.castling} - 0 1`;
      try {
        const chess = new Chess(fullFen);
        const validFen = chess.fen();
        return {
          fen: validFen,
          initialFen: validFen,
          moves: [],
          headers,
          pgn: formatPgn(headers, validFen, []),
          orientation,
          detector: `${detectorLabel} (${reconstructed.pieceCount} pieces)`,
          sourceUrl: context.url,
          sourceSite: context.siteLabel,
          title: context.pageTitle,
          openingLabel: 'Scanned Board Position',
          boardSelector: `[data-chess-board="${adapter}"]`,
        };
      } catch {
        // Fall through to embedded FEN/PGN block scanner
      }
    }
  }

  // Strategy 2: Embedded [data-pgn-block] or [data-fen-block] or raw text regex
  const pgnBlock = root.querySelector('[data-pgn-block]')?.textContent?.trim();
  if (pgnBlock) {
    const parsed = parsePgnOrFen(pgnBlock);
    if (parsed.ok) {
      const mergedHeaders = { ...parsed.headers, Site: context.siteLabel };
      return {
        fen: parsed.finalFen,
        initialFen: parsed.initialFen,
        moves: parsed.moves,
        headers: mergedHeaders,
        pgn: formatPgn(mergedHeaders, parsed.initialFen, parsed.moves),
        orientation: 'w',
        detector: 'Embedded PGN Block Detector',
        sourceUrl: context.url,
        sourceSite: context.siteLabel,
        title: context.pageTitle,
        openingLabel: parsed.openingLabel,
      };
    }
  }

  const fenBlock = root.querySelector('[data-fen-block]')?.textContent?.trim();
  if (fenBlock) {
    const parsed = parsePgnOrFen(fenBlock);
    if (parsed.ok) {
      return {
        fen: parsed.finalFen,
        initialFen: parsed.initialFen,
        moves: parsed.moves,
        headers,
        pgn: formatPgn(headers, parsed.initialFen, parsed.moves),
        orientation: 'w',
        detector: 'Embedded FEN Attribute Detector',
        sourceUrl: context.url,
        sourceSite: context.siteLabel,
        title: context.pageTitle,
        openingLabel: 'Scanned FEN Position',
      };
    }
  }

  // Strategy 3: Scan visible page text for a FEN pattern
  const textContent = root.innerText || '';
  const fenRegex =
    /([rnbqkpRNBQKP1-8]+\/){7}[rnbqkpRNBQKP1-8]+\s+[wb]\s+[-KQkq]+\s+[-a-h1-8]+(?:\s+\d+\s+\d+)?/;
  const fenMatch = textContent.match(fenRegex);
  if (fenMatch) {
    const parsed = parsePgnOrFen(fenMatch[0]);
    if (parsed.ok) {
      return {
        fen: parsed.finalFen,
        initialFen: parsed.initialFen,
        moves: parsed.moves,
        headers,
        pgn: formatPgn(headers, parsed.initialFen, parsed.moves),
        orientation: 'w',
        detector: 'Page Text FEN Scanner',
        sourceUrl: context.url,
        sourceSite: context.siteLabel,
        title: context.pageTitle,
        openingLabel: 'Scanned FEN Position',
      };
    }
  }

  return null;
}
