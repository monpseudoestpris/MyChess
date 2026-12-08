import { Chess } from 'chess.js';
import type { PieceColor } from '@rcg/shared';

export interface PvStep {
  /** Indice 1-based dans la variante (1..N) */
  stepIndex: number;
  uci: string;
  san: string;
  from: string;
  to: string;
  fen: string;
  /** Camp au trait après ce coup */
  turn: PieceColor;
  /** Camp qui vient de jouer ce coup */
  side: PieceColor;
  moveNumber: number;
  inCheck: boolean;
}

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function parseStartMoveMeta(fen: string): { turn: PieceColor; moveNumber: number } {
  const parts = fen.trim().split(/\s+/);
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const num = Number.parseInt(parts[5] ?? '1', 10);
  return { turn, moveNumber: Number.isFinite(num) && num > 0 ? num : 1 };
}

/**
 * Déroule intégralement une variante UCI (PV) depuis `baseFen` en coups jouables SAN + FEN,
 * sans troncature arbitraire (ex. 10, 15, 20 coups) jusqu'au premier coup illégal ou `maxPlies`.
 */
export function buildPvSteps(
  baseFen: string,
  pvUci: readonly string[],
  maxPlies = 30,
): PvStep[] {
  if (pvUci.length === 0) return [];
  let chess: Chess;
  try {
    chess = new Chess(baseFen);
  } catch {
    return [];
  }

  const startMeta = parseStartMoveMeta(baseFen);
  let moveNumber = startMeta.moveNumber;
  const steps: PvStep[] = [];
  const limit = Math.min(pvUci.length, maxPlies);

  for (let i = 0; i < limit; i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    const side: PieceColor = chess.turn();
    try {
      const mv = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci[4] ? { promotion: uci[4] } : {}),
      });
      steps.push({
        stepIndex: i + 1,
        uci,
        san: mv.san,
        from: mv.from,
        to: mv.to,
        fen: chess.fen(),
        turn: chess.turn(),
        side,
        moveNumber,
        inCheck: chess.inCheck(),
      });
      if (side === 'b') moveNumber++;
    } catch {
      break;
    }
  }

  return steps;
}

function boardMaterialBalance(chess: Chess, perspective: PieceColor): number {
  let score = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const val = PIECE_VALUES[cell.type] ?? 0;
      score += cell.color === perspective ? val : -val;
    }
  }
  return score;
}

/**
 * Estime le gain ou la perte matérielle nette (en pions) pour `perspective`
 * entre `baseFen` et la fin de la variante (sur les 8 premiers demi-coups tactiques).
 */
export function estimatePvMaterialDelta(
  baseFen: string,
  pvUci: readonly string[],
  perspective: PieceColor,
  maxPlies = 8,
): number {
  if (pvUci.length === 0) return 0;
  let chess: Chess;
  try {
    chess = new Chess(baseFen);
  } catch {
    return 0;
  }
  const before = boardMaterialBalance(chess, perspective);
  const limit = Math.min(pvUci.length, maxPlies);
  let played = 0;
  for (let i = 0; i < limit; i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    try {
      chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci[4] ? { promotion: uci[4] } : {}),
      });
      played++;
    } catch {
      break;
    }
  }
  if (played === 0) return 0;
  return boardMaterialBalance(chess, perspective) - before;
}

/** Formate un coup d'une PV avec son préfixe de numéro de coup (ex. `14. Cf3`, `14... e5`). */
export function formatPvStepLabel(step: PvStep, isFirstInDisplay: boolean): string {
  if (step.side === 'w') return `${step.moveNumber}. ${step.san}`;
  return isFirstInDisplay ? `${step.moveNumber}... ${step.san}` : step.san;
}
