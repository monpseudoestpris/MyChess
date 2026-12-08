import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { SquareHighlight } from '../../components/board/boardTypes';

export const CORE_CENTER_SQUARES: readonly Square[] = ['d4', 'e4', 'd5', 'e5'];
export const EXTENDED_CENTER_SQUARES: readonly Square[] = [
  'c3', 'd3', 'e3', 'f3',
  'c4', 'f4',
  'c5', 'f5',
  'c6', 'd6', 'e6', 'f6',
];

const FILES = 'abcdefgh';
const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface CenterSquareDetail {
  square: Square;
  zone: 'core' | 'extended';
  occupant: { color: Color; type: PieceSymbol } | null;
  whiteAttackers: number;
  blackAttackers: number;
  /** Contrôle total (attaquants + 1 si occupée par le camp). */
  whiteControl: number;
  blackControl: number;
  diff: number;
}

export interface CenterControlReport {
  squares: CenterSquareDetail[];
  coreWhite: number;
  coreBlack: number;
  extendedWhite: number;
  extendedBlack: number;
  whiteCenterPawns: number;
  blackCenterPawns: number;
  verdict: 'white' | 'black' | 'balanced';
  summary: string;
}

export interface PositionFactorsReport {
  material: {
    white: number;
    black: number;
    diff: number;
    whiteBishopPair: boolean;
    blackBishopPair: boolean;
  };
  pawns: {
    whiteIsolated: number;
    blackIsolated: number;
    whiteDoubled: number;
    blackDoubled: number;
    whitePassed: number;
    blackPassed: number;
    whiteIslands: number;
    blackIslands: number;
  };
  kingSafety: {
    whiteKingSquare: Square | null;
    blackKingSquare: Square | null;
    whiteCastled: boolean;
    blackCastled: boolean;
    whiteShieldPawns: number;
    blackShieldPawns: number;
  };
  activity: {
    openFiles: string[];
    whiteSemiOpen: string[];
    blackSemiOpen: string[];
    whiteUndevelopedMinors: number;
    blackUndevelopedMinors: number;
  };
  center: CenterControlReport;
  insights: string[];
}

function safeChess(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

export function analyzeCenterControl(fen: string): CenterControlReport {
  const chess = safeChess(fen);
  if (!chess) {
    return {
      squares: [],
      coreWhite: 0,
      coreBlack: 0,
      extendedWhite: 0,
      extendedBlack: 0,
      whiteCenterPawns: 0,
      blackCenterPawns: 0,
      verdict: 'balanced',
      summary: 'Position invalide.',
    };
  }

  const allSquares: Array<{ sq: Square; zone: 'core' | 'extended' }> = [
    ...CORE_CENTER_SQUARES.map((sq) => ({ sq, zone: 'core' as const })),
    ...EXTENDED_CENTER_SQUARES.map((sq) => ({ sq, zone: 'extended' as const })),
  ];

  let coreWhite = 0;
  let coreBlack = 0;
  let extendedWhite = 0;
  let extendedBlack = 0;
  let whiteCenterPawns = 0;
  let blackCenterPawns = 0;

  const squares: CenterSquareDetail[] = allSquares.map(({ sq, zone }) => {
    const piece = chess.get(sq);
    const occupant = piece ? { color: piece.color, type: piece.type } : null;
    const whiteAttackers = chess.attackers(sq, 'w').length;
    const blackAttackers = chess.attackers(sq, 'b').length;
    const whiteControl = whiteAttackers + (occupant?.color === 'w' ? 1 : 0);
    const blackControl = blackAttackers + (occupant?.color === 'b' ? 1 : 0);
    const diff = whiteControl - blackControl;

    if (zone === 'core') {
      coreWhite += whiteControl;
      coreBlack += blackControl;
      if (occupant?.type === 'p') {
        if (occupant.color === 'w') whiteCenterPawns += 1;
        else blackCenterPawns += 1;
      }
    } else {
      extendedWhite += whiteControl;
      extendedBlack += blackControl;
    }

    return {
      square: sq,
      zone,
      occupant,
      whiteAttackers,
      blackAttackers,
      whiteControl,
      blackControl,
      diff,
    };
  });

  const weightedDiff = (coreWhite - coreBlack) * 2 + (extendedWhite - extendedBlack);
  const verdict: 'white' | 'black' | 'balanced' =
    weightedDiff >= 3 ? 'white' : weightedDiff <= -3 ? 'black' : 'balanced';

  const summary =
    verdict === 'white'
      ? `Les Blancs dominent le centre (${coreWhite} vs ${coreBlack} au centre restreint).`
      : verdict === 'black'
        ? `Les Noirs dominent le centre (${coreBlack} vs ${coreWhite} au centre restreint).`
        : `Le centre est équilibré (${coreWhite} vs ${coreBlack} au centre restreint).`;

  return {
    squares,
    coreWhite,
    coreBlack,
    extendedWhite,
    extendedBlack,
    whiteCenterPawns,
    blackCenterPawns,
    verdict,
    summary,
  };
}

export type CenterOverlayScope = 'none' | 'core' | 'extended';

export function buildCenterHighlights(
  report: CenterControlReport,
  scope: CenterOverlayScope,
): SquareHighlight[] {
  if (scope === 'none') return [];
  return report.squares
    .filter((s) => scope === 'extended' || s.zone === 'core')
    .map((s): SquareHighlight => {
      const baseOpacity = s.zone === 'core' ? 0.38 : 0.22;
      if (s.diff > 0) {
        return {
          square: s.square,
          color: '#6fd18e',
          opacity: Math.min(0.54, baseOpacity + Math.min(3, s.diff) * 0.05),
          badge: `+${s.diff}`,
        };
      }
      if (s.diff < 0) {
        return {
          square: s.square,
          color: '#60a5fa',
          opacity: Math.min(0.54, baseOpacity + Math.min(3, -s.diff) * 0.05),
          badge: `${s.diff}`,
        };
      }
      return {
        square: s.square,
        color: '#e8b85a',
        opacity: s.whiteControl > 0 ? baseOpacity * 0.78 : 0.14,
        ...(s.whiteControl > 0 ? { badge: '=' } : {}),
      };
    });
}

function countIslands(pawnFiles: number[]): number {
  let islands = 0;
  let inIsland = false;
  for (let f = 0; f < 8; f++) {
    if ((pawnFiles[f] ?? 0) > 0) {
      if (!inIsland) {
        islands += 1;
        inIsland = true;
      }
    } else {
      inIsland = false;
    }
  }
  return islands;
}

export function analyzePositionFactors(fen: string): PositionFactorsReport {
  const center = analyzeCenterControl(fen);
  const chess = safeChess(fen);
  if (!chess) {
    return {
      material: { white: 0, black: 0, diff: 0, whiteBishopPair: false, blackBishopPair: false },
      pawns: {
        whiteIsolated: 0, blackIsolated: 0, whiteDoubled: 0, blackDoubled: 0,
        whitePassed: 0, blackPassed: 0, whiteIslands: 0, blackIslands: 0,
      },
      kingSafety: {
        whiteKingSquare: null, blackKingSquare: null, whiteCastled: false, blackCastled: false,
        whiteShieldPawns: 0, blackShieldPawns: 0,
      },
      activity: {
        openFiles: [], whiteSemiOpen: [], blackSemiOpen: [],
        whiteUndevelopedMinors: 0, blackUndevelopedMinors: 0,
      },
      center,
      insights: [],
    };
  }

  let matW = 0;
  let matB = 0;
  let bishopsW = 0;
  let bishopsB = 0;
  const pawnFilesW = Array<number>(8).fill(0);
  const pawnFilesB = Array<number>(8).fill(0);
  const pawnsW: Array<{ f: number; r: number }> = [];
  const pawnsB: Array<{ f: number; r: number }> = [];
  let kingW: { f: number; r: number; sq: Square } | null = null;
  let kingB: { f: number; r: number; sq: Square } | null = null;
  let undevelW = 0;
  let undevelB = 0;

  const board = chess.board();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = board[row]?.[col];
      if (!cell) continue;
      const rank = 8 - row; // 1..8
      const val = PIECE_VALUES[cell.type];
      if (cell.color === 'w') {
        matW += val;
        if (cell.type === 'b') bishopsW += 1;
        if (cell.type === 'p') {
          pawnFilesW[col] = (pawnFilesW[col] ?? 0) + 1;
          pawnsW.push({ f: col, r: rank });
        }
        if (cell.type === 'k') kingW = { f: col, r: rank, sq: cell.square };
        if ((cell.type === 'n' || cell.type === 'b') && rank === 1) undevelW += 1;
      } else {
        matB += val;
        if (cell.type === 'b') bishopsB += 1;
        if (cell.type === 'p') {
          pawnFilesB[col] = (pawnFilesB[col] ?? 0) + 1;
          pawnsB.push({ f: col, r: rank });
        }
        if (cell.type === 'k') kingB = { f: col, r: rank, sq: cell.square };
        if ((cell.type === 'n' || cell.type === 'b') && rank === 8) undevelB += 1;
      }
    }
  }

  const countIsolated = (pf: number[]) =>
    pf.reduce((acc, c, f) => acc + (c > 0 && (pf[f - 1] ?? 0) === 0 && (pf[f + 1] ?? 0) === 0 ? c : 0), 0);
  const countDoubled = (pf: number[]) =>
    pf.reduce((acc, c) => acc + (c > 1 ? c - 1 : 0), 0);

  const whitePassed = pawnsW.filter(
    (p) => !pawnsB.some((bp) => Math.abs(bp.f - p.f) <= 1 && bp.r > p.r),
  ).length;
  const blackPassed = pawnsB.filter(
    (p) => !pawnsW.some((wp) => Math.abs(wp.f - p.f) <= 1 && wp.r < p.r),
  ).length;

  const openFiles: string[] = [];
  const whiteSemiOpen: string[] = [];
  const blackSemiOpen: string[] = [];
  for (let f = 0; f < 8; f++) {
    const wCount = pawnFilesW[f] ?? 0;
    const bCount = pawnFilesB[f] ?? 0;
    const fileName = FILES[f] as string;
    if (wCount === 0 && bCount === 0) openFiles.push(fileName);
    else if (wCount === 0 && bCount > 0) whiteSemiOpen.push(fileName);
    else if (bCount === 0 && wCount > 0) blackSemiOpen.push(fileName);
  }

  const whiteCastled = Boolean(kingW && kingW.r === 1 && (kingW.f >= 6 || kingW.f <= 2));
  const blackCastled = Boolean(kingB && kingB.r === 8 && (kingB.f >= 6 || kingB.f <= 2));
  const shieldCount = (king: { f: number; r: number } | null, pawns: Array<{ f: number; r: number }>, dir: 1 | -1) => {
    if (!king) return 0;
    return pawns.filter((p) => Math.abs(p.f - king.f) <= 1 && (p.r === king.r + dir || p.r === king.r + dir * 2)).length;
  };
  const whiteShieldPawns = shieldCount(kingW, pawnsW, 1);
  const blackShieldPawns = shieldCount(kingB, pawnsB, -1);

  const whiteIsolated = countIsolated(pawnFilesW);
  const blackIsolated = countIsolated(pawnFilesB);
  const whiteDoubled = countDoubled(pawnFilesW);
  const blackDoubled = countDoubled(pawnFilesB);
  const whiteIslands = countIslands(pawnFilesW);
  const blackIslands = countIslands(pawnFilesB);

  const insights: string[] = [];
  const matDiff = matW - matB;
  if (matDiff !== 0) {
    insights.push(
      matDiff > 0
        ? `Avantage matériel Blancs (+${matDiff} pt${matDiff > 1 ? 's' : ''}).`
        : `Avantage matériel Noirs (+${-matDiff} pt${-matDiff > 1 ? 's' : ''}).`,
    );
  }
  if (bishopsW >= 2 && bishopsB < 2) insights.push('Les Blancs disposent de la paire de fous.');
  if (bishopsB >= 2 && bishopsW < 2) insights.push('Les Noirs disposent de la paire de fous.');
  if (center.verdict !== 'balanced') insights.push(center.summary);
  if (whitePassed > 0 || blackPassed > 0) {
    insights.push(`Pions passés : ${whitePassed} Blancs · ${blackPassed} Noirs.`);
  }
  if (whiteIsolated > blackIsolated) insights.push(`Faiblesse potentielle : ${whiteIsolated} pion(s) isolé(s) côté Blancs.`);
  if (blackIsolated > whiteIsolated) insights.push(`Faiblesse potentielle : ${blackIsolated} pion(s) isolé(s) côté Noirs.`);
  if (openFiles.length > 0) insights.push(`Colonne(s) ouverte(s) : ${openFiles.join(', ')}.`);
  if (undevelW !== undevelB && (undevelW >= 2 || undevelB >= 2)) {
    insights.push(
      undevelW < undevelB
        ? `Avance de développement Blancs (${undevelB - undevelW} pièce(s) mineure(s)).`
        : `Avance de développement Noirs (${undevelW - undevelB} pièce(s) mineure(s)).`,
    );
  }

  return {
    material: {
      white: matW,
      black: matB,
      diff: matDiff,
      whiteBishopPair: bishopsW >= 2,
      blackBishopPair: bishopsB >= 2,
    },
    pawns: {
      whiteIsolated,
      blackIsolated,
      whiteDoubled,
      blackDoubled,
      whitePassed,
      blackPassed,
      whiteIslands,
      blackIslands,
    },
    kingSafety: {
      whiteKingSquare: kingW?.sq ?? null,
      blackKingSquare: kingB?.sq ?? null,
      whiteCastled,
      blackCastled,
      whiteShieldPawns,
      blackShieldPawns,
    },
    activity: {
      openFiles,
      whiteSemiOpen,
      blackSemiOpen,
      whiteUndevelopedMinors: undevelW,
      blackUndevelopedMinors: undevelB,
    },
    center,
    insights,
  };
}
