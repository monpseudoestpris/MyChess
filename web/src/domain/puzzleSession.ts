import type { LichessPuzzle } from '@rcg/shared';
import {
  fenAt, gotoPly, newGame, playUci, statusAt, turnAt,
  type GameState,
} from './chessGame';
import type { ArrowSpec } from '../components/board/boardTypes';

export type PuzzleSessionStatus = 'intro' | 'playing' | 'replying' | 'wrong' | 'solved' | 'failed';

export interface PuzzleSessionState {
  readonly puzzle: LichessPuzzle;
  readonly game: GameState;
  /** Couleur jouée par l'utilisateur (trait après moves[0]). */
  readonly playerColor: 'w' | 'b';
  /** Index du prochain coup attendu dans puzzle.moves. */
  readonly moveIndex: number;
  readonly status: PuzzleSessionStatus;
  readonly mistakes: number;
  /** 0 = aucun indice, 1 = pièce à bouger (case source), 2 = coup complet (flèche). */
  readonly hintLevel: 0 | 1 | 2;
  readonly usedHint: boolean;
  readonly lastWrongSan?: string;
}

/** Initialise un puzzle sur sa FEN de départ avant le coup d'amorce adverse (moves[0]). */
export function createPuzzleSession(puzzle: LichessPuzzle): PuzzleSessionState {
  const base = newGame(puzzle.fen);
  const afterIntro = playUci(base, puzzle.moves[0] ?? '');
  const playerColor = afterIntro ? turnAt(afterIntro) : (turnAt(base) === 'w' ? 'b' : 'w');
  return {
    puzzle,
    game: base,
    playerColor,
    moveIndex: 0,
    status: 'intro',
    mistakes: 0,
    hintLevel: 0,
    usedHint: false,
  };
}

/** Joue le coup d'amorce adverse (moves[0]) et rend la main au joueur. */
export function applyIntroMove(session: PuzzleSessionState): PuzzleSessionState {
  if (session.status !== 'intro') return session;
  const introUci = session.puzzle.moves[0];
  if (!introUci) return { ...session, status: 'failed' };
  const nextGame = playUci(session.game, introUci);
  if (!nextGame) return { ...session, status: 'failed' };
  return {
    ...session,
    game: nextGame,
    playerColor: turnAt(nextGame),
    moveIndex: 1,
    status: 'playing',
  };
}

/** Valide un coup proposé par le joueur. Accepte le coup exact ou tout mat immédiat légal (règle Lichess). */
export function submitPuzzleMove(session: PuzzleSessionState, uci: string): PuzzleSessionState {
  if (session.status !== 'playing' && session.status !== 'wrong') return session;
  // Revenir à la position live si l'utilisateur feuilletait l'historique
  const liveGame = gotoPly(session.game, session.game.moves.length);
  const expected = session.puzzle.moves[session.moveIndex];
  if (!expected) return session;

  const candidate = playUci(liveGame, uci);
  if (!candidate) return session;

  const isExact = uci === expected;
  const isAlternateMate = !isExact && statusAt(candidate).reason === 'checkmate';

  if (isExact || isAlternateMate) {
    const nextIndex = session.moveIndex + 1;
    const isFinished = isAlternateMate || nextIndex >= session.puzzle.moves.length;
    return {
      ...session,
      game: candidate,
      moveIndex: nextIndex,
      status: isFinished ? 'solved' : 'replying',
      hintLevel: 0,
      lastWrongSan: undefined,
    };
  }

  const playedSan = candidate.moves[candidate.moves.length - 1]?.san ?? uci;
  return {
    ...session,
    game: liveGame,
    status: 'wrong',
    mistakes: session.mistakes + 1,
    lastWrongSan: playedSan,
  };
}

/** Joue la réponse automatique de l'adversaire après un bon coup du joueur. */
export function applyOpponentReply(session: PuzzleSessionState): PuzzleSessionState {
  if (session.status !== 'replying') return session;
  const replyUci = session.puzzle.moves[session.moveIndex];
  if (!replyUci) return { ...session, status: 'solved' };
  const nextGame = playUci(session.game, replyUci);
  if (!nextGame) return { ...session, status: 'solved' };
  const nextIndex = session.moveIndex + 1;
  return {
    ...session,
    game: nextGame,
    moveIndex: nextIndex,
    status: nextIndex >= session.puzzle.moves.length ? 'solved' : 'playing',
  };
}

/** Incrémente le niveau d'indice (1 = case de départ, 2 = flèche du coup attendu). */
export function requestPuzzleHint(session: PuzzleSessionState): PuzzleSessionState {
  if (session.status !== 'playing' && session.status !== 'wrong') return session;
  const nextLevel: 0 | 1 | 2 = session.hintLevel === 0 ? 1 : 2;
  return {
    ...session,
    hintLevel: nextLevel,
    usedHint: true,
  };
}

/** Révèle la solution complète en jouant les coups restants et marque le puzzle comme échoué. */
export function revealPuzzleSolution(session: PuzzleSessionState): PuzzleSessionState {
  if (session.status === 'solved' || session.status === 'failed') return session;
  let g = gotoPly(session.game, session.game.moves.length);
  let idx = session.moveIndex;
  while (idx < session.puzzle.moves.length) {
    const next = playUci(g, session.puzzle.moves[idx] as string);
    if (!next) break;
    g = next;
    idx += 1;
  }
  return {
    ...session,
    game: g,
    moveIndex: idx,
    status: 'failed',
    hintLevel: 0,
    usedHint: true,
    lastWrongSan: undefined,
  };
}

/** Flèches d'indice à afficher sur le plateau (niveau 2) ; niveau 1 renvoie le nom de la case source via getHintSquare. */
export function getPuzzleHintArrows(session: PuzzleSessionState): ArrowSpec[] {
  if (session.hintLevel < 2) return [];
  if (session.status !== 'playing' && session.status !== 'wrong') return [];
  const expected = session.puzzle.moves[session.moveIndex];
  if (!expected || expected.length < 4) return [];
  return [{ from: expected.slice(0, 2), to: expected.slice(2, 4), rank: 0 }];
}

export function getPuzzleHintSquare(session: PuzzleSessionState): string | null {
  if (session.hintLevel < 1) return null;
  if (session.status !== 'playing' && session.status !== 'wrong') return null;
  const expected = session.puzzle.moves[session.moveIndex];
  return expected && expected.length >= 2 ? expected.slice(0, 2) : null;
}

export function puzzleCurrentFen(session: PuzzleSessionState): string {
  return fenAt(session.game);
}
