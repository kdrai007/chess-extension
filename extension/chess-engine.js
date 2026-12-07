// GambitLens — Self-contained Legal Chess Engine (FEN, SAN, Castling, En Passant, Promotion)
// Exposed on window.GambitChess (and module.exports for Node tests).

((root) => {
  const FILES = 'abcdefgh';
  const RANKS = '87654321';

  const KNIGHT_DELTAS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const KING_DELTAS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ];

  function sqToRC(sq) {
    if (!sq || sq.length !== 2) return null;
    const c = FILES.indexOf(sq[0]);
    const r = RANKS.indexOf(sq[1]);
    if (c < 0 || r < 0) return null;
    return [r, c];
  }

  function rcToSq(r, c) {
    return FILES[c] + RANKS[r];
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function pieceColor(ch) {
    if (!ch) return null;
    return ch === ch.toUpperCase() ? 'w' : 'b';
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.slice());
  }

  class ChessEngine {
    constructor(fen) {
      this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    }

    load(fen) {
      const parts = String(fen || '').trim().split(/\s+/);
      const placement = parts[0] || '';
      const rows = placement.split('/');
      if (rows.length !== 8) {
        throw new Error('Invalid FEN: expected 8 ranks');
      }

      const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
      for (let r = 0; r < 8; r++) {
        let c = 0;
        for (const ch of rows[r]) {
          if (/\d/.test(ch)) {
            c += Number(ch);
          } else if (/^[pnbrqkPNBRQK]$/.test(ch)) {
            if (c >= 8) throw new Error('Invalid FEN rank width');
            grid[r][c] = ch;
            c++;
          } else {
            throw new Error('Invalid FEN character: ' + ch);
          }
        }
        if (c !== 8) throw new Error('Invalid FEN rank length');
      }

      this.grid = grid;
      this.turn = parts[1] === 'b' ? 'b' : 'w';

      const castlingStr = parts[2] || '-';
      this.castling = {
        K: castlingStr.includes('K'),
        Q: castlingStr.includes('Q'),
        k: castlingStr.includes('k'),
        q: castlingStr.includes('q'),
      };

      const ep = parts[3] && /^[a-h][36]$/.test(parts[3]) ? parts[3] : null;
      this.epSquare = ep;
      this.halfmove = Number.isFinite(Number(parts[4])) ? Math.max(0, Number(parts[4])) : 0;
      this.fullmove = Number.isFinite(Number(parts[5])) ? Math.max(1, Number(parts[5])) : 1;
    }

    fen() {
      const rows = [];
      for (let r = 0; r < 8; r++) {
        let str = '';
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.grid[r][c];
          if (!p) {
            empty++;
          } else {
            if (empty) {
              str += String(empty);
              empty = 0;
            }
            str += p;
          }
        }
        if (empty) str += String(empty);
        rows.push(str);
      }

      let castlingStr = '';
      if (this.castling.K && this.grid[7][4] === 'K' && this.grid[7][7] === 'R') castlingStr += 'K';
      if (this.castling.Q && this.grid[7][4] === 'K' && this.grid[7][0] === 'R') castlingStr += 'Q';
      if (this.castling.k && this.grid[0][4] === 'k' && this.grid[0][7] === 'r') castlingStr += 'k';
      if (this.castling.q && this.grid[0][4] === 'k' && this.grid[0][0] === 'r') castlingStr += 'q';
      if (!castlingStr) castlingStr = '-';

      return [
        rows.join('/'),
        this.turn,
        castlingStr,
        this.epSquare || '-',
        String(this.halfmove),
        String(this.fullmove),
      ].join(' ');
    }

    get(sq) {
      const rc = sqToRC(sq);
      if (!rc) return null;
      const p = this.grid[rc[0]][rc[1]];
      if (!p) return null;
      return { color: pieceColor(p), type: p.toLowerCase(), code: p };
    }

    findKing(color, grid = this.grid) {
      const target = color === 'w' ? 'K' : 'k';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (grid[r][c] === target) return [r, c];
        }
      }
      return null;
    }

    isSquareAttacked(tr, tc, byColor, grid = this.grid) {
      // Pawns
      const pawnDir = byColor === 'w' ? 1 : -1; // attacker sits at tr + pawnDir
      const pawnChar = byColor === 'w' ? 'P' : 'p';
      for (const dc of [-1, 1]) {
        const pr = tr + pawnDir;
        const pc = tc + dc;
        if (inBounds(pr, pc) && grid[pr][pc] === pawnChar) return true;
      }

      // Knights
      const knightChar = byColor === 'w' ? 'N' : 'n';
      for (const [dr, dc] of KNIGHT_DELTAS) {
        const nr = tr + dr;
        const nc = tc + dc;
        if (inBounds(nr, nc) && grid[nr][nc] === knightChar) return true;
      }

      // King
      const kingChar = byColor === 'w' ? 'K' : 'k';
      for (const [dr, dc] of KING_DELTAS) {
        const kr = tr + dr;
        const kc = tc + dc;
        if (inBounds(kr, kc) && grid[kr][kc] === kingChar) return true;
      }

      // Diagonals (Bishop / Queen)
      const bChar = byColor === 'w' ? 'B' : 'b';
      const qChar = byColor === 'w' ? 'Q' : 'q';
      for (const [dr, dc] of BISHOP_DIRS) {
        let r = tr + dr;
        let c = tc + dc;
        while (inBounds(r, c)) {
          const p = grid[r][c];
          if (p) {
            if (p === bChar || p === qChar) return true;
            break;
          }
          r += dr;
          c += dc;
        }
      }

      // Orthogonals (Rook / Queen)
      const rChar = byColor === 'w' ? 'R' : 'r';
      for (const [dr, dc] of ROOK_DIRS) {
        let r = tr + dr;
        let c = tc + dc;
        while (inBounds(r, c)) {
          const p = grid[r][c];
          if (p) {
            if (p === rChar || p === qChar) return true;
            break;
          }
          r += dr;
          c += dc;
        }
      }

      return false;
    }

    inCheck(color = this.turn, grid = this.grid) {
      const king = this.findKing(color, grid);
      if (!king) return false;
      const opp = color === 'w' ? 'b' : 'w';
      return this.isSquareAttacked(king[0], king[1], opp, grid);
    }

    _pseudoMovesFrom(r, c) {
      const p = this.grid[r][c];
      if (!p) return [];
      const color = pieceColor(p);
      if (color !== this.turn) return [];
      const type = p.toLowerCase();
      const opp = color === 'w' ? 'b' : 'w';
      const moves = [];

      if (type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRank = color === 'w' ? 6 : 1;
        const promoRank = color === 'w' ? 0 : 7;

        const r1 = r + dir;
        if (inBounds(r1, c) && !this.grid[r1][c]) {
          if (r1 === promoRank) {
            for (const pr of ['q', 'r', 'b', 'n']) {
              moves.push({ fr: r, fc: c, tr: r1, tc: c, promotion: pr });
            }
          } else {
            moves.push({ fr: r, fc: c, tr: r1, tc: c });
            const r2 = r + dir * 2;
            if (r === startRank && !this.grid[r2][c]) {
              moves.push({ fr: r, fc: c, tr: r2, tc: c, doublePush: true });
            }
          }
        }

        for (const dc of [-1, 1]) {
          const tc = c + dc;
          if (!inBounds(r1, tc)) continue;
          const target = this.grid[r1][tc];
          if (target && pieceColor(target) === opp) {
            if (r1 === promoRank) {
              for (const pr of ['q', 'r', 'b', 'n']) {
                moves.push({ fr: r, fc: c, tr: r1, tc, captured: target, promotion: pr });
              }
            } else {
              moves.push({ fr: r, fc: c, tr: r1, tc, captured: target });
            }
          } else if (
            this.epSquare &&
            rcToSq(r1, tc) === this.epSquare &&
            !target &&
            this.grid[r][tc] === (color === 'w' ? 'p' : 'P')
          ) {
            moves.push({
              fr: r,
              fc: c,
              tr: r1,
              tc,
              captured: this.grid[r][tc],
              enPassant: true,
            });
          }
        }
      } else if (type === 'n') {
        for (const [dr, dc] of KNIGHT_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = this.grid[nr][nc];
          if (!target || pieceColor(target) === opp) {
            moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target || null });
          }
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        const dirs =
          type === 'b'
            ? BISHOP_DIRS
            : type === 'r'
              ? ROOK_DIRS
              : BISHOP_DIRS.concat(ROOK_DIRS);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = this.grid[nr][nc];
            if (!target) {
              moves.push({ fr: r, fc: c, tr: nr, tc: nc });
            } else {
              if (pieceColor(target) === opp) {
                moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (type === 'k') {
        for (const [dr, dc] of KING_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = this.grid[nr][nc];
          if (!target || pieceColor(target) === opp) {
            moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target || null });
          }
        }

        // Castling
        const homeRank = color === 'w' ? 7 : 0;
        const kingChar = color === 'w' ? 'K' : 'k';
        const rookChar = color === 'w' ? 'R' : 'r';
        if (r === homeRank && c === 4 && p === kingChar && !this.inCheck(color)) {
          const canK = color === 'w' ? this.castling.K : this.castling.k;
          if (
            canK &&
            this.grid[homeRank][7] === rookChar &&
            !this.grid[homeRank][5] &&
            !this.grid[homeRank][6] &&
            !this.isSquareAttacked(homeRank, 5, opp) &&
            !this.isSquareAttacked(homeRank, 6, opp)
          ) {
            moves.push({ fr: r, fc: c, tr: homeRank, tc: 6, castle: 'K' });
          }

          const canQ = color === 'w' ? this.castling.Q : this.castling.q;
          if (
            canQ &&
            this.grid[homeRank][0] === rookChar &&
            !this.grid[homeRank][1] &&
            !this.grid[homeRank][2] &&
            !this.grid[homeRank][3] &&
            !this.isSquareAttacked(homeRank, 3, opp) &&
            !this.isSquareAttacked(homeRank, 2, opp)
          ) {
            moves.push({ fr: r, fc: c, tr: homeRank, tc: 2, castle: 'Q' });
          }
        }
      }

      return moves;
    }

    _applyToGrid(m) {
      const next = cloneGrid(this.grid);
      const moving = next[m.fr][m.fc];
      next[m.fr][m.fc] = null;

      if (m.enPassant) {
        next[m.fr][m.tc] = null;
      }
      if (m.castle === 'K') {
        next[m.fr][5] = next[m.fr][7];
        next[m.fr][7] = null;
      } else if (m.castle === 'Q') {
        next[m.fr][3] = next[m.fr][0];
        next[m.fr][0] = null;
      }

      if (m.promotion) {
        next[m.tr][m.tc] =
          this.turn === 'w' ? m.promotion.toUpperCase() : m.promotion.toLowerCase();
      } else {
        next[m.tr][m.tc] = moving;
      }
      return next;
    }

    legalMoves(filterSquare) {
      const out = [];
      let sr = -1;
      let sc = -1;
      if (filterSquare) {
        const rc = sqToRC(filterSquare);
        if (!rc) return out;
        sr = rc[0];
        sc = rc[1];
      }

      for (let r = 0; r < 8; r++) {
        if (sr !== -1 && r !== sr) continue;
        for (let c = 0; c < 8; c++) {
          if (sc !== -1 && c !== sc) continue;
          const p = this.grid[r][c];
          if (!p || pieceColor(p) !== this.turn) continue;
          const pseudo = this._pseudoMovesFrom(r, c);
          for (const m of pseudo) {
            const nextGrid = this._applyToGrid(m);
            if (!this.inCheck(this.turn, nextGrid)) {
              out.push({
                ...m,
                piece: p.toLowerCase(),
                color: this.turn,
                from: rcToSq(m.fr, m.fc),
                to: rcToSq(m.tr, m.tc),
              });
            }
          }
        }
      }
      return out;
    }

    _formatSan(move, allMoves, skipCheckSuffix = false) {
      let san = '';
      if (move.castle === 'K') {
        san = 'O-O';
      } else if (move.castle === 'Q') {
        san = 'O-O-O';
      } else if (move.piece === 'p') {
        if (move.captured) {
          san += FILES[move.fc] + 'x';
        }
        san += move.to;
        if (move.promotion) {
          san += '=' + move.promotion.toUpperCase();
        }
      } else {
        san += move.piece.toUpperCase();
        const others = allMoves.filter(
          (other) =>
            other.piece === move.piece &&
            other.to === move.to &&
            other.from !== move.from
        );
        if (others.length > 0) {
          const sameFile = others.some((o) => o.fc === move.fc);
          const sameRank = others.some((o) => o.fr === move.fr);
          if (!sameFile) {
            san += FILES[move.fc];
          } else if (!sameRank) {
            san += RANKS[move.fr];
          } else {
            san += move.from;
          }
        }
        if (move.captured) san += 'x';
        san += move.to;
      }

      if (!skipCheckSuffix) {
        // Check / Checkmate suffix
        const test = new ChessEngine(this.fen());
        test._commitMove(move);
        if (test.inCheck()) {
          san += test.legalMoves().length === 0 ? '#' : '+';
        }
      }
      return san;
    }

    _commitMove(move) {
      const prevTurn = this.turn;
      const moving = this.grid[move.fr][move.fc];
      this.grid = this._applyToGrid(move);

      // Update castling rights
      if (moving === 'K') {
        this.castling.K = false;
        this.castling.Q = false;
      } else if (moving === 'k') {
        this.castling.k = false;
        this.castling.q = false;
      }
      if (move.from === 'h1' || move.to === 'h1') this.castling.K = false;
      if (move.from === 'a1' || move.to === 'a1') this.castling.Q = false;
      if (move.from === 'h8' || move.to === 'h8') this.castling.k = false;
      if (move.from === 'a8' || move.to === 'a8') this.castling.q = false;

      // Update en passant square
      if (move.doublePush) {
        const epR = (move.fr + move.tr) / 2;
        this.epSquare = rcToSq(epR, move.fc);
      } else {
        this.epSquare = null;
      }

      // Update clocks
      if (move.piece === 'p' || move.captured) {
        this.halfmove = 0;
      } else {
        this.halfmove++;
      }
      if (prevTurn === 'b') {
        this.fullmove++;
      }
      this.turn = prevTurn === 'w' ? 'b' : 'w';
    }

    move(fromOrUci, toOpt, promotionOpt) {
      let from = fromOrUci;
      let to = toOpt;
      let promotion = promotionOpt;

      if (typeof fromOrUci === 'string' && !toOpt && fromOrUci.length >= 4) {
        from = fromOrUci.slice(0, 2);
        to = fromOrUci.slice(2, 4);
        promotion = fromOrUci.length > 4 ? fromOrUci[4].toLowerCase() : undefined;
      }

      const all = this.legalMoves();
      const match = all.find((m) => {
        if (m.from !== from || m.to !== to) return false;
        if (m.promotion) {
          return m.promotion === (promotion || 'q').toLowerCase();
        }
        return true;
      });

      if (!match) return null;
      const san = this._formatSan(match, all);
      this._commitMove(match);
      return {
        ...match,
        san,
        uci: match.from + match.to + (match.promotion || ''),
        fen: this.fen(),
      };
    }

    _normalizeSanInput(sanStr) {
      let s = String(sanStr || '').trim();
      if (!s) return '';
      s = s
        .replace(/[♔♚]/g, 'K')
        .replace(/[♕♛]/g, 'Q')
        .replace(/[♖♜]/g, 'R')
        .replace(/[♗♝]/g, 'B')
        .replace(/[♘♞]/g, 'N')
        .replace(/[♙♟]/g, '')
        .replace(/\s*e\.p\.$/i, '')
        .replace(/[+#?!]+$/g, '')
        .replace(/\s*e\.p\.$/i, '')
        .trim();
      if (/^[0o]-[0o]-[0o]$/i.test(s)) return 'O-O-O';
      if (/^[0o]-[0o]$/i.test(s)) return 'O-O';
      s = s.replace(/^([^=]*[a-h][18])=?([qrbnQRBN])$/, (_, head, pr) => head + '=' + pr.toUpperCase());
      return s;
    }

    moveSan(sanStr) {
      const clean = this._normalizeSanInput(sanStr);
      if (!clean) return null;

      const all = this.legalMoves();
      let matched = null;
      for (const m of all) {
        if (this._formatSan(m, all, true) === clean) {
          matched = m;
          break;
        }
      }

      if (!matched) {
        const parsed = clean.match(/^([KQRBN])?([a-h])?([1-8])?([-x])?([a-h][1-8])(?:=([QRBN]))?$/);
        if (parsed) {
          const piece = (parsed[1] || 'p').toLowerCase();
          const fromFile = parsed[2] || null;
          const fromRank = parsed[3] || null;
          const isCapture = parsed[4] === 'x';
          const to = parsed[5];
          const promo = parsed[6] ? parsed[6].toLowerCase() : null;
          const candidates = all.filter((m) => {
            if (m.piece !== piece || m.to !== to) return false;
            if (fromFile && m.from[0] !== fromFile) return false;
            if (fromRank && m.from[1] !== fromRank) return false;
            if (isCapture && !m.captured) return false;
            if (Boolean(m.promotion) !== Boolean(promo)) return false;
            if (promo && m.promotion !== promo) return false;
            return true;
          });
          if (candidates.length === 1) {
            matched = candidates[0];
          }
        }
      }

      if (!matched) return null;
      const fullSan = this._formatSan(matched, all, false);
      this._commitMove(matched);
      return {
        ...matched,
        san: fullSan,
        uci: matched.from + matched.to + (matched.promotion || ''),
        fen: this.fen(),
      };
    }

    checkedKingSquare() {
      if (!this.inCheck()) return null;
      const k = this.findKing(this.turn);
      return k ? rcToSq(k[0], k[1]) : null;
    }

    isGameOver() {
      return this.legalMoves().length === 0;
    }
  }

  root.GambitChess = ChessEngine;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ChessEngine;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
