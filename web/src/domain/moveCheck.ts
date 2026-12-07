import type { PieceColor, UciScore } from '@rcg/shared';

export type MoveWarningSeverity = 'inaccuracy' | 'mistake' | 'blunder';

export interface EvalSnapshot {
  fen: string;
  turn: PieceColor;
  score: UciScore;
  bestMove?: string;
}

export interface MoveWarning {
  uci: string;
  san: string;
  severity: MoveWarningSeverity;
  /** Perte estimée en centipions (omise lors d'un basculement de mat). */
  cpLoss?: number;
  reason: string;
  bestMoveUci?: string;
  bestMoveSan?: string;
}

/** Seuil (centipions) pour détecter un coup épouvantable (grosse gaffe : perte ≥ 3,5 pions). */
export const BLUNDER_CP = 350;

const STORAGE_KEY = 'mychess.moveCheck.v1';

export function loadMoveCheckEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMoveCheckEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch { /* sandbox / CSP */ }
}

/** Convertit un score UCI (toujours du point de vue du camp au trait) vers le point de vue de `player`. */
export function scoreForSide(score: UciScore, scoreTurn: PieceColor, player: PieceColor): UciScore {
  return scoreTurn === player ? score : { kind: score.kind, value: -score.value };
}

/**
 * Évalue un coup candidat en comparant la position avant et après le coup.
 * Retourne `null` si le coup est satisfaisant, ou un `MoveWarning` s'il faut demander confirmation.
 */
export function evaluateCandidateMove(params: {
  uci: string;
  san: string;
  mover: PieceColor;
  before: EvalSnapshot | null;
  after: EvalSnapshot | null;
  bestMoveSan?: string;
}): MoveWarning | null {
  const { uci, san, mover, before, after, bestMoveSan } = params;
  if (!before || !after) return null;
  if (before.bestMove && before.bestMove === uci) return null;

  const prev = scoreForSide(before.score, before.turn, mover);
  const next = scoreForSide(after.score, after.turn, mover);
  const bestMeta = {
    ...(before.bestMove ? { bestMoveUci: before.bestMove } : {}),
    ...(bestMoveSan ? { bestMoveSan } : {}),
  };

  // 1. Le joueur entre dans un mat forcé adverse qu'il ne subissait pas avant
  if (next.kind === 'mate' && next.value < 0 && !(prev.kind === 'mate' && prev.value < 0)) {
    return {
      uci,
      san,
      severity: 'blunder',
      reason: `Ce coup permet un mat forcé en ${Math.abs(next.value)}.`,
      ...bestMeta,
    };
  }

  // 2. Le joueur avait un mat forcé et l'a laissé échapper vers une position non gagnante
  if (prev.kind === 'mate' && prev.value > 0) {
    const stillForcedMate = next.kind === 'mate' && next.value > 0;
    const stillWinning = next.kind === 'cp' && next.value >= 350;
    if (!stillForcedMate && !stillWinning) {
      return {
        uci,
        san,
        severity: 'blunder',
        reason: 'Ce coup laisse échapper un mat forcé.',
        ...bestMeta,
      };
    }
    return null;
  }

  // 3. Les deux positions sont évaluées en centipions : n'alerter que sur grosse gaffe (≥ 3,5 pions)
  if (prev.kind === 'cp' && next.kind === 'cp') {
    // Position déjà archi-gagnante ou déjà perdue sans appel : éviter le bruit
    if (prev.value >= 700 && next.value >= 400) return null;
    if (prev.value <= -600 && next.value <= -600) return null;

    const cpLoss = prev.value - next.value;
    if (cpLoss < BLUNDER_CP) return null;

    const pawns = (cpLoss / 100).toFixed(1).replace('.', ',');
    return {
      uci,
      san,
      severity: 'blunder',
      cpLoss,
      reason: `Grosse gaffe (−${pawns} pions).`,
      ...bestMeta,
    };
  }

  return null;
}
