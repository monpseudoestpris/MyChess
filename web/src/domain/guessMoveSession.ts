import { Chess } from 'chess.js';
import { scoreToWinPercent, type PlyEval } from '@rcg/shared';
import type { ArrowSpec } from '../components/board/boardTypes';
import type { GameTree } from './gameTree';

export type ViewerMode = 'browse' | 'guess-game' | 'guess-single';
export type GuessSideChoice = 'winner' | 'w' | 'b';

export interface GuessStats {
  total: number;
  firstTry: number;
  withRetry: number;
  revealed: number;
  streak: number;
  bestStreak: number;
  /** Coups différents de la partie mais validés par Stockfish (tolérance <= 3,5 % Win). */
  altAccepted?: number;
}

export interface GuessFeedback {
  kind: 'correct' | 'wrong' | 'revealed' | 'done';
  text: string;
}

export interface GuessSession {
  mode: 'guess-game' | 'guess-single' | 'solve-mate';
  playerColor: 'w' | 'b';
  /** Index 0-based dans tree.mainline du coup attendu. */
  targetIndex: number;
  /** ID du nœud affiché sur le plateau (juste avant targetIndex en cours de devinette). */
  currentNodeId: string;
  status: 'playing' | 'solved' | 'revealed';
  hintLevel: 0 | 1 | 2;
  wrongAttemptsOnMove: number;
  /** Pour le mode solve-mate : nombre total et restant de coups du vainqueur jusqu'au mat. */
  mateMovesTotal?: number;
  mateMovesRemaining?: number;
  /** Si le joueur trouve un échec et mat alternatif différent du coup de la partie. */
  altMateFen?: string;
  altMateMove?: { from: string; to: string; san: string };
  feedback?: GuessFeedback;
  stats: GuessStats;
}

export const EMPTY_GUESS_STATS: GuessStats = {
  total: 0,
  firstTry: 0,
  withRetry: 0,
  revealed: 0,
  streak: 0,
  bestStreak: 0,
};

export function resolveGuessSide(tree: GameTree, choice: GuessSideChoice): 'w' | 'b' {
  if (choice === 'w' || choice === 'b') return choice;
  return tree.result === '0-1' ? 'b' : 'w';
}

function nodeIdBefore(tree: GameTree, mainlineIndex: number): string {
  return mainlineIndex <= 0 ? 'root' : (tree.mainline[mainlineIndex - 1] ?? 'root');
}

function findNextIndexForColor(tree: GameTree, fromIndex: number, color: 'w' | 'b'): number {
  for (let i = Math.max(0, fromIndex); i < tree.mainline.length; i++) {
    const node = tree.nodes[tree.mainline[i]!];
    if (node && !node.isNull && node.color === color && node.uci) {
      return i;
    }
  }
  return -1;
}

function countRemainingMovesForColor(tree: GameTree, fromIndex: number, color: 'w' | 'b'): number {
  let count = 0;
  for (let i = Math.max(0, fromIndex); i < tree.mainline.length; i++) {
    const node = tree.nodes[tree.mainline[i]!];
    if (node && !node.isNull && node.color === color && node.uci) {
      count++;
    }
  }
  return count;
}

/** Vérifie via chess.js si la ligne principale d'un GameTree se termine par échec et mat. */
export function isTreeEndingInCheckmate(tree: GameTree): { isMate: boolean; winner?: 'w' | 'b' } {
  if (tree.mainline.length === 0) return { isMate: false };
  const lastId = tree.mainline[tree.mainline.length - 1]!;
  const lastNode = tree.nodes[lastId];
  if (!lastNode || lastNode.isNull || !lastNode.color) return { isMate: false };
  try {
    const chess = new Chess(lastNode.fen);
    if (!chess.isCheckmate()) return { isMate: false };
    return { isMate: true, winner: lastNode.color };
  } catch {
    return { isMate: false };
  }
}

/**
 * Crée une session « Résoudre un mat » : place la position exactement `movesBeforeMate` coups
 * du vainqueur avant le coup de mat final, plateau orienté côté vainqueur.
 */
export function createSolveMateSession(
  tree: GameTree,
  movesBeforeMate: number,
  carryStats: GuessStats = EMPTY_GUESS_STATS,
): GuessSession | null {
  const mate = isTreeEndingInCheckmate(tree);
  if (!mate.isMate || !mate.winner) return null;

  const winnerIndices: number[] = [];
  for (let i = 0; i < tree.mainline.length; i++) {
    const n = tree.nodes[tree.mainline[i]!];
    if (n && !n.isNull && n.color === mate.winner && n.uci) {
      winnerIndices.push(i);
    }
  }
  if (winnerIndices.length === 0) return null;

  const requested = Math.max(1, Math.min(20, Math.floor(movesBeforeMate || 1)));
  const actualCount = Math.min(requested, winnerIndices.length);
  const targetIndex = winnerIndices[winnerIndices.length - actualCount]!;

  return {
    mode: 'solve-mate',
    playerColor: mate.winner,
    targetIndex,
    currentNodeId: nodeIdBefore(tree, targetIndex),
    status: 'playing',
    hintLevel: 0,
    wrongAttemptsOnMove: 0,
    mateMovesTotal: actualCount,
    mateMovesRemaining: actualCount,
    stats: { ...carryStats },
  };
}

/** Crée une session « Deviner les coups » sur une partie complète depuis startPly. */
export function createGuessGameSession(
  tree: GameTree,
  sideChoice: GuessSideChoice = 'winner',
  startPly = 0,
  initialStats: GuessStats = EMPTY_GUESS_STATS,
): GuessSession | null {
  const playerColor = resolveGuessSide(tree, sideChoice);
  const targetIndex = findNextIndexForColor(tree, startPly, playerColor);
  if (targetIndex < 0) return null;
  return {
    mode: 'guess-game',
    playerColor,
    targetIndex,
    currentNodeId: nodeIdBefore(tree, targetIndex),
    status: 'playing',
    hintLevel: 0,
    wrongAttemptsOnMove: 0,
    stats: { ...initialStats },
  };
}

/** Crée une session « Un coup au hasard » en tirant une position de milieu/fin de partie. */
export function createGuessSingleSession(
  tree: GameTree,
  rng: () => number = Math.random,
  carryStats: GuessStats = EMPTY_GUESS_STATS,
): GuessSession | null {
  const validIndices: number[] = [];
  for (let i = 0; i < tree.mainline.length; i++) {
    const n = tree.nodes[tree.mainline[i]!];
    if (n && !n.isNull && n.uci && n.color) validIndices.push(i);
  }
  if (validIndices.length === 0) return null;

  const minPos = validIndices.length >= 20 ? 12 : Math.floor(validIndices.length * 0.25);
  const pool = validIndices.slice(minPos);
  const picked = pool[Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)))]!;
  const targetNode = tree.nodes[tree.mainline[picked]!]!;

  return {
    mode: 'guess-single',
    playerColor: targetNode.color!,
    targetIndex: picked,
    currentNodeId: nodeIdBefore(tree, picked),
    status: 'playing',
    hintLevel: 0,
    wrongAttemptsOnMove: 0,
    stats: { ...carryStats },
  };
}

function advanceAfterMove(
  tree: GameTree,
  session: GuessSession,
  nextStats: GuessStats,
  resolvedSan: string,
  wasRevealed: boolean,
): GuessSession {
  const targetNodeId = tree.mainline[session.targetIndex]!;

  if (session.mode === 'guess-single') {
    return {
      ...session,
      currentNodeId: targetNodeId,
      status: wasRevealed ? 'revealed' : 'solved',
      hintLevel: 0,
      wrongAttemptsOnMove: 0,
      stats: nextStats,
      feedback: {
        kind: wasRevealed ? 'revealed' : 'correct',
        text: wasRevealed
          ? `Coup joué dans la partie : ${resolvedSan}.`
          : `Bravo ! ${resolvedSan} était bien le coup de la partie.`,
      },
    };
  }

  // Mode guess-game / solve-mate : saute automatiquement le coup adverse jusqu'au prochain coup du joueur
  const nextIdx = findNextIndexForColor(tree, session.targetIndex + 1, session.playerColor);
  if (nextIdx < 0) {
    const lastId = tree.mainline[tree.mainline.length - 1] ?? targetNodeId;
    if (session.mode === 'solve-mate') {
      return {
        ...session,
        currentNodeId: lastId,
        status: wasRevealed ? 'revealed' : 'solved',
        hintLevel: 0,
        wrongAttemptsOnMove: 0,
        mateMovesRemaining: 0,
        stats: nextStats,
        feedback: {
          kind: wasRevealed ? 'revealed' : 'done',
          text: wasRevealed
            ? `Mat révélé : ${resolvedSan}.`
            : `Échec et mat (${resolvedSan}) ! Bravo !`,
        },
      };
    }
    return {
      ...session,
      currentNodeId: lastId,
      status: 'solved',
      hintLevel: 0,
      wrongAttemptsOnMove: 0,
      stats: nextStats,
      feedback: {
        kind: 'done',
        text: `Partie terminée ! Précision : ${guessAccuracy(nextStats)} %.`,
      },
    };
  }

  if (session.mode === 'solve-mate') {
    const remaining = countRemainingMovesForColor(tree, nextIdx, session.playerColor);
    const plural = remaining > 1 ? 's' : '';
    return {
      ...session,
      targetIndex: nextIdx,
      currentNodeId: nodeIdBefore(tree, nextIdx),
      status: 'playing',
      hintLevel: 0,
      wrongAttemptsOnMove: 0,
      mateMovesRemaining: remaining,
      stats: nextStats,
      feedback: {
        kind: wasRevealed ? 'revealed' : 'correct',
        text: wasRevealed
          ? `Coup révélé : ${resolvedSan}. Encore ${remaining} coup${plural} avant le mat…`
          : `Exact (${resolvedSan}) ! Encore ${remaining} coup${plural} avant le mat…`,
      },
    };
  }

  return {
    ...session,
    targetIndex: nextIdx,
    currentNodeId: nodeIdBefore(tree, nextIdx),
    status: 'playing',
    hintLevel: 0,
    wrongAttemptsOnMove: 0,
    stats: nextStats,
    feedback: {
      kind: wasRevealed ? 'revealed' : 'correct',
      text: wasRevealed ? `Coup révélé : ${resolvedSan}. À vous !` : `Exact (${resolvedSan}) ! Coup suivant…`,
    },
  };
}

export function submitGuessMove(
  tree: GameTree,
  session: GuessSession,
  move: { from: string; to: string; promotion?: string },
): GuessSession {
  if (session.status !== 'playing') return session;
  const targetId = tree.mainline[session.targetIndex];
  const targetNode = targetId ? tree.nodes[targetId] : undefined;
  if (!targetNode?.uci) return session;

  const playedUci = move.from + move.to + (move.promotion ?? '');
  if (playedUci === targetNode.uci) {
    const clean = session.wrongAttemptsOnMove === 0 && session.hintLevel === 0;
    const nextStreak = session.stats.streak + 1;
    const nextStats: GuessStats = {
      total: session.stats.total + 1,
      firstTry: session.stats.firstTry + (clean ? 1 : 0),
      withRetry: session.stats.withRetry + (clean ? 0 : 1),
      revealed: session.stats.revealed,
      streak: nextStreak,
      bestStreak: Math.max(session.stats.bestStreak, nextStreak),
    };
    return advanceAfterMove(tree, session, nextStats, targetNode.san ?? playedUci, false);
  }

  // En mode solve-mate : tout coup légal infligeant directement échec et mat est accepté !
  if (session.mode === 'solve-mate') {
    const curNode = tree.nodes[session.currentNodeId] ?? tree.nodes.root;
    if (curNode) {
      try {
        const chess = new Chess(curNode.fen);
        const mv = chess.move({
          from: move.from,
          to: move.to,
          ...(move.promotion ? { promotion: move.promotion } : {}),
        });
        if (mv && chess.isCheckmate()) {
          const clean = session.wrongAttemptsOnMove === 0 && session.hintLevel === 0;
          const nextStreak = session.stats.streak + 1;
          const nextStats: GuessStats = {
            total: session.stats.total + 1,
            firstTry: session.stats.firstTry + (clean ? 1 : 0),
            withRetry: session.stats.withRetry + (clean ? 0 : 1),
            revealed: session.stats.revealed,
            streak: nextStreak,
            bestStreak: Math.max(session.stats.bestStreak, nextStreak),
          };
          return {
            ...session,
            status: 'solved',
            hintLevel: 0,
            wrongAttemptsOnMove: 0,
            mateMovesRemaining: 0,
            altMateFen: chess.fen(),
            altMateMove: { from: mv.from, to: mv.to, san: mv.san },
            stats: nextStats,
            feedback: {
              kind: 'done',
              text: `Échec et mat (${mv.san}) ! Mat alternatif trouvé !`,
            },
          };
        }
      } catch {
        // Coup non légal ou erreur de validation -> traité comme coup incorrect ci-dessous
      }
    }
  }

  return {
    ...session,
    wrongAttemptsOnMove: session.wrongAttemptsOnMove + 1,
    stats: { ...session.stats, streak: 0 },
    feedback: {
      kind: 'wrong',
      text: "Ce n'est pas le coup joué dans la partie — réessayez ou demandez un indice.",
    },
  };
}

/** Tolérance par défaut en perte de probabilité de gain (3,5 % ~= 0,25 à 0,30 pion). */
export const GUESS_ENGINE_WIN_LOSS_TOLERANCE = 3.5;

/**
 * Vérifie à partir de deux évaluations moteur (avant / après le coup alternatif du joueur)
 * si l'alternative proposée est de force équivalente au meilleur choix (<= 3,5 % de perte Win%).
 */
export function evaluateGuessAlternativeFromPlies(params: {
  playerColor: 'w' | 'b';
  evalBefore: PlyEval | null;
  evalAfter: PlyEval | null;
  maxWinLossPct?: number;
}): { accepted: boolean; winLossPct: number } {
  const { playerColor, evalBefore, evalAfter } = params;
  const maxLoss = params.maxWinLossPct ?? GUESS_ENGINE_WIN_LOSS_TOLERANCE;
  if (!evalBefore?.score || !evalAfter?.score) {
    return { accepted: false, winLossPct: 100 };
  }
  const winBefore = scoreToWinPercent(evalBefore.score, evalBefore.turn, playerColor);
  const winAfter = scoreToWinPercent(evalAfter.score, evalAfter.turn, playerColor);
  const winLossPct = Math.round(Math.max(0, winBefore - winAfter) * 10) / 10;
  return {
    accepted: winLossPct <= maxLoss,
    winLossPct,
  };
}

/**
 * Valide un coup alternatif fort trouvé par le joueur dans « Devine le coup du maître »,
 * conserve sa série et avance sur le coup historique du maître en expliquant les deux choix.
 */
export function acceptEngineAlternativeMove(
  tree: GameTree,
  session: GuessSession,
  playedSan: string,
  winLossPct: number,
): GuessSession {
  if (session.status !== 'playing') return session;
  const targetId = tree.mainline[session.targetIndex];
  const targetNode = targetId ? tree.nodes[targetId] : undefined;
  const masterSan = targetNode?.san ?? targetNode?.uci ?? '?';

  const clean = session.wrongAttemptsOnMove === 0 && session.hintLevel === 0;
  const nextStreak = session.stats.streak + 1;
  const nextStats: GuessStats = {
    total: session.stats.total + 1,
    firstTry: session.stats.firstTry + (clean ? 1 : 0),
    withRetry: session.stats.withRetry + (clean ? 0 : 1),
    revealed: session.stats.revealed,
    streak: nextStreak,
    bestStreak: Math.max(session.stats.bestStreak, nextStreak),
    altAccepted: (session.stats.altAccepted ?? 0) + 1,
  };

  const advanced = advanceAfterMove(tree, session, nextStats, masterSan, false);
  const lossNote = winLossPct <= 0.3 ? 'force égale' : `écart minime −${winLossPct}% Win`;
  return {
    ...advanced,
    feedback: {
      kind: advanced.status === 'solved' && session.mode === 'guess-game' ? 'done' : 'correct',
      text: `Alternative maître validée : ${playedSan} (${lossNote}) ! Dans la partie, le maître a joué ${masterSan} — suite sur ${masterSan}.`,
    },
  };
}

export function requestGuessHint(session: GuessSession): GuessSession {
  if (session.status !== 'playing') return session;
  const nextLevel = Math.min(2, session.hintLevel + 1) as 0 | 1 | 2;
  return { ...session, hintLevel: nextLevel };
}

export function revealGuessMove(tree: GameTree, session: GuessSession): GuessSession {
  if (session.status !== 'playing') return session;
  const targetId = tree.mainline[session.targetIndex];
  const targetNode = targetId ? tree.nodes[targetId] : undefined;
  if (!targetNode) return session;

  const nextStats: GuessStats = {
    total: session.stats.total + 1,
    firstTry: session.stats.firstTry,
    withRetry: session.stats.withRetry,
    revealed: session.stats.revealed + 1,
    streak: 0,
    bestStreak: session.stats.bestStreak,
  };
  return advanceAfterMove(tree, session, nextStats, targetNode.san ?? targetNode.uci ?? '?', true);
}

export function guessAccuracy(stats: GuessStats): number {
  if (stats.total <= 0) return 0;
  return Math.round(((stats.firstTry + stats.withRetry * 0.5) / stats.total) * 100);
}

export interface GuessBoardView {
  fen: string;
  turn: 'w' | 'b';
  orientation: 'w' | 'b';
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  interactive: boolean;
  humanSide: 'w' | 'b' | null;
  arrows: ArrowSpec[];
  hintSquare: string | null;
  legalTargets: (from: string) => string[];
  needsPromotion: (from: string, to: string) => boolean;
}

export function getGuessBoardView(tree: GameTree, session: GuessSession): GuessBoardView {
  const curNode = tree.nodes[session.currentNodeId] ?? tree.nodes.root!;
  const fen = session.altMateFen ?? curNode.fen;
  const turn: 'w' | 'b' = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const targetNode = tree.nodes[tree.mainline[session.targetIndex] ?? ''];

  const arrows: ArrowSpec[] = [];
  let hintSquare: string | null = null;
  if (session.status === 'playing' && targetNode?.from && targetNode?.to) {
    if (session.hintLevel >= 1) hintSquare = targetNode.from;
    if (session.hintLevel >= 2) {
      arrows.push({ from: targetNode.from, to: targetNode.to, rank: 0, label: targetNode.san });
    }
  }

  const interactive = session.status === 'playing';
  const lastMove = session.altMateMove
    ? { from: session.altMateMove.from, to: session.altMateMove.to }
    : (curNode.from && curNode.to ? { from: curNode.from, to: curNode.to } : null);
  return {
    fen,
    turn,
    orientation: session.playerColor,
    lastMove,
    inCheck: session.altMateFen ? true : curNode.inCheck,
    interactive,
    humanSide: interactive ? session.playerColor : null,
    arrows,
    hintSquare,
    legalTargets: (from: string) => {
      try {
        return new Chess(fen).moves({ verbose: true, square: from as never }).map((m) => m.to);
      } catch {
        return [];
      }
    },
    needsPromotion: (from: string, to: string) => {
      try {
        return new Chess(fen).moves({ verbose: true }).some((m) => m.from === from && m.to === to && Boolean(m.promotion));
      } catch {
        return false;
      }
    },
  };
}
