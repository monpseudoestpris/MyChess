import {
  classifyMistakeNature,
  detectGamePhaseFromFen,
  scoreToWinPercent,
  type GamePhaseId,
  type GameReviewReport,
  type GameWeaknessSampleInput,
  type MistakeNature,
  type PhaseAccumulator,
  type PieceColor,
  type PlyLineEval,
  type SrsCardInput,
} from '@rcg/shared';
import { fenAt, pvToSan, type GameResult, type GameState } from '../chessGame';
import type { CoachMoveFeedback } from './coachAnalysis';

const EQUIVALENT_WIN_TOLERANCE = 3.5;
const PUNISHMENT_WIN_TOLERANCE = 4.5;
/** Correspond exactement à +2,00 pions (+200 cp => 67,6 % dans la sigmoïde Lichess). */
const WINNING_ADVANTAGE_WIN_PCT = 67.5;
/** Correspond exactement à -2,00 pions (-200 cp => 32,4 % dans la sigmoïde Lichess). */
const LOST_POSITION_WIN_PCT = 32.5;

function collectAcceptedMoves(
  primaryUci: string,
  turn: PieceColor,
  lines: readonly PlyLineEval[] | undefined,
  toleranceWinPct: number,
): string[] {
  const accepted = new Set<string>([primaryUci]);
  if (!lines || lines.length === 0) return Array.from(accepted);

  const sorted = [...lines].sort((a, b) => a.rank - b.rank);
  const top = sorted[0];
  if (!top) return Array.from(accepted);

  const topWin = scoreToWinPercent(top.score, turn, turn);
  for (const line of sorted) {
    const candidateUci = line.pv[0];
    if (!candidateUci || candidateUci.length < 4) continue;
    const win = scoreToWinPercent(line.score, turn, turn);
    if (topWin - win <= toleranceWinPct) {
      accepted.add(candidateUci);
    }
  }
  return Array.from(accepted);
}

function resolveOutcomeForSide(
  result: GameResult | undefined,
  playerColor: PieceColor,
): 'win' | 'draw' | 'loss' | 'unknown' {
  if (!result || result === '*') return 'unknown';
  if (result === '1/2-1/2') return 'draw';
  if ((result === '1-0' && playerColor === 'w') || (result === '0-1' && playerColor === 'b')) {
    return 'win';
  }
  return 'loss';
}

export interface ExtractReviewSrsResult {
  readonly cards: SrsCardInput[];
  readonly sample: GameWeaknessSampleInput;
}

/**
 * Extrait d'un Bilan Stockfish (`GameReviewReport`) à la fois :
 * 1. Les cartes SRS des erreurs / gaffes / occasions ratées du camp `playerColor` (avec réfutation adverse pour le mode couleurs inversées) ;
 * 2. L'échantillon statistique de la partie (`GameWeaknessSampleInput`) pour la Cartographie des faiblesses.
 */
export function extractSrsFromGameReview(params: {
  game: GameState;
  report: GameReviewReport;
  playerColor: PieceColor;
  result?: GameResult;
  openingEco?: string;
  openingName?: string;
  opponentName?: string;
}): ExtractReviewSrsResult {
  const { game, report, playerColor } = params;
  const opponentColor: PieceColor = playerColor === 'w' ? 'b' : 'w';

  const phases: Record<GamePhaseId, { moves: number; totalCpLoss: number; totalWinLoss: number; errors: number; blunders: number }> = {
    opening: { moves: 0, totalCpLoss: 0, totalWinLoss: 0, errors: 0, blunders: 0 },
    middlegame: { moves: 0, totalCpLoss: 0, totalWinLoss: 0, errors: 0, blunders: 0 },
    endgame: { moves: 0, totalCpLoss: 0, totalWinLoss: 0, errors: 0, blunders: 0 },
  };
  const natures: Record<MistakeNature, number> = {
    vigilance: 0,
    calculation: 0,
    'only-defense': 0,
  };

  let hadWinningAdvantage = false;
  let hadLostPosition = false;
  const cards: SrsCardInput[] = [];

  for (const m of report.moves) {
    if (m.ply < 1 || m.ply > game.moves.length) continue;

    if (m.side === playerColor) {
      if (m.winBefore >= WINNING_ADVANTAGE_WIN_PCT || m.winAfter >= WINNING_ADVANTAGE_WIN_PCT) {
        hadWinningAdvantage = true;
      }
      if (m.winBefore <= LOST_POSITION_WIN_PCT || m.winAfter <= LOST_POSITION_WIN_PCT) {
        hadLostPosition = true;
      }

      const fenBefore = fenAt(game, m.ply - 1);
      const fenAfterMistake = fenAt(game, m.ply);
      const phase = detectGamePhaseFromFen(fenBefore, m.ply);
      const plyEvalBefore = report.plies[m.ply - 1] ?? null;

      phases[phase].moves += 1;
      phases[phase].totalCpLoss += m.cpLoss;
      phases[phase].totalWinLoss += m.winLoss;

      const isFault =
        m.classification === 'mistake' ||
        m.classification === 'blunder' ||
        (m.classification === 'inaccuracy' && m.winLoss >= 14) ||
        Boolean(m.missedOpportunity);

      if (!isFault) continue;

      phases[phase].errors += 1;
      if (m.classification === 'blunder') phases[phase].blunders += 1;

      const nature = classifyMistakeNature({
        turn: playerColor,
        evalBefore: m.evalBefore,
        ...(m.candidateLines ? { candidateLines: m.candidateLines } : {}),
        ...(plyEvalBefore?.wdl ? { wdl: plyEvalBefore.wdl } : {}),
      });
      natures[nature] += 1;

      if (!m.bestMoveUci || m.bestMoveUci === m.uci || m.bestMoveUci.length < 4) continue;

      const bestPvUci =
        m.bestPvUci && m.bestPvUci.length > 0 ? [...m.bestPvUci] : [m.bestMoveUci];
      const bestMoveSan = m.bestMoveSan ?? pvToSan(fenBefore, [m.bestMoveUci], 1)[0] ?? m.bestMoveUci;
      const acceptedMovesUci = collectAcceptedMoves(
        m.bestMoveUci,
        playerColor,
        m.candidateLines,
        EQUIVALENT_WIN_TOLERANCE,
      );

      let punishmentUci: string | undefined;
      let punishmentSan: string | undefined;
      let punishmentPvUci: string[] | undefined;
      let acceptedPunishmentsUci: string[] | undefined;

      const rawRefutation = m.refutationUci ?? m.opponentLines?.[0]?.pv[0];
      if (rawRefutation && rawRefutation.length >= 4) {
        punishmentUci = rawRefutation;
        punishmentPvUci =
          m.refutationPvUci && m.refutationPvUci.length > 0
            ? [...m.refutationPvUci]
            : m.opponentLines?.[0]?.pv && m.opponentLines[0].pv.length > 0
              ? [...m.opponentLines[0].pv]
              : [rawRefutation];
        punishmentSan = pvToSan(fenAfterMistake, [rawRefutation], 1)[0] ?? rawRefutation;
        acceptedPunishmentsUci = collectAcceptedMoves(
          rawRefutation,
          opponentColor,
          m.opponentLines,
          PUNISHMENT_WIN_TOLERANCE,
        );
      }

      cards.push({
        playerColor,
        fenBefore,
        fenAfterMistake,
        mistakeUci: m.uci,
        mistakeSan: m.san,
        bestMoveUci: m.bestMoveUci,
        bestMoveSan,
        acceptedMovesUci,
        bestPvUci,
        ...(punishmentUci ? { punishmentUci } : {}),
        ...(punishmentSan ? { punishmentSan } : {}),
        ...(punishmentPvUci ? { punishmentPvUci } : {}),
        ...(acceptedPunishmentsUci ? { acceptedPunishmentsUci } : {}),
        phase,
        nature,
        winLoss: Math.round(m.winLoss * 10) / 10,
        cpLoss: Math.round(m.cpLoss),
        moveNumber: m.moveNumber,
        ...(params.openingEco ? { openingEco: params.openingEco } : {}),
        ...(params.openingName ? { openingName: params.openingName } : {}),
        ...(params.opponentName ? { opponentName: params.opponentName } : {}),
        source: 'review',
      });
    }
  }

  const outcome = resolveOutcomeForSide(params.result, playerColor);
  const movesSignature = game.moves.map((mv) => mv.uci).join(' ');
  const startCore = game.startFen.trim().split(/\s+/).slice(0, 4).join(' ');
  const sampleFingerprint = `${playerColor}|${startCore}|${movesSignature}`;

  const frozenPhases: Record<GamePhaseId, PhaseAccumulator> = {
    opening: phases.opening,
    middlegame: phases.middlegame,
    endgame: phases.endgame,
  };

  const sample: GameWeaknessSampleInput = {
    sampleFingerprint,
    playerColor,
    outcome,
    ...(params.openingEco ? { openingEco: params.openingEco } : {}),
    ...(params.openingName ? { openingName: params.openingName } : {}),
    ...(params.opponentName ? { opponentName: params.opponentName } : {}),
    phases: frozenPhases,
    hadWinningAdvantage,
    convertedWinningAdvantage: hadWinningAdvantage && outcome === 'win',
    hadLostPosition,
    savedLostPosition: hadLostPosition && (outcome === 'win' || outcome === 'draw'),
    natures,
  };

  return { cards, sample };
}

/** Convertit un retour de coup fautif du Mode Coach en Flashcard SRS prête à mémoriser. */
export function extractSrsCardFromCoachFeedback(params: {
  feedback: CoachMoveFeedback;
  opponentName?: string;
}): SrsCardInput | null {
  const { feedback: fb } = params;
  if (fb.verdict !== 'inaccuracy' && fb.verdict !== 'mistake' && fb.verdict !== 'blunder') {
    return null;
  }
  const bestAlt = fb.alternatives.find((a) => a.rank === 1) ?? fb.alternatives[0];
  if (!bestAlt || !bestAlt.uci || bestAlt.uci === fb.playedUci) return null;

  const candidateLines: PlyLineEval[] = fb.alternatives.map((a) => ({
    rank: a.rank,
    score: a.score,
    pv: [...a.pvUci],
  }));

  const phase = detectGamePhaseFromFen(fb.fenBefore, fb.ply);
  const nature = classifyMistakeNature({
    turn: fb.side,
    evalBefore: bestAlt.score,
    candidateLines,
  });

  const acceptedMovesUci = collectAcceptedMoves(
    bestAlt.uci,
    fb.side,
    candidateLines,
    EQUIVALENT_WIN_TOLERANCE,
  );

  // Cherche une réfutation moteur jouable depuis `fenAfter` parmi les risques identifiés
  const refutationRisk = fb.risks.find((r) => r.pvUci && r.pvUci.length > 0);
  const punishmentUci = refutationRisk?.pvUci?.[0];
  const punishmentSan =
    punishmentUci && punishmentUci.length >= 4
      ? pvToSan(fb.fenAfter, [punishmentUci], 1)[0] ?? punishmentUci
      : undefined;

  return {
    playerColor: fb.side,
    fenBefore: fb.fenBefore,
    fenAfterMistake: fb.fenAfter,
    mistakeUci: fb.playedUci,
    mistakeSan: fb.playedSan,
    bestMoveUci: bestAlt.uci,
    bestMoveSan: bestAlt.san,
    acceptedMovesUci,
    bestPvUci: bestAlt.pvUci.length > 0 ? [...bestAlt.pvUci] : [bestAlt.uci],
    ...(punishmentUci ? { punishmentUci } : {}),
    ...(punishmentSan ? { punishmentSan } : {}),
    ...(refutationRisk?.pvUci ? { punishmentPvUci: [...refutationRisk.pvUci] } : {}),
    ...(punishmentUci ? { acceptedPunishmentsUci: [punishmentUci] } : {}),
    phase,
    nature,
    winLoss: fb.winLoss,
    cpLoss: fb.cpLoss,
    moveNumber: fb.moveNumber,
    ...(fb.openingEco ? { openingEco: fb.openingEco } : {}),
    ...(fb.openingName ? { openingName: fb.openingName } : {}),
    ...(params.opponentName ? { opponentName: params.opponentName } : {}),
    source: 'coach',
  };
}
