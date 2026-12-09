export type GameDbFormat = 'pgn' | 'si4' | 'si5';
export type GameResultTag = '1-0' | '0-1' | '1/2-1/2' | '*';

export interface GameDbInfo {
  loaded: boolean;
  format?: GameDbFormat;
  filePath: string | null;
  name?: string;
  totalGames: number;
  sizeBytes?: number;
}

export interface RecentDatabase {
  filePath: string;
  format: GameDbFormat;
  name: string;
  totalGames: number;
  lastOpenedAt: string;
}

export interface GameDatabaseStatusResponse {
  database: GameDbInfo;
  recent: RecentDatabase[];
  loadError?: string;
}

export interface GameSummary {
  /** Index 0-based dans la base. */
  index: number;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  event: string;
  site: string;
  date: string;
  year?: number;
  round: string;
  result: GameResultTag;
  eco?: string;
  plyCount?: number;
  hasComments?: boolean;
  hasVariations?: boolean;
}

export interface GameFilter {
  player?: string;
  white?: string;
  black?: string;
  event?: string;
  eco?: string;
  result?: GameResultTag;
  minYear?: number;
  maxYear?: number;
  minElo?: number;
  maxElo?: number;
  minPlies?: number;
  /** Ne retenir que les parties se terminant par un échec et mat. */
  endsInMate?: boolean;
  /** Page 1-based. */
  page?: number;
  pageSize?: number;
}

export interface GamePage {
  items: GameSummary[];
  page: number;
  pageSize: number;
  /** Nombre exact de parties correspondantes si connu, sinon null (scan arrêté tôt). */
  totalMatches: number | null;
  hasMore: boolean;
  scannedCount?: number;
  truncated?: boolean;
}

export interface PlayerIndexEntry {
  name: string;
  /** Nombre de parties si connu directement sans scan complet (ex. PGN). */
  games?: number;
}

export interface PlayerIndexQuery {
  /** Recherche par sous-chaîne (insensible à la casse). */
  q?: string;
  /** Filtre par initiale (ex. "A".."Z"). */
  prefix?: string;
  /** Page 1-based. */
  page?: number;
  pageSize?: number;
}

export interface PlayerIndexPage {
  items: PlayerIndexEntry[];
  page: number;
  pageSize: number;
  totalMatches: number;
  totalPlayers: number;
  hasMore: boolean;
}

/**
 * Nœud brut d'une partie retourné par le serveur.
 * Les lecteurs SCID renseignent `uci`, le lecteur PGN renseigne `san`.
 * Le client enrichit chaque nœud en SAN + UCI + FEN via chess.js.
 */
export interface RawMoveNode {
  uci?: string;
  san?: string;
  /** Coup nul (-- / Z0) utilisé dans certaines analyses. */
  isNull?: boolean;
  nags?: number[];
  comment?: string;
  variations?: RawMoveNode[][];
}

export interface LoadedGame {
  index: number;
  summary: GameSummary;
  headers: Record<string, string>;
  startFen?: string;
  rootComment?: string;
  moves: RawMoveNode[];
  result: GameResultTag;
}

/** Symboles standards pour les Numeric Annotation Glyphs (NAG). */
export const NAG_GLYPHS: Readonly<Record<number, string>> = {
  1: '!',
  2: '?',
  3: '!!',
  4: '??',
  5: '!?',
  6: '?!',
  7: '□',
  10: '=',
  11: '=',
  13: '∞',
  14: '⩲',
  15: '⩱',
  16: '±',
  17: '∓',
  18: '+-',
  19: '-+',
  22: '⨀',
  23: '⨀',
  32: '⟳',
  33: '⟳',
  36: '→',
  37: '→',
  40: '↑',
  41: '↑',
  132: '⇆',
  133: '⇆',
  140: '∆',
  146: 'N',
};

export function formatNag(nag: number): string {
  return NAG_GLYPHS[nag] ?? `$${nag}`;
}

export interface HumanOpeningMoveStat {
  readonly uci: string;
  readonly san?: string;
  readonly games: number;
  /** Part en % parmi tous les coups joués dans cette position (0..100). */
  readonly sharePct: number;
  /** Score moyen (Victoire + 0.5 * Nulle) du camp qui joue ce coup, en % (0..100). */
  readonly scoreForMoverPct: number;
  readonly whiteWins: number;
  readonly draws: number;
  readonly blackWins: number;
}

export interface HumanOpeningPositionNode {
  /** FEN normalisé sur 4 champs (pièces, trait, roques, en-passant). */
  readonly fenKey: string;
  readonly fullFen: string;
  readonly turn: 'w' | 'b';
  readonly totalGames: number;
  readonly moves: readonly HumanOpeningMoveStat[];
}

export interface HumanCriticalNode {
  readonly fenKey: string;
  readonly fullFen: string;
  readonly turn: 'w' | 'b';
  readonly ply: number;
  /** Séquence d'accès UCI depuis la position initiale pour atteindre ce nœud. */
  readonly sampleLineUci: readonly string[];
  readonly totalGames: number;
  readonly bestPopularMove: HumanOpeningMoveStat;
  readonly trapSecondMove: HumanOpeningMoveStat;
  /** Chute du taux de réussite (en points de %) si l'on joue le 2e coup populaire au lieu du 1er. */
  readonly scoreDropPct: number;
}

export interface HumanOpeningTreeRequest {
  readonly minElo?: number;
  readonly maxElo?: number;
  readonly eco?: string;
  readonly maxGames?: number;
  readonly maxPlies?: number;
}

export interface HumanOpeningTreeResponse {
  readonly sampledGames: number;
  readonly maxPlies: number;
  readonly minElo?: number;
  readonly maxElo?: number;
  readonly eco?: string;
  /** Dictionnaire indexé par `fenKey` (4 premiers champs du FEN). */
  readonly positions: Record<string, HumanOpeningPositionNode>;
  readonly criticalNodes: readonly HumanCriticalNode[];
}

export interface ExtractDatabaseEndgameRequest {
  /** Nombre maximal de pièces sur l'échiquier (3..7, défaut 5 pour Syzygy exact 3-5 pièces). */
  readonly maxPieces?: number;
  readonly minElo?: number;
}

export interface ExtractedDatabaseEndgame {
  readonly fen: string;
  readonly turn: 'w' | 'b';
  readonly pieceCount: number;
  readonly materialTag: string;
  readonly ply: number;
  readonly moveNumber: number;
  readonly summary: GameSummary;
}
