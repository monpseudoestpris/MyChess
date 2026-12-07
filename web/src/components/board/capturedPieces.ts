import { parseFenPieces } from './boardTypes';

export type CapturedPieceType = 'q' | 'r' | 'b' | 'n' | 'p';

export interface CapturedGroup {
  type: CapturedPieceType;
  count: number;
}

export interface CapturedSummary {
  /** Pièces noires prises par les Blancs (triées de la Dame au Pion). */
  byWhite: CapturedGroup[];
  /** Pièces blanches prises par les Noirs (triées de la Dame au Pion). */
  byBlack: CapturedGroup[];
  /** Avantage matériel des Blancs en points (0 si égalité ou retard). */
  whiteAdvantage: number;
  /** Avantage matériel des Noirs en points (0 si égalité ou retard). */
  blackAdvantage: number;
}

const ORDER: readonly CapturedPieceType[] = ['q', 'r', 'b', 'n', 'p'];

const START_COUNTS: Record<CapturedPieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_VALUES: Record<CapturedPieceType, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

function isCapturedType(t: string): t is CapturedPieceType {
  return t === 'q' || t === 'r' || t === 'b' || t === 'n' || t === 'p';
}

/** Calcule les pièces prises par chaque camp et l'écart matériel à partir d'une FEN. */
export function computeCapturedPieces(fen: string): CapturedSummary {
  const onBoard: Record<'w' | 'b', Record<CapturedPieceType, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  for (const piece of parseFenPieces(fen)) {
    if (isCapturedType(piece.type)) {
      onBoard[piece.color][piece.type] += 1;
    }
  }

  const byWhite: CapturedGroup[] = [];
  const byBlack: CapturedGroup[] = [];
  let matW = 0;
  let matB = 0;

  for (const type of ORDER) {
    matW += onBoard.w[type] * PIECE_VALUES[type];
    matB += onBoard.b[type] * PIECE_VALUES[type];

    const blackCaptured = Math.max(0, START_COUNTS[type] - onBoard.b[type]);
    if (blackCaptured > 0) byWhite.push({ type, count: blackCaptured });

    const whiteCaptured = Math.max(0, START_COUNTS[type] - onBoard.w[type]);
    if (whiteCaptured > 0) byBlack.push({ type, count: whiteCaptured });
  }

  const diff = matW - matB;
  return {
    byWhite,
    byBlack,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? -diff : 0,
  };
}
