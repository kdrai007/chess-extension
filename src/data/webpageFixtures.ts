import type { ExtensionSettings, SavedPosition, WebpageFixture } from '../types/chess';
import { STANDARD_START_FEN, buildMovesFromSan, formatPgn } from '../utils/chessHelpers';

export const OS_STOCKFISH_PRESETS: Record<'macos' | 'linux' | 'windows', string> = {
  macos: '/opt/homebrew/bin/stockfish',
  linux: '/usr/games/stockfish',
  windows: 'C:\\Stockfish\\stockfish-windows-x86-64-avx2.exe',
};

export function detectDefaultHostOs(): 'macos' | 'linux' | 'windows' {
  if (typeof navigator === 'undefined') return 'linux';
  const ua = `${navigator.platform || ''} ${navigator.userAgent || ''}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

const initialOs = detectDefaultHostOs();

export const DEFAULT_SETTINGS: ExtensionSettings = {
  extensionName: 'GambitLens',
  hostName: 'com.gambitlens.stockfish',
  stockfishPath: OS_STOCKFISH_PRESETS[initialOs],
  hostOs: initialOs,
  extensionId: 'abcdefghijklmnopqrstuvwxyzabcdef',
  depth: 18,
  multiPv: 3,
  threads: 4,
  hashMb: 256,
  showArrows: true,
  autoScan: false,
  soundEnabled: true,
  boardTheme: 'sage',
};

export const WEBPAGE_FIXTURES: WebpageFixture[] = [
  {
    id: 'lichess-najdorf',
    tabTitle: 'Lichess · Classical 15+10',
    url: 'https://lichess.org/g8k2P9mQ/white',
    siteLabel: 'lichess.org',
    adapterType: 'lichess',
    title: 'Rated Classical · Sicilian Najdorf',
    subtitle: 'Live game board using cg-board DOM coordinates and SAN move list',
    openingLabel: 'Sicilian Defense: Najdorf',
    headers: {
      Event: 'Lichess Rated Classical',
      Site: 'lichess.org',
      Date: '2026.12.03',
      White: 'M. Lindholm (2245)',
      Black: 'K. Varma (2218)',
      Result: '*',
    },
    initialFen: STANDARD_START_FEN,
    movesSan: [
      'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6',
      'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7', 'Qd2', 'O-O', 'O-O-O', 'Nbd7',
      'g4', 'b5', 'g5', 'b4',
    ],
    orientation: 'w',
  },
  {
    id: 'chesscom-tactic',
    tabTitle: 'Chess.com · Rated Puzzle',
    url: 'https://www.chess.com/puzzles/rated/491820',
    siteLabel: 'chess.com',
    adapterType: 'chesscom',
    title: 'Tactical Study · Back-Rank Decoy',
    subtitle: 'Board encoded via wc-chess-board .piece square-XY classes',
    openingLabel: 'Tactical Middlegame',
    headers: {
      Event: 'Chess.com Tactical Puzzle #491820',
      Site: 'chess.com',
      Date: '2026.12.03',
      White: 'White to Move',
      Black: 'Defense',
      Result: '*',
    },
    initialFen: 'r4rk1/pp2qppp/2n1bn2/2bp4/8/1PN1PN2/PBPPQPPP/R3KB1R w KQ - 4 11',
    movesSan: ['Na4', 'Bb4', 'c3', 'Ba5', 'O-O-O', 'Rac8', 'Kb1'],
    orientation: 'w',
  },
  {
    id: 'journal-opera',
    tabTitle: 'Chess Journal · Morphy Study',
    url: 'https://editorial.chessjournal.org/studies/opera-game',
    siteLabel: 'chessjournal.org',
    adapterType: 'article',
    title: 'Paul Morphy at the Paris Opera, 1858',
    subtitle: 'Editorial article with embedded board diagram and annotated PGN block',
    openingLabel: 'Philidor Defense',
    headers: {
      Event: 'Paris Opera House',
      Site: 'Paris FRA',
      Date: '1858.10.21',
      White: 'Paul Morphy',
      Black: 'Duke Karl / Count Isouard',
      Result: '1-0',
    },
    initialFen: STANDARD_START_FEN,
    movesSan: [
      'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5',
      'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5',
      'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6',
    ],
    orientation: 'w',
    articleExcerpt:
      'Before playing the famous 16.Qb8+! queen sacrifice, Morphy kept every single piece magnetized toward the pinned rook on d7. Right-click the diagram or press Alt+Shift+S to capture the full PGN into GambitLens.',
  },
  {
    id: 'custom-sandbox',
    tabTitle: 'Sandbox · Custom FEN / PGN',
    url: 'https://sandbox.local/chess-inspector',
    siteLabel: 'sandbox.local',
    adapterType: 'sandbox',
    title: 'Custom Webpage Board & PGN Sandbox',
    subtitle: 'Paste any FEN or PGN below to test live DOM detection and context-menu scanning',
    openingLabel: 'Custom Study',
    headers: {
      Event: 'Custom Webpage Sandbox',
      Site: 'sandbox.local',
      Date: '2026.12.03',
      White: 'Player A',
      Black: 'Player B',
      Result: '*',
    },
    initialFen: 'r1bqk2r/ppp2ppp/2n2n2/2bpp3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 2 6',
    movesSan: [],
    orientation: 'w',
  },
];

export function createSeedLibrary(): SavedPosition[] {
  const opera = WEBPAGE_FIXTURES[2];
  const operaBuilt = buildMovesFromSan(opera.initialFen, opera.movesSan);
  const najdorf = WEBPAGE_FIXTURES[0];
  const najdorfBuilt = buildMovesFromSan(najdorf.initialFen, najdorf.movesSan);

  return [
    {
      id: 'seed-opera-1858',
      title: 'Morphy Opera — Pre-Sacrifice Position',
      fen: operaBuilt.finalFen,
      initialFen: opera.initialFen,
      moves: operaBuilt.moves,
      headers: opera.headers,
      pgn: formatPgn(opera.headers, opera.initialFen, operaBuilt.moves),
      sourceSite: 'chessjournal.org',
      openingLabel: 'Philidor Defense',
      evalSummary: '+4.85',
      notes: '16.Bxd7+ Nxd7 17.Qb8+! leads to forced mate on d8.',
      starred: true,
      savedAt: '2026-12-03T05:10:00Z',
    },
    {
      id: 'seed-najdorf-b4',
      title: 'English Attack · 12...b4 Counterplay',
      fen: najdorfBuilt.finalFen,
      initialFen: najdorf.initialFen,
      moves: najdorfBuilt.moves,
      headers: najdorf.headers,
      pgn: formatPgn(najdorf.headers, najdorf.initialFen, najdorfBuilt.moves),
      sourceSite: 'lichess.org',
      openingLabel: 'Sicilian Defense: Najdorf',
      evalSummary: '+0.42',
      notes: 'Compare 13.gxf6 versus 13.Nce2 in the English Attack.',
      starred: false,
      savedAt: '2026-12-02T19:40:00Z',
    },
  ];
}
