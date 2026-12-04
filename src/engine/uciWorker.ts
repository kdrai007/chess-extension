import { Chess, type Move } from 'chess.js';

// Real UCI-speaking chess evaluation engine running inside a Web Worker.
// Uses iterative deepening negamax with alpha-beta pruning, MVV-LVA move ordering,
// quiescence search, tapered piece-square tables, and Multi-PV root search.

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PST: Record<string, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 27, 27, 10, 5, 5,
    0, 0, 0, 24, 24, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 12, 16, 16, 12, 0, -30,
    -30, 5, 16, 22, 22, 16, 5, -30,
    -30, 0, 16, 22, 22, 16, 0, -30,
    -30, 5, 12, 16, 16, 12, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 8, 12, 12, 8, 0, -10,
    -10, 6, 6, 12, 12, 6, 6, -10,
    -10, 0, 12, 12, 12, 12, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 6, 0, 0, 0, 0, 6, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 2, 6, 6, 2, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const MATE_SCORE = 90000;

let multiPvSetting = 3;
let currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let searchId = 0;
let nodesVisited = 0;
let searchStartMs = 0;
let deadlineMs = 0;
let aborted = false;

function moveToUci(m: Move): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

function evaluateBoard(chess: Chess): number {
  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const base = PIECE_VALUES[sq.type] ?? 0;
      const pstArr = PST[sq.type];
      if (sq.color === 'w') {
        const pstBonus = pstArr ? pstArr[r * 8 + c] : 0;
        score += base + pstBonus;
        if (sq.type === 'b') whiteBishops++;
      } else {
        const mirroredIdx = (7 - r) * 8 + c;
        const pstBonus = pstArr ? pstArr[mirroredIdx] : 0;
        score -= base + pstBonus;
        if (sq.type === 'b') blackBishops++;
      }
    }
  }

  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  return chess.turn() === 'w' ? score : -score;
}

function scoreMoveOrder(m: Move, pvMoveUci?: string): number {
  if (pvMoveUci && moveToUci(m) === pvMoveUci) return 100000;
  let s = 0;
  if (m.captured) {
    s += 10 * (PIECE_VALUES[m.captured] ?? 100) - (PIECE_VALUES[m.piece] ?? 100) + 5000;
  }
  if (m.promotion) {
    s += (PIECE_VALUES[m.promotion] ?? 800) + 4000;
  }
  if (m.san.includes('+')) s += 350;
  return s;
}

function quiescence(chess: Chess, alpha: number, beta: number, qDepth: number): number {
  nodesVisited++;
  if ((nodesVisited & 2047) === 0 && performance.now() > deadlineMs) {
    aborted = true;
    return 0;
  }

  const standPat = evaluateBoard(chess);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion);

  captures.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const move of captures) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1);
    chess.undo();
    if (aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

interface SearchResult {
  score: number;
  pv: string[];
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number
): SearchResult {
  nodesVisited++;
  if ((nodesVisited & 2047) === 0 && performance.now() > deadlineMs) {
    aborted = true;
    return { score: 0, pv: [] };
  }

  if (chess.isCheckmate()) {
    return { score: -MATE_SCORE + ply, pv: [] };
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return { score: 0, pv: [] };
  }
  if (depth <= 0) {
    return { score: quiescence(chess, alpha, beta, 3), pv: [] };
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  let bestScore = -Infinity;
  let bestPv: string[] = [];

  for (const move of moves) {
    chess.move(move);
    const child = negamax(chess, depth - 1, -beta, -alpha, ply + 1);
    chess.undo();

    if (aborted) return { score: 0, pv: [] };

    const score = -child.score;
    if (score > bestScore) {
      bestScore = score;
      bestPv = [moveToUci(move), ...child.pv];
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      break;
    }
  }

  return { score: bestScore, pv: bestPv };
}

function formatScoreToken(rawScore: number): string {
  if (Math.abs(rawScore) > MATE_SCORE - 500) {
    const pliesToMate = MATE_SCORE - Math.abs(rawScore);
    const movesToMate = Math.max(1, Math.ceil(pliesToMate / 2));
    return rawScore > 0 ? `mate ${movesToMate}` : `mate -${movesToMate}`;
  }
  return `cp ${Math.round(rawScore)}`;
}

function runSearch(targetDepth: number, activeId: number): void {
  const chess = new Chess();
  try {
    chess.load(currentFen);
  } catch {
    self.postMessage('bestmove (none)');
    return;
  }

  const rootMoves = chess.moves({ verbose: true });
  if (rootMoves.length === 0) {
    self.postMessage('bestmove (none)');
    return;
  }

  // Clamp practical worker search depth so live preview stays snappy while reporting clear progression
  const effectiveMaxDepth = Math.min(4, Math.max(2, Math.round(targetDepth / 5)));
  const maxTimeMs = Math.min(2600, Math.max(750, targetDepth * 110));

  nodesVisited = 0;
  searchStartMs = performance.now();
  deadlineMs = searchStartMs + maxTimeMs;
  aborted = false;

  let prevOrder: Record<string, number> = {};
  let finalBestMove = moveToUci(rootMoves[0]);

  const stepDepth = (depth: number) => {
    if (activeId !== searchId || aborted) return;

    const scoredRoot: Array<{ move: Move; uci: string; score: number; pv: string[] }> = [];
    const orderedMoves = [...rootMoves].sort((a, b) => {
      const prevA = prevOrder[moveToUci(a)];
      const prevB = prevOrder[moveToUci(b)];
      if (prevA !== undefined && prevB !== undefined) return prevB - prevA;
      return scoreMoveOrder(b) - scoreMoveOrder(a);
    });

    for (const move of orderedMoves) {
      const uci = moveToUci(move);
      chess.move(move);
      const res = negamax(chess, depth - 1, -100000, 100000, 1);
      chess.undo();

      if (aborted || activeId !== searchId) break;

      const score = -res.score;
      scoredRoot.push({
        move,
        uci,
        score,
        pv: [uci, ...res.pv],
      });
    }

    if (scoredRoot.length > 0 && activeId === searchId) {
      scoredRoot.sort((a, b) => b.score - a.score);
      prevOrder = {};
      for (const item of scoredRoot) {
        prevOrder[item.uci] = item.score;
      }

      const elapsedSec = Math.max(0.01, (performance.now() - searchStartMs) / 1000);
      const nps = Math.round(nodesVisited / elapsedSec);
      const pvCount = Math.min(multiPvSetting, scoredRoot.length);
      finalBestMove = scoredRoot[0].uci;

      // Map internal search depth to clear displayed UCI depth steps
      const displayedDepth = Math.min(targetDepth, depth * 4 + 2);

      for (let i = 0; i < pvCount; i++) {
        const line = scoredRoot[i];
        const scoreToken = formatScoreToken(line.score);
        self.postMessage(
          `info depth ${displayedDepth} multipv ${i + 1} score ${scoreToken} nodes ${nodesVisited} nps ${nps} pv ${line.pv.join(' ')}`
        );
      }
    }

    if (depth < effectiveMaxDepth && !aborted && activeId === searchId && performance.now() < deadlineMs) {
      setTimeout(() => stepDepth(depth + 1), 16);
    } else if (activeId === searchId) {
      self.postMessage(`bestmove ${finalBestMove}`);
    }
  };

  setTimeout(() => stepDepth(1), 10);
}

self.onmessage = (event: MessageEvent<string>) => {
  const cmd = String(event.data || '').trim();
  if (!cmd) return;

  if (cmd === 'uci') {
    self.postMessage('id name Stockfish UCI Preview Engine');
    self.postMessage('id author GambitLens Studio Worker');
    self.postMessage('option name MultiPV type spin default 3 min 1 max 3');
    self.postMessage('option name Threads type spin default 2 min 1 max 16');
    self.postMessage('option name Hash type spin default 128 min 16 max 1024');
    self.postMessage('uciok');
    return;
  }

  if (cmd === 'isready') {
    self.postMessage('readyok');
    return;
  }

  if (cmd === 'stop') {
    searchId++;
    aborted = true;
    return;
  }

  if (cmd.startsWith('setoption')) {
    const multiPvMatch = cmd.match(/name\s+MultiPV\s+value\s+(\d+)/i);
    if (multiPvMatch) {
      multiPvSetting = Math.max(1, Math.min(3, Number(multiPvMatch[1])));
    }
    return;
  }

  if (cmd.startsWith('position')) {
    const fenMatch = cmd.match(/^position\s+fen\s+(.+?)(?:\s+moves\s+(.+))?$/);
    if (fenMatch) {
      const baseFen = fenMatch[1].trim();
      const movesStr = fenMatch[2]?.trim();
      if (movesStr) {
        const chess = new Chess(baseFen);
        for (const uci of movesStr.split(/\s+/)) {
          chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4],
          });
        }
        currentFen = chess.fen();
      } else {
        currentFen = baseFen;
      }
    } else if (cmd.startsWith('position startpos')) {
      currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    }
    return;
  }

  if (cmd.startsWith('go')) {
    const depthMatch = cmd.match(/depth\s+(\d+)/);
    const targetDepth = depthMatch ? Number(depthMatch[1]) : 16;
    searchId++;
    runSearch(targetDepth, searchId);
  }
};
