import type { AiAlternativeLine, AiPositionContext, PieceColor, PlyEval, UciScore } from '@rcg/shared';
import { pvToSan } from './chessGame';
import type { OpponentSlipReport, PositionSharpnessReport } from './intuitionAssist';
import { analyzePositionDangers } from './tacticalThreats';

export function formatUciScoreForWhite(score: UciScore | undefined | null, turn: PieceColor): string | undefined {
  if (!score) return undefined;
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') {
    return v >= 0 ? `+M${Math.abs(v)}` : `-M${Math.abs(v)}`;
  }
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

export interface BuildLiveAiContextInput {
  fen: string;
  fenBefore?: string;
  sideToMove: PieceColor;
  playerColor?: PieceColor;
  moveNumber?: number;
  playedSan?: string;
  openingName?: string;
  openingEco?: string;
  recentMovesSan?: string[];
  /** Historique complet des coups SAN depuis le début de la partie. */
  gameMovesSan?: string[];
  /** Évaluation Stockfish de la position courante (sonde Intuition / Analyste). */
  currentEval?: PlyEval | null;
  /** Évaluation Stockfish juste avant le coup joué. */
  previousEval?: PlyEval | null;
  /** Repli : évaluation brute de la barre d'évaluation. */
  fallbackEval?: { score: UciScore | null; turn: PieceColor } | null;
  sharpness?: PositionSharpnessReport | null;
  opponentSlip?: OpponentSlipReport | null;
}

/**
 * Construit un contexte factuel enrichi par les calculs Stockfish (score, MultiPV en SAN,
 * tension WDL et dangers tactiques des deux camps) pour éviter les hallucinations du Prof IA.
 */
export function buildEnrichedAiPositionContext(input: BuildLiveAiContextInput): AiPositionContext {
  const curEval = input.currentEval ?? null;
  const prevEval = input.previousEval ?? null;

  const evalBeforeText = prevEval
    ? formatUciScoreForWhite(prevEval.score ?? prevEval.lines[0]?.score, prevEval.turn)
    : undefined;

  const evalAfterText = curEval
    ? formatUciScoreForWhite(curEval.score ?? curEval.lines[0]?.score, curEval.turn)
    : input.fallbackEval?.score
      ? formatUciScoreForWhite(input.fallbackEval.score, input.fallbackEval.turn)
      : undefined;

  const alternatives: AiAlternativeLine[] = [];
  if (curEval && curEval.lines.length > 0) {
    for (const line of curEval.lines.slice(0, 3)) {
      const sanMoves = pvToSan(input.fen, line.pv.slice(0, 6));
      const firstSan = sanMoves[0] ?? line.pv[0] ?? '';
      if (!firstSan) continue;
      alternatives.push({
        san: firstSan,
        evalText: formatUciScoreForWhite(line.score, curEval.turn),
        pvSan: sanMoves.length > 0 ? sanMoves : undefined,
      });
    }
  }

  let bestSan: string | undefined;
  if (prevEval && input.fenBefore) {
    const prevTopUci = prevEval.bestMove ?? prevEval.lines[0]?.pv[0];
    if (prevTopUci) {
      bestSan = pvToSan(input.fenBefore, [prevTopUci])[0] ?? prevTopUci;
    }
  } else if (alternatives[0]) {
    bestSan = alternatives[0].san;
  }

  const dangers: string[] = [];
  try {
    const threatReport = analyzePositionDangers({ fen: input.fen, plyEval: curEval });
    for (const item of [...threatReport.white, ...threatReport.black].slice(0, 4)) {
      dangers.push(`${item.title} : ${item.detail}`);
    }
  } catch {
    /* FEN incomplète ignorée */
  }

  if (input.sharpness?.isCritical) {
    dangers.push(`Position critique (${input.sharpness.label}) : un seul coup maintient l'avantage.`);
  }
  if (input.opponentSlip) {
    dangers.push(
      `Opportunité adverse détectée (+${Math.round(input.opponentSlip.winGain)}% Win) après le dernier coup.`,
    );
  }

  return {
    fen: input.fen,
    fenBefore: input.fenBefore,
    sideToMove: input.sideToMove,
    playerColor: input.playerColor,
    moveNumber: input.moveNumber,
    playedSan: input.playedSan,
    bestSan,
    evalBeforeText,
    evalAfterText,
    openingName: input.openingName,
    openingEco: input.openingEco,
    alternatives: alternatives.length > 0 ? alternatives : undefined,
    dangers: dangers.length > 0 ? dangers : undefined,
    recentMovesSan: input.recentMovesSan,
    gameMovesSan: input.gameMovesSan && input.gameMovesSan.length > 0 ? input.gameMovesSan : undefined,
  };
}
