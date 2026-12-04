import { Chess } from 'chess.js';
import type { MoveRecord, PgnHeaders } from '../types/chess';

export const STANDARD_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function todayPgnDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

export function buildMovesFromSan(
  initialFen: string,
  movesSan: string[]
): { moves: MoveRecord[]; finalFen: string } {
  const chess = new Chess();
  if (initialFen && initialFen !== STANDARD_START_FEN) {
    chess.load(initialFen);
  }
  const records: MoveRecord[] = [];
  for (const raw of movesSan) {
    const clean = raw.trim().replace(/[?!]+$/g, '');
    if (!clean || clean === '*' || clean === '1-0' || clean === '0-1' || clean === '1/2-1/2') {
      continue;
    }
    try {
      const moveNumber = chess.moveNumber();
      const color = chess.turn();
      const res = chess.move(clean);
      if (!res) break;
      records.push({
        san: res.san,
        uci: `${res.from}${res.to}${res.promotion ?? ''}`,
        from: res.from,
        to: res.to,
        fenAfter: chess.fen(),
        color,
        moveNumber,
      });
    } catch {
      break;
    }
  }
  return { moves: records, finalFen: chess.fen() };
}

export function formatPgn(
  headers: PgnHeaders,
  initialFen: string,
  moves: MoveRecord[]
): string {
  const lines: string[] = [
    `[Event "${headers.Event || 'Web Analysis'}"]`,
    `[Site "${headers.Site || 'GambitLens'}"]`,
    `[Date "${headers.Date || todayPgnDate()}"]`,
    `[White "${headers.White || 'White'}"]`,
    `[Black "${headers.Black || 'Black'}"]`,
    `[Result "${headers.Result || '*'}"]`,
  ];

  const isCustomStart =
    initialFen && initialFen.split(' ').slice(0, 4).join(' ') !== STANDARD_START_FEN.split(' ').slice(0, 4).join(' ');

  if (isCustomStart) {
    lines.push(`[SetUp "1"]`);
    lines.push(`[FEN "${initialFen}"]`);
  }

  const moveTokens: string[] = [];
  moves.forEach((m, idx) => {
    if (m.color === 'w') {
      moveTokens.push(`${m.moveNumber}. ${m.san}`);
    } else if (idx === 0) {
      moveTokens.push(`${m.moveNumber}... ${m.san}`);
    } else {
      moveTokens.push(m.san);
    }
  });

  const movetext =
    moveTokens.length > 0
      ? `${moveTokens.join(' ')} ${headers.Result || '*'}`
      : headers.Result || '*';

  return `${lines.join('\n')}\n\n${movetext}`;
}

export function parsePgnOrFen(input: string): {
  ok: true;
  initialFen: string;
  moves: MoveRecord[];
  finalFen: string;
  headers: PgnHeaders;
  openingLabel: string;
} | {
  ok: false;
  error: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a FEN string or PGN movetext to load.' };
  }

  // Attempt FEN first if it looks like a single-line FEN
  if (!trimmed.includes('\n') && trimmed.split('/').length === 8) {
    try {
      const chess = new Chess(trimmed);
      const fen = chess.fen();
      return {
        ok: true,
        initialFen: fen,
        moves: [],
        finalFen: fen,
        headers: {
          Event: 'Custom FEN Position',
          Site: 'GambitLens',
          Date: todayPgnDate(),
          White: 'White',
          Black: 'Black',
          Result: '*',
        },
        openingLabel: 'Custom Position',
      };
    } catch {
      // Fall through to PGN parser
    }
  }

  try {
    const chess = new Chess();
    chess.loadPgn(trimmed);
    const rawHeaders = chess.getHeaders();
    const initialFen = rawHeaders.FEN || STANDARD_START_FEN;
    const historySan = chess.history();
    const { moves, finalFen } = buildMovesFromSan(initialFen, historySan);
    const headers: PgnHeaders = {
      Event: rawHeaders.Event || 'Imported Game',
      Site: rawHeaders.Site || 'GambitLens',
      Date: rawHeaders.Date || todayPgnDate(),
      White: rawHeaders.White || 'White',
      Black: rawHeaders.Black || 'Black',
      Result: rawHeaders.Result || '*',
    };
    return {
      ok: true,
      initialFen,
      moves,
      finalFen,
      headers,
      openingLabel: detectOpeningLabel(moves.map((m) => m.san)),
    };
  } catch {
    return {
      ok: false,
      error: 'Could not parse as valid FEN or PGN. Check piece placement or algebraic move syntax.',
    };
  }
}

export function detectOpeningLabel(movesSan: string[]): string {
  const seq = movesSan.slice(0, 10).join(' ');
  if (seq.startsWith('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6')) return 'Sicilian Defense: Najdorf';
  if (seq.startsWith('e4 c5 Nf3 d6 d4 cxd4 Nxd4')) return 'Sicilian Defense: Open';
  if (seq.startsWith('e4 c5')) return 'Sicilian Defense';
  if (seq.startsWith('e4 e5 Nf3 Nc6 Bb5')) return 'Ruy Lopez';
  if (seq.startsWith('e4 e5 Nf3 Nc6 Bc4 Bc5')) return 'Italian Game: Giuoco Piano';
  if (seq.startsWith('e4 e5 Nf3 Nc6 Bc4')) return 'Italian Game';
  if (seq.startsWith('e4 e6')) return 'French Defense';
  if (seq.startsWith('e4 c6')) return 'Caro-Kann Defense';
  if (seq.startsWith('d4 d5 c4')) return "Queen's Gambit";
  if (seq.startsWith('d4 Nf6 c4 g6 Nc3 Bg7')) return "King's Indian Defense";
  if (seq.startsWith('d4 Nf6 c4 e6 Nc3 Bb4')) return 'Nimzo-Indian Defense';
  if (seq.startsWith('c4')) return 'English Opening';
  if (seq.startsWith('Nf3')) return 'Réti Opening';
  if (movesSan.length === 0) return 'Custom Position';
  return 'Chess Analysis';
}

export function formatEvalScore(scoreCp: number | null, mateIn: number | null): string {
  if (mateIn !== null) {
    return mateIn > 0 ? `M${mateIn}` : `-M${Math.abs(mateIn)}`;
  }
  if (scoreCp === null) return '0.00';
  const pawns = scoreCp / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

export function evalToWhitePercent(scoreCp: number | null, mateIn: number | null): number {
  if (mateIn !== null) {
    return mateIn > 0 ? 97 : 3;
  }
  if (scoreCp === null) return 50;
  // Sigmoid compression similar to standard Stockfish eval bars
  const clamped = Math.max(-1000, Math.min(1000, scoreCp));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export function convertUciPvToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return pvUci;
  }
  const sanList: string[] = [];
  for (const uci of pvUci) {
    if (uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const moved = chess.move({ from, to, promotion });
      if (!moved) break;
      sanList.push(moved.san);
    } catch {
      break;
    }
  }
  return sanList;
}
