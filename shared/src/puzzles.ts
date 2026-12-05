import type { EloUpdateResult } from './competition';

export interface LichessPuzzle {
  id: string;
  /** Position FEN avant le coup d'amorce adverse (moves[0]). */
  fen: string;
  /** Coups UCI : moves[0] = amorce adverse, moves[1] = joueur, moves[2] = adversaire, etc. */
  moves: string[];
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  themes: string[];
  gameUrl?: string;
  openingTags?: string[];
}

export interface PuzzleThemeStat {
  id: string;
  count: number;
}

export interface PuzzleDatasetStatus {
  loaded: boolean;
  filePath: string | null;
  fileSizeBytes?: number;
  indexedCount: number;
  minRating: number;
  maxRating: number;
  themes: PuzzleThemeStat[];
}

export interface PuzzleProgress {
  filePath: string | null;
  rating: number;
  solved: number;
  failed: number;
  streak: number;
  bestStreak: number;
  recentIds: string[];
}

export interface PuzzleStatusResponse {
  dataset: PuzzleDatasetStatus;
  progress: PuzzleProgress;
  loadError?: string;
}

export interface PuzzleFilter {
  minRating?: number;
  maxRating?: number;
  theme?: string;
  adaptive?: boolean;
}

export interface PuzzleResultInput {
  puzzleId: string;
  puzzleRating: number;
  solved: boolean;
  usedHint?: boolean;
}

export interface PuzzleResultResponse {
  progress: PuzzleProgress;
  update: EloUpdateResult;
}

/** Traductions françaises des principaux thèmes tactiques Lichess. */
export const PUZZLE_THEME_LABELS: Readonly<Record<string, string>> = {
  mate: 'Échec et mat',
  mateIn1: 'Mat en 1',
  mateIn2: 'Mat en 2',
  mateIn3: 'Mat en 3',
  mateIn4: 'Mat en 4',
  mateIn5: 'Mat en 5+',
  backRankMate: 'Mat du couloir',
  smotheredMate: 'Mat étouffé',
  arabianMate: 'Mat arabe',
  anastasiaMate: "Mat d'Anastasie",
  bodensMate: 'Mat de Boden',
  hookMate: 'Mat du crochet',
  fork: 'Fourchette',
  pin: 'Clouage',
  skewer: 'Enfilade',
  discoveredAttack: 'Attaque à la découverte',
  doubleCheck: 'Échec double',
  sacrifice: 'Sacrifice',
  deflection: 'Déviation',
  attraction: 'Attraction',
  clearance: 'Dégagement',
  interference: 'Interférence',
  decoy: 'Leurre',
  xRayAttack: 'Rayon X',
  zugzwang: 'Zugzwang',
  hangingPiece: 'Pièce en prise',
  trappedPiece: 'Pièce enfermée',
  exposedKing: 'Roi exposé',
  kingsideAttack: 'Attaque sur le roque',
  queensideAttack: "Attaque à l'aile dame",
  promotion: 'Promotion',
  underPromotion: 'Sous-promotion',
  enPassant: 'En passant',
  castling: 'Roque',
  capturingDefender: 'Élimination du défenseur',
  intermezzo: 'Coup intermédiaire',
  quietMove: 'Coup tranquille',
  defensiveMove: 'Coup défensif',
  crushing: 'Écrasant',
  advantage: 'Avantage',
  equality: 'Égalité',
  opening: 'Ouverture',
  middlegame: 'Milieu de jeu',
  endgame: 'Finale',
  pawnEndgame: 'Finale de pions',
  rookEndgame: 'Finale de tours',
  bishopEndgame: 'Finale de fous',
  knightEndgame: 'Finale de cavaliers',
  queenEndgame: 'Finale de dames',
  queenRookEndgame: 'Finale dame et tour',
  oneMove: 'Un coup',
  short: 'Court (2 coups)',
  long: 'Long (3 coups)',
  veryLong: 'Très long (4+ coups)',
  master: 'Partie de maître',
  masterVsMaster: 'Maître vs Maître',
  superGM: 'Super GM',
};

export function formatPuzzleTheme(themeId: string): string {
  return PUZZLE_THEME_LABELS[themeId] ?? themeId.replace(/([a-z])([A-Z])/g, '$1 $2');
}
