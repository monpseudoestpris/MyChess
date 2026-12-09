import type { UciScore } from '@rcg/shared';
import { pvToSan, type GameStatus } from './chessGame';
import type { EndgameGoal } from './endgameCatalog';
import { scoreForPlayer } from './endgameGenerator';

export type EndgameAssistMode = 'none' | 'on-demand' | 'guided';
export type EndgameOutcome = 'in-progress' | 'won' | 'drawn' | 'lost' | 'claimed';

export interface EndgameBlunder {
  readonly ply: number;
  readonly playedSan: string;
  readonly bestUci?: string;
  readonly bestSan?: string;
  readonly reason: string;
  readonly autoRewound?: boolean;
}

export interface EndgameCategoryRecord {
  readonly attempts: number;
  readonly solved: number;
  readonly solvedNoHelp: number;
  readonly bestMoves: number | null;
}

export interface EndgameProgress {
  readonly streak: number;
  readonly bestStreak: number;
  readonly totalSolved: number;
  readonly totalSolvedNoHelp: number;
  readonly categories: Readonly<Record<string, EndgameCategoryRecord>>;
}

const PROGRESS_KEY = 'mychess.endgameProgress.v1';

export function defaultEndgameProgress(): EndgameProgress {
  return {
    streak: 0,
    bestStreak: 0,
    totalSolved: 0,
    totalSolvedNoHelp: 0,
    categories: {},
  };
}

export function loadEndgameProgress(): EndgameProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return defaultEndgameProgress();
    const parsed = JSON.parse(raw) as Partial<EndgameProgress>;
    return {
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      totalSolved: typeof parsed.totalSolved === 'number' ? parsed.totalSolved : 0,
      totalSolvedNoHelp: typeof parsed.totalSolvedNoHelp === 'number' ? parsed.totalSolvedNoHelp : 0,
      categories: parsed.categories && typeof parsed.categories === 'object' ? parsed.categories : {},
    };
  } catch {
    return defaultEndgameProgress();
  }
}

export function saveEndgameProgress(progress: EndgameProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // sandbox / CSP
  }
}

export function recordEndgameResult(
  prev: EndgameProgress,
  categoryId: string,
  solved: boolean,
  usedHelp: boolean,
  playerMoves: number,
): EndgameProgress {
  const existing = prev.categories[categoryId] ?? {
    attempts: 0,
    solved: 0,
    solvedNoHelp: 0,
    bestMoves: null,
  };
  const nextStreak = solved ? prev.streak + 1 : 0;
  const nextBestMoves = solved
    ? (existing.bestMoves === null ? playerMoves : Math.min(existing.bestMoves, playerMoves))
    : existing.bestMoves;
  const updatedCat: EndgameCategoryRecord = {
    attempts: existing.attempts + 1,
    solved: existing.solved + (solved ? 1 : 0),
    solvedNoHelp: existing.solvedNoHelp + (solved && !usedHelp ? 1 : 0),
    bestMoves: nextBestMoves,
  };
  return {
    streak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    totalSolved: prev.totalSolved + (solved ? 1 : 0),
    totalSolvedNoHelp: prev.totalSolvedNoHelp + (solved && !usedHelp ? 1 : 0),
    categories: {
      ...prev.categories,
      [categoryId]: updatedCat,
    },
  };
}

/** Traduit un statut terminal d'échecs en résultat d'exercice selon le camp et l'objectif. */
export function evaluateTerminalOutcome(
  status: GameStatus,
  playerColor: 'w' | 'b',
  goal: EndgameGoal,
): EndgameOutcome {
  if (status.result === '*') return 'in-progress';
  if (status.result === '1/2-1/2') {
    return goal === 'draw' ? 'won' : 'drawn';
  }
  const playerWonBoard = (status.result === '1-0' && playerColor === 'w') || (status.result === '0-1' && playerColor === 'b');
  return playerWonBoard ? 'won' : 'lost';
}

export interface EvalSnapshot {
  readonly score: UciScore;
  readonly turn: 'w' | 'b';
  readonly bestMove?: string;
  readonly wdl?: readonly [number, number, number];
}

/** Détecte si le coup joué par le joueur lâche un mat forcé, un avantage gagnant ou une nulle tenue. */
export function detectEndgameBlunder(
  before: EvalSnapshot | null,
  after: EvalSnapshot | null,
  playerColor: 'w' | 'b',
  goal: EndgameGoal,
  playedSan: string,
  ply: number,
  fenBefore: string,
): EndgameBlunder | null {
  if (!before || !after) return null;
  const prev = scoreForPlayer(before.score, before.turn, playerColor);
  const next = scoreForPlayer(after.score, after.turn, playerColor);
  const bestUci = before.bestMove;
  const bestSan = bestUci ? (pvToSan(fenBefore, [bestUci], 1)[0] ?? bestUci) : undefined;

  if (goal === 'win') {
    // 1. Le joueur avait un mat forcé et l'a lâché vers une position non clairement gagnante
    if (prev.kind === 'mate' && prev.value > 0) {
      const stillWinning = (next.kind === 'mate' && next.value > 0) || (next.kind === 'cp' && next.value >= 450);
      if (!stillWinning) {
        return {
          ply,
          playedSan,
          ...(bestUci ? { bestUci } : {}),
          ...(bestSan ? { bestSan } : {}),
          reason: 'Ce coup laisse échapper le mat forcé.',
        };
      }
      return null;
    }
    // 2. Le joueur avait un avantage gagnant et laisse filer le gain
    if (prev.kind === 'cp' && prev.value >= 250) {
      if (next.kind === 'mate' && next.value < 0) {
        return {
          ply,
          playedSan,
          ...(bestUci ? { bestUci } : {}),
          ...(bestSan ? { bestSan } : {}),
          reason: 'Ce coup mène à un mat adverse !',
        };
      }
      if (next.kind === 'cp' && next.value < 100 && prev.value - next.value >= 200) {
        return {
          ply,
          playedSan,
          ...(bestUci ? { bestUci } : {}),
          ...(bestSan ? { bestSan } : {}),
          reason: 'Ce coup laisse échapper le gain (position devenue nulle ou perdante).',
        };
      }
    }
    return null;
  }

  // Objectif défense (tenir la nulle)
  const wasHolding = (prev.kind === 'mate' && prev.value > 0) || (prev.kind === 'cp' && prev.value >= -120);
  if (!wasHolding) return null;
  if ((next.kind === 'mate' && next.value < 0) || (next.kind === 'cp' && next.value <= -280)) {
    return {
      ply,
      playedSan,
      ...(bestUci ? { bestUci } : {}),
      ...(bestSan ? { bestSan } : {}),
      reason: 'Ce coup compromet la défense et devient perdant.',
    };
  }
  return null;
}

/** Détermine si le bouton « Objectif atteint / Suivante » peut être proposé (hors mats élémentaires). */
export function checkDecisiveClaim(
  current: EvalSnapshot | null,
  playerColor: 'w' | 'b',
  goal: EndgameGoal,
  plyCount: number,
  isElementaryMate: boolean,
): { available: boolean; label: string } {
  if (isElementaryMate || !current) return { available: false, label: '' };
  const rel = scoreForPlayer(current.score, current.turn, playerColor);
  if (goal === 'win' && plyCount >= 4) {
    if ((rel.kind === 'mate' && rel.value > 0 && rel.value <= 12) || (rel.kind === 'cp' && rel.value >= 600)) {
      return { available: true, label: 'Avantage décisif consolidé' };
    }
  }
  if (goal === 'draw' && plyCount >= 16) {
    if (rel.kind === 'cp' && Math.abs(rel.value) <= 50) {
      return { available: true, label: 'Nulle théorique tenue' };
    }
  }
  return { available: false, label: '' };
}

/** Extrait le compteur de demi-coups de la règle des 50 coups depuis une FEN. */
export function halfMoveClockFromFen(fen: string): number {
  const n = Number(fen.split(' ')[4]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
