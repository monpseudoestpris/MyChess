import type { PieceColor } from './themes';
import type { UciScore } from './uci';

export type ReviewPresetId = 'fast' | 'balanced' | 'deep';

export interface ReviewPresetSpec {
  readonly id: ReviewPresetId;
  readonly label: string;
  readonly depth: number;
  readonly multipv: number;
  readonly maxTimePerPlyMs: number;
}

export const REVIEW_PRESETS: Readonly<Record<ReviewPresetId, ReviewPresetSpec>> = {
  fast: { id: 'fast', label: 'Rapide', depth: 12, multipv: 1, maxTimePerPlyMs: 450 },
  balanced: { id: 'balanced', label: 'Équilibré', depth: 16, multipv: 2, maxTimePerPlyMs: 900 },
  deep: { id: 'deep', label: 'Approfondi', depth: 20, multipv: 2, maxTimePerPlyMs: 1800 },
};

export const MAX_REVIEW_PLIES = 500;
export const MIN_REVIEW_TIME_MS = 100;
export const MAX_REVIEW_TIME_MS = 30_000;
export const DEFAULT_REVIEW_TIME_MS = 800;
export const REVIEW_TIME_PRESETS = [200, 500, 1000, 2000, 5000] as const;
export const MIN_REVIEW_MULTIPV = 1;
export const MAX_REVIEW_MULTIPV = 4;
export const DEFAULT_REVIEW_MULTIPV = 3;
const CP_CLAMP = 1000;

export interface PlyLineEval {
  rank: number;
  score: UciScore;
  wdl?: [number, number, number];
  pv: string[];
  depth?: number;
}

export interface PlyEval {
  ply: number;
  turn: PieceColor;
  bestMove?: string;
  score?: UciScore;
  wdl?: [number, number, number];
  depth?: number;
  lines: PlyLineEval[];
}

export type MoveClassification =
  | 'book'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export type ReviewNag = '' | '!' | '?!' | '?' | '??';

export type MissedOpportunityKind = 'missed-mate' | 'missed-win' | 'missed-tactic';

export interface MissedOpportunity {
  kind: MissedOpportunityKind;
  side: PieceColor;
  label: string;
  bestMoveUci: string;
  bestMoveSan?: string;
  bestPvUci: string[];
  evalBefore: UciScore;
  evalBeforeTurn: PieceColor;
  evalAfter: UciScore;
  evalAfterTurn: PieceColor;
  winLoss: number;
  cpLoss: number;
}

export interface ReviewedMove {
  ply: number;
  moveNumber: number;
  side: PieceColor;
  uci: string;
  san: string;
  classification: MoveClassification;
  nag: ReviewNag;
  evalBefore: UciScore | null;
  evalBeforeTurn: PieceColor;
  evalAfter: UciScore | null;
  evalAfterTurn: PieceColor;
  winBefore: number;
  winAfter: number;
  winLoss: number;
  cpLoss: number;
  accuracy: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestPvUci?: string[];
  /** Lignes candidates complètes calculées avant le coup (MultiPV). */
  candidateLines?: PlyLineEval[];
  /** Lignes de réponse adverses calculées après le coup (dangers / réfutations). */
  opponentLines?: PlyLineEval[];
  refutationUci?: string;
  refutationPvUci?: string[];
  missedOpportunity?: MissedOpportunity;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface SideReviewSummary {
  accuracy: number;
  acpl: number;
  moveCount: number;
  missedOpportunities: number;
  counts: ClassificationCounts;
}

export interface GameReviewReport {
  engineName: string;
  preset: ReviewPresetId;
  timePerPlyMs?: number;
  multipv?: number;
  totalPlies: number;
  analyzedPlies: number;
  plies: Array<PlyEval | null>;
  moves: ReviewedMove[];
  white: SideReviewSummary;
  black: SideReviewSummary;
}

const CLASSIFICATION_NAGS: Record<MoveClassification, ReviewNag> = {
  book: '',
  great: '!',
  best: '',
  excellent: '',
  good: '',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

export function emptyClassificationCounts(): ClassificationCounts {
  return {
    book: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Convertit un score UCI (point de vue du camp au trait) vers le point de vue de `player`. */
export function scoreForPlayer(score: UciScore, scoreTurn: PieceColor, player: PieceColor): UciScore {
  if (scoreTurn === player) return score;
  if (score.kind === 'mate' && score.value === 0) {
    // mate 0 signifie que le camp au trait est maté : donc positif pour `player`
    return { kind: 'mate', value: 1 };
  }
  return { kind: score.kind, value: -score.value };
}

/** Convertit un score UCI en centipions bornés [-1000, +1000] du point de vue de `player`. */
export function scoreToPlayerCp(score: UciScore | null, scoreTurn: PieceColor, player: PieceColor): number {
  if (!score) return 0;
  if (score.kind === 'mate') {
    if (score.value === 0) return scoreTurn === player ? -CP_CLAMP : CP_CLAMP;
    const oriented = scoreTurn === player ? score.value : -score.value;
    return oriented > 0 ? CP_CLAMP : -CP_CLAMP;
  }
  const cp = scoreTurn === player ? score.value : -score.value;
  return clamp(cp, -CP_CLAMP, CP_CLAMP);
}

/** Convertit un score UCI en centipions bornés [-1000, +1000] du point de vue des Blancs. */
export function scoreToWhiteCp(score: UciScore | null, turn: PieceColor): number {
  return scoreToPlayerCp(score, turn, 'w');
}

/** Formule Lichess de probabilité de gain (0..100) à partir d'une avance en centipions. */
export function cpToWinPercent(cp: number): number {
  const clamped = clamp(cp, -CP_CLAMP, CP_CLAMP);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/** Probabilité de gain (0..100) de `player` selon le score UCI donné au trait `scoreTurn`. */
export function scoreToWinPercent(score: UciScore, scoreTurn: PieceColor, player: PieceColor): number {
  if (score.kind === 'mate') {
    if (score.value === 0) return scoreTurn === player ? 0 : 100;
    const oriented = scoreTurn === player ? score.value : -score.value;
    return oriented > 0 ? 100 : 0;
  }
  const cp = scoreTurn === player ? score.value : -score.value;
  return cpToWinPercent(cp);
}

/** Précision (0..100) d'un coup en fonction de la perte de probabilité de gain (Lichess). */
export function moveAccuracyFromWinLoss(winLoss: number): number {
  const loss = Math.max(0, winLoss);
  if (loss === 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return clamp(raw, 0, 100);
}

export interface ClassifyMoveInput {
  playedUci: string;
  side: PieceColor;
  evalBefore: UciScore;
  evalBeforeTurn: PieceColor;
  evalAfter: UciScore;
  evalAfterTurn: PieceColor;
  bestMoveUci?: string;
  secondBestScore?: UciScore;
  isBook?: boolean;
}

export interface ClassifyMoveOutput {
  classification: MoveClassification;
  nag: ReviewNag;
  winBefore: number;
  winAfter: number;
  winLoss: number;
  cpLoss: number;
  accuracy: number;
}

function isForcedLoss(score: UciScore, scoreTurn: PieceColor, player: PieceColor): boolean {
  if (score.kind !== 'mate') return false;
  if (score.value === 0) return scoreTurn === player;
  const oriented = scoreTurn === player ? score.value : -score.value;
  return oriented < 0;
}

function isForcedWin(score: UciScore, scoreTurn: PieceColor, player: PieceColor): boolean {
  if (score.kind !== 'mate') return false;
  if (score.value === 0) return scoreTurn !== player;
  const oriented = scoreTurn === player ? score.value : -score.value;
  return oriented > 0;
}

/** Classe un coup à partir de la probabilité de gain avant/après et des éventuels basculements de mat. */
export function classifyMove(input: ClassifyMoveInput): ClassifyMoveOutput {
  const { playedUci, side, evalBefore, evalBeforeTurn, evalAfter, evalAfterTurn, bestMoveUci, secondBestScore, isBook } = input;
  const winBefore = scoreToWinPercent(evalBefore, evalBeforeTurn, side);
  const winAfter = scoreToWinPercent(evalAfter, evalAfterTurn, side);

  if (isBook) {
    return {
      classification: 'book',
      nag: '',
      winBefore,
      winAfter,
      winLoss: 0,
      cpLoss: 0,
      accuracy: 100,
    };
  }

  const isEngineTop = Boolean(bestMoveUci && playedUci === bestMoveUci);
  const rawWinLoss = Math.max(0, winBefore - winAfter);
  const prevCp = scoreToPlayerCp(evalBefore, evalBeforeTurn, side);
  const nextCp = scoreToPlayerCp(evalAfter, evalAfterTurn, side);
  const rawCpLoss = Math.max(0, prevCp - nextCp);

  const winLoss = isEngineTop ? 0 : rawWinLoss;
  const cpLoss = isEngineTop ? 0 : rawCpLoss;
  const accuracy = isEngineTop ? 100 : moveAccuracyFromWinLoss(winLoss);

  // 1. Entrée dans un mat forcé adverse qui n'existait pas avant
  if (!isEngineTop && isForcedLoss(evalAfter, evalAfterTurn, side) && !isForcedLoss(evalBefore, evalBeforeTurn, side)) {
    return {
      classification: 'blunder',
      nag: '??',
      winBefore,
      winAfter,
      winLoss,
      cpLoss,
      accuracy,
    };
  }

  // 2. Mat forcé manqué vers une position non clairement gagnante
  if (!isEngineTop && isForcedWin(evalBefore, evalBeforeTurn, side)) {
    const stillMate = isForcedWin(evalAfter, evalAfterTurn, side);
    const stillCrushing = evalAfter.kind === 'cp' && scoreToPlayerCp(evalAfter, evalAfterTurn, side) >= 500;
    if (!stillMate && !stillCrushing) {
      return {
        classification: 'blunder',
        nag: '??',
        winBefore,
        winAfter,
        winLoss,
        cpLoss,
        accuracy,
      };
    }
  }

  // 3. Coup unique / meilleur coup
  if (isEngineTop || (winLoss <= 0.5 && cpLoss <= 10)) {
    if (secondBestScore) {
      const winSecond = scoreToWinPercent(secondBestScore, evalBeforeTurn, side);
      if (winBefore - winSecond >= 15 && winBefore >= 35) {
        return {
          classification: 'great',
          nag: '!',
          winBefore,
          winAfter,
          winLoss,
          cpLoss,
          accuracy,
        };
      }
    }
    return {
      classification: 'best',
      nag: '',
      winBefore,
      winAfter,
      winLoss,
      cpLoss,
      accuracy,
    };
  }

  let classification: MoveClassification;
  if (winLoss <= 2) classification = 'excellent';
  else if (winLoss <= 5) classification = 'good';
  else if (winLoss <= 10) classification = 'inaccuracy';
  else if (winLoss <= 20) classification = 'mistake';
  else classification = 'blunder';

  return {
    classification,
    nag: CLASSIFICATION_NAGS[classification],
    winBefore,
    winAfter,
    winLoss,
    cpLoss,
    accuracy,
  };
}

export interface ReviewSourceMove {
  uci: string;
  san: string;
  fenBefore: string;
}

export interface BuildReportInput {
  engineName: string;
  preset: ReviewPresetId;
  timePerPlyMs?: number;
  multipv?: number;
  sourceMoves: readonly ReviewSourceMove[];
  plies: ReadonlyArray<PlyEval | null>;
  startTurn: PieceColor;
  startMoveNumber?: number;
  bookPlies?: number;
  resolveSan?: (fenBefore: string, uci: string) => string | undefined;
}

function detectMissedOpportunity(params: {
  isBook: boolean;
  side: PieceColor;
  playedUci: string;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestPvUci?: string[];
  evalBefore: UciScore;
  evalBeforeTurn: PieceColor;
  evalAfter: UciScore;
  evalAfterTurn: PieceColor;
  secondBestScore?: UciScore;
  winBefore: number;
  winLoss: number;
  cpLoss: number;
}): MissedOpportunity | undefined {
  const {
    isBook,
    side,
    playedUci,
    bestMoveUci,
    bestMoveSan,
    bestPvUci,
    evalBefore,
    evalBeforeTurn,
    evalAfter,
    evalAfterTurn,
    secondBestScore,
    winBefore,
    winLoss,
    cpLoss,
  } = params;

  if (isBook || !bestMoveUci || bestMoveUci === playedUci) return undefined;
  const pv = bestPvUci && bestPvUci.length > 0 ? bestPvUci : [bestMoveUci];

  // 1. Mat forcé manqué
  if (isForcedWin(evalBefore, evalBeforeTurn, side) && !isForcedWin(evalAfter, evalAfterTurn, side)) {
    const mateCount = evalBefore.kind === 'mate' ? Math.abs(evalBefore.value) : 0;
    return {
      kind: 'missed-mate',
      side,
      label: mateCount > 0 ? `Mat en ${mateCount} raté` : 'Mat forcé raté',
      bestMoveUci,
      ...(bestMoveSan ? { bestMoveSan } : {}),
      bestPvUci: pv,
      evalBefore,
      evalBeforeTurn,
      evalAfter,
      evalAfterTurn,
      winLoss,
      cpLoss,
    };
  }

  // 2. Avantage gagnant laissé échapper
  if (winBefore >= 65 && winLoss >= 12) {
    return {
      kind: 'missed-win',
      side,
      label: 'Gain décisif raté',
      bestMoveUci,
      ...(bestMoveSan ? { bestMoveSan } : {}),
      bestPvUci: pv,
      evalBefore,
      evalBeforeTurn,
      evalAfter,
      evalAfterTurn,
      winLoss,
      cpLoss,
    };
  }

  // 3. Tactique ou coup unique manqué
  const uniqueGap = secondBestScore
    ? winBefore - scoreToWinPercent(secondBestScore, evalBeforeTurn, side)
    : 0;
  if (winLoss >= 10 || cpLoss >= 180 || (uniqueGap >= 12 && winLoss >= 8)) {
    return {
      kind: 'missed-tactic',
      side,
      label: winBefore < 45 ? 'Contre-jeu tactique raté' : 'Occasion tactique ratée',
      bestMoveUci,
      ...(bestMoveSan ? { bestMoveSan } : {}),
      bestPvUci: pv,
      evalBefore,
      evalBeforeTurn,
      evalAfter,
      evalAfterTurn,
      winLoss,
      cpLoss,
    };
  }

  return undefined;
}

function summarizeSide(moves: readonly ReviewedMove[], side: PieceColor): SideReviewSummary {
  const counts = emptyClassificationCounts();
  let accSum = 0;
  let cpSum = 0;
  let count = 0;
  let missedOpportunities = 0;
  for (const m of moves) {
    if (m.side !== side) continue;
    count++;
    counts[m.classification]++;
    if (m.missedOpportunity) missedOpportunities++;
    accSum += m.accuracy;
    cpSum += m.cpLoss;
  }
  return {
    accuracy: count > 0 ? Math.round((accSum / count) * 10) / 10 : 0,
    acpl: count > 0 ? Math.round(cpSum / count) : 0,
    moveCount: count,
    missedOpportunities,
    counts,
  };
}

/** Construit un rapport complet (ou partiel pendant le streaming) à partir des évaluations par demi-coup. */
export function buildGameReviewReport(input: BuildReportInput): GameReviewReport {
  const {
    engineName,
    preset,
    timePerPlyMs,
    multipv,
    sourceMoves,
    plies,
    startTurn,
    startMoveNumber = 1,
    bookPlies = 0,
    resolveSan,
  } = input;

  const totalPlies = sourceMoves.length + 1;
  const normalizedPlies: Array<PlyEval | null> = Array.from({ length: totalPlies }, (_, i) => plies[i] ?? null);
  let analyzedPlies = 0;
  for (const p of normalizedPlies) if (p) analyzedPlies++;

  const moves: ReviewedMove[] = [];
  for (let i = 0; i < sourceMoves.length; i++) {
    const ply = i + 1;
    const before = normalizedPlies[i];
    const after = normalizedPlies[i + 1];
    if (!before?.score || !after?.score) continue;

    const src = sourceMoves[i]!;
    const side: PieceColor = ((startTurn === 'w' ? 0 : 1) + i) % 2 === 0 ? 'w' : 'b';
    const whiteOffset = startTurn === 'w' ? i : i + 1;
    const moveNumber = startMoveNumber + Math.floor(whiteOffset / 2);

    const bestLine = before.lines.find((l) => l.rank === 1) ?? before.lines[0];
    const secondLine = before.lines.find((l) => l.rank === 2);
    const bestMoveUci = before.bestMove ?? bestLine?.pv[0];
    const bestMoveSan = bestMoveUci && resolveSan ? resolveSan(src.fenBefore, bestMoveUci) : undefined;
    const bestPvUci = bestLine?.pv && bestLine.pv.length > 0 ? bestLine.pv : bestMoveUci ? [bestMoveUci] : undefined;

    const isBook = ply <= bookPlies;
    const classified = classifyMove({
      playedUci: src.uci,
      side,
      evalBefore: before.score,
      evalBeforeTurn: before.turn,
      evalAfter: after.score,
      evalAfterTurn: after.turn,
      ...(bestMoveUci ? { bestMoveUci } : {}),
      ...(secondLine ? { secondBestScore: secondLine.score } : {}),
      isBook,
    });

    const missedOpportunity = detectMissedOpportunity({
      isBook,
      side,
      playedUci: src.uci,
      ...(bestMoveUci ? { bestMoveUci } : {}),
      ...(bestMoveSan ? { bestMoveSan } : {}),
      ...(bestPvUci ? { bestPvUci } : {}),
      evalBefore: before.score,
      evalBeforeTurn: before.turn,
      evalAfter: after.score,
      evalAfterTurn: after.turn,
      ...(secondLine ? { secondBestScore: secondLine.score } : {}),
      winBefore: classified.winBefore,
      winLoss: classified.winLoss,
      cpLoss: classified.cpLoss,
    });

    const afterLine = after.lines.find((l) => l.rank === 1) ?? after.lines[0];
    const refutationUci = after.bestMove ?? afterLine?.pv[0];
    const refutationPvUci = afterLine?.pv && afterLine.pv.length > 0 ? afterLine.pv : refutationUci ? [refutationUci] : undefined;
    const isError = classified.classification === 'inaccuracy' || classified.classification === 'mistake' || classified.classification === 'blunder';

    moves.push({
      ply,
      moveNumber,
      side,
      uci: src.uci,
      san: src.san,
      classification: classified.classification,
      nag: classified.nag,
      evalBefore: before.score,
      evalBeforeTurn: before.turn,
      evalAfter: after.score,
      evalAfterTurn: after.turn,
      winBefore: classified.winBefore,
      winAfter: classified.winAfter,
      winLoss: classified.winLoss,
      cpLoss: classified.cpLoss,
      accuracy: classified.accuracy,
      ...(bestMoveUci ? { bestMoveUci } : {}),
      ...(bestMoveSan ? { bestMoveSan } : {}),
      ...(bestPvUci ? { bestPvUci } : {}),
      ...(before.lines.length > 0 ? { candidateLines: before.lines } : {}),
      ...(after.lines.length > 0 ? { opponentLines: after.lines } : {}),
      ...(isError && refutationUci ? { refutationUci } : {}),
      ...(isError && refutationPvUci ? { refutationPvUci } : {}),
      ...(missedOpportunity ? { missedOpportunity } : {}),
    });
  }

  return {
    engineName,
    preset,
    ...(timePerPlyMs !== undefined ? { timePerPlyMs } : {}),
    ...(multipv !== undefined ? { multipv } : {}),
    totalPlies,
    analyzedPlies,
    plies: normalizedPlies,
    moves,
    white: summarizeSide(moves, 'w'),
    black: summarizeSide(moves, 'b'),
  };
}
