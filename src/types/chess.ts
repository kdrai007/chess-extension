export type StudioView = 'simulator' | 'extension' | 'native-host' | 'shortcuts';

export type SidePanelTab = 'analyze' | 'pgn' | 'library' | 'settings';

export type BoardThemeId = 'sage' | 'walnut' | 'slate';

export type HostOs = 'macos' | 'linux' | 'windows';

export interface PgnHeaders {
  Event: string;
  Site: string;
  Date: string;
  White: string;
  Black: string;
  Result: string;
}

export interface MoveRecord {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenAfter: string;
  color: 'w' | 'b';
  moveNumber: number;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  pvUci: string[];
  pvSan: string[];
  nodes: number;
  nps: number;
}

export interface ScanResult {
  fen: string;
  pgn: string;
  initialFen: string;
  moves: MoveRecord[];
  headers: PgnHeaders;
  orientation: 'w' | 'b';
  detector: string;
  sourceUrl: string;
  sourceSite: string;
  title: string;
  openingLabel: string;
  boardSelector?: string;
}

export interface SavedPosition {
  id: string;
  title: string;
  fen: string;
  pgn: string;
  initialFen: string;
  moves: MoveRecord[];
  headers: PgnHeaders;
  sourceSite: string;
  openingLabel: string;
  evalSummary: string;
  notes: string;
  starred: boolean;
  savedAt: string;
}

export interface ExtensionSettings {
  extensionName: string;
  hostName: string;
  stockfishPath: string;
  hostOs: HostOs;
  extensionId: string;
  depth: number;
  multiPv: number;
  threads: number;
  hashMb: number;
  showArrows: boolean;
  autoScan: boolean;
  soundEnabled: boolean;
  boardTheme: BoardThemeId;
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  hasSelection: boolean;
  selectedText: string;
  overBoard: boolean;
}

export interface WebpageFixture {
  id: string;
  tabTitle: string;
  url: string;
  siteLabel: string;
  adapterType: 'lichess' | 'chesscom' | 'article' | 'sandbox';
  title: string;
  subtitle: string;
  openingLabel: string;
  headers: PgnHeaders;
  initialFen: string;
  movesSan: string[];
  orientation: 'w' | 'b';
  articleExcerpt?: string;
}
