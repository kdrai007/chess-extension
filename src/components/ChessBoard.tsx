import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardThemeId } from '../types/chess';
import { ChessPieceSvg, type PieceCode } from '../utils/chessPieces';

export interface BoardArrow {
  from: string;
  to: string;
  primary: boolean;
}

interface ChessBoardProps {
  fen: string;
  orientation: 'w' | 'b';
  theme: BoardThemeId;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => void;
}

const BOARD_THEMES: Record<
  BoardThemeId,
  { light: string; dark: string; lastLight: string; lastDark: string; coordLight: string; coordDark: string }
> = {
  sage: {
    light: '#F3EFE6',
    dark: '#B5C2B7',
    lastLight: '#DDE8F8',
    lastDark: '#9EB7D8',
    coordLight: '#6B7D6E',
    coordDark: '#F3EFE6',
  },
  walnut: {
    light: '#F4ECDF',
    dark: '#B99776',
    lastLight: '#E7DCBC',
    lastDark: '#C9AE73',
    coordLight: '#8C6B4D',
    coordDark: '#F4ECDF',
  },
  slate: {
    light: '#F1F4F8',
    dark: '#9EB0C5',
    lastLight: '#DCE6F7',
    lastDark: '#87A7D6',
    coordLight: '#5C7088',
    coordDark: '#F1F4F8',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareCenter(square: string, orientation: 'w' | 'b'): { x: number; y: number } | null {
  if (!/^[a-h][1-8]$/.test(square)) return null;
  const fileIdx = square.charCodeAt(0) - 97;
  const rankIdx = 8 - Number(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  theme,
  lastMove,
  arrows = [],
  interactive = true,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);

  const palette = BOARD_THEMES[theme] ?? BOARD_THEMES.sage;

  const { chess, boardMatrix, checkedKingSquare } = useMemo(() => {
    const instance = new Chess();
    try {
      instance.load(fen);
    } catch {
      // fallback to starting position
    }
    const matrix = instance.board();
    let kingSq: string | null = null;
    if (instance.inCheck()) {
      const turn = instance.turn();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = matrix[r][c];
          if (p && p.type === 'k' && p.color === turn) {
            kingSq = `${FILES[c]}${8 - r}`;
          }
        }
      }
    }
    return { chess: instance, boardMatrix: matrix, checkedKingSquare: kingSq };
  }, [fen]);

  const legalTargets = useMemo(() => {
    const activeOrigin = dragFrom || selectedSquare;
    if (!interactive || !activeOrigin) return new Set<string>();
    try {
      const moves = chess.moves({ square: activeOrigin as Square, verbose: true });
      return new Set(moves.map((m) => m.to));
    } catch {
      return new Set<string>();
    }
  }, [chess, dragFrom, selectedSquare, interactive]);

  const attemptMove = (from: string, to: string) => {
    if (!onMove) return;
    const moves = chess.moves({ square: from as Square, verbose: true });
    const match = moves.find((m) => m.to === to);
    if (!match) return;
    onMove(from, to, match.promotion ? 'q' : undefined);
    setSelectedSquare(null);
    setDragFrom(null);
  };

  const handleSquareClick = (sq: string, pieceColor?: 'w' | 'b') => {
    if (!interactive) return;

    if (selectedSquare && legalTargets.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    if (pieceColor && pieceColor === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const displayRows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const displayCols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="relative aspect-square w-full rounded-md overflow-hidden border border-[#D8DEE6] select-none bg-[#F3EFE6]">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRows.map((r, visualRow) =>
          displayCols.map((c, visualCol) => {
            const sq = `${FILES[c]}${RANKS[r]}`;
            const isLight = (r + c) % 2 === 0;
            const piece = boardMatrix[r][c];
            const pieceCode = piece ? (`${piece.color}${piece.type.toUpperCase()}` as PieceCode) : null;
            const isLast = lastMove?.from === sq || lastMove?.to === sq;
            const isSelected = selectedSquare === sq;
            const isTarget = legalTargets.has(sq);
            const isCheckSq = checkedKingSquare === sq;

            let bgColor = isLight ? palette.light : palette.dark;
            if (isLast) {
              bgColor = isLight ? palette.lastLight : palette.lastDark;
            }
            if (isSelected) {
              bgColor = '#93B4F5';
            }

            return (
              <div
                key={sq}
                role="button"
                tabIndex={-1}
                aria-label={`${sq}${pieceCode ? ` ${pieceCode}` : ''}`}
                style={{ backgroundColor: bgColor }}
                className="relative flex items-center justify-center transition-colors duration-100"
                onClick={() => handleSquareClick(sq, piece?.color)}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!interactive) return;
                  const sourceSq = e.dataTransfer.getData('text/plain') || dragFrom;
                  if (sourceSq && sourceSq !== sq) {
                    attemptMove(sourceSq, sq);
                  }
                  setDragFrom(null);
                }}
              >
                {isCheckSq && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.52) 0%, rgba(220,38,38,0.12) 70%, transparent 100%)',
                    }}
                  />
                )}

                {visualCol === 0 && (
                  <span
                    className="absolute top-0.5 left-1 font-mono text-[9px] font-semibold leading-none pointer-events-none"
                    style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                  >
                    {RANKS[r]}
                  </span>
                )}

                {visualRow === 7 && (
                  <span
                    className="absolute bottom-0.5 right-1 font-mono text-[9px] font-semibold leading-none pointer-events-none"
                    style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                  >
                    {FILES[c]}
                  </span>
                )}

                {pieceCode && (
                  <div
                    draggable={interactive && piece?.color === chess.turn()}
                    onDragStart={(e) => {
                      if (!interactive || piece?.color !== chess.turn()) return;
                      setDragFrom(sq);
                      setSelectedSquare(sq);
                      e.dataTransfer.setData('text/plain', sq);
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    className={`w-[86%] h-[86%] z-10 transition-transform duration-100 ${
                      interactive && piece?.color === chess.turn()
                        ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]'
                        : 'cursor-default'
                    }`}
                  >
                    <ChessPieceSvg piece={pieceCode} />
                  </div>
                )}

                {isTarget && !pieceCode && (
                  <span className="w-3 h-3 rounded-full bg-[#1E40AF]/35 pointer-events-none z-20" />
                )}

                {isTarget && pieceCode && (
                  <span className="absolute inset-1 rounded-full border-[3px] border-[#1E40AF]/45 pointer-events-none z-20" />
                )}
              </div>
            );
          })
        )}
      </div>

      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-30"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="arrow-head-primary"
              markerWidth="4.2"
              markerHeight="4.2"
              refX="2.7"
              refY="2.1"
              orient="auto"
            >
              <polygon points="0 0, 4.2 2.1, 0 4.2" fill="#1E40AF" fillOpacity="0.82" />
            </marker>
            <marker
              id="arrow-head-secondary"
              markerWidth="4.2"
              markerHeight="4.2"
              refX="2.7"
              refY="2.1"
              orient="auto"
            >
              <polygon points="0 0, 4.2 2.1, 0 4.2" fill="#0F766E" fillOpacity="0.48" />
            </marker>
          </defs>
          {arrows.map((arrow, idx) => {
            const p1 = squareCenter(arrow.from, orientation);
            const p2 = squareCenter(arrow.to, orientation);
            if (!p1 || !p2) return null;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = 22;
            const x2 = p2.x - (dx / len) * shorten;
            const y2 = p2.y - (dy / len) * shorten;

            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={x2}
                y2={y2}
                stroke={arrow.primary ? '#1E40AF' : '#0F766E'}
                strokeOpacity={arrow.primary ? 0.82 : 0.45}
                strokeWidth={arrow.primary ? 15 : 11}
                strokeLinecap="round"
                markerEnd={
                  arrow.primary ? 'url(#arrow-head-primary)' : 'url(#arrow-head-secondary)'
                }
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};
