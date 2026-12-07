import { describe, expect, it } from 'vitest';
import type { LoadedGame } from '@rcg/shared';
import { buildGameTree } from '../src/domain/gameTree';
import {
  createGuessGameSession,
  createGuessSingleSession,
  createSolveMateSession,
  getGuessBoardView,
  guessAccuracy,
  isTreeEndingInCheckmate,
  requestGuessHint,
  revealGuessMove,
  submitGuessMove,
} from '../src/domain/guessMoveSession';

const SAMPLE_GAME: LoadedGame = {
  index: 0,
  summary: {
    index: 0,
    white: 'Morphy',
    black: 'Duke',
    event: 'Opera',
    site: 'Paris',
    date: '1858.11.02',
    round: '1',
    result: '1-0',
  },
  headers: { White: 'Morphy', Black: 'Duke', Result: '1-0' },
  moves: [
    { san: 'e4' },
    { san: 'e5' },
    { san: 'Nf3' },
    { san: 'd6' },
    { san: 'd4' },
    { san: 'Bg4' },
  ],
  result: '1-0',
};

describe('guessMoveSession', () => {
  it('runs a full guess-game session, auto-playing opponent moves and tracking accuracy', () => {
    const tree = buildGameTree(SAMPLE_GAME);
    let session = createGuessGameSession(tree, 'winner', 0)!;
    expect(session.playerColor).toBe('w');
    expect(session.targetIndex).toBe(0);

    // Wrong guess first
    session = submitGuessMove(tree, session, { from: 'd2', to: 'd4' });
    expect(session.wrongAttemptsOnMove).toBe(1);
    expect(session.feedback?.kind).toBe('wrong');

    // Correct 1. e4 -> auto-plays 1... e5 -> expects 2. Nf3 (index 2)
    session = submitGuessMove(tree, session, { from: 'e2', to: 'e4' });
    expect(session.targetIndex).toBe(2);
    expect(session.stats.withRetry).toBe(1);
    expect(session.stats.streak).toBe(1);

    // Hint level 1 + 2 on 2. Nf3
    session = requestGuessHint(session);
    expect(getGuessBoardView(tree, session).hintSquare).toBe('g1');
    session = requestGuessHint(session);
    expect(getGuessBoardView(tree, session).arrows).toHaveLength(1);

    // Reveal 2. Nf3 -> auto-plays 2... d6 -> expects 3. d4 (index 4)
    session = revealGuessMove(tree, session);
    expect(session.targetIndex).toBe(4);
    expect(session.stats.revealed).toBe(1);
    expect(session.stats.streak).toBe(0);

    // Correct 3. d4 -> game finishes
    session = submitGuessMove(tree, session, { from: 'd2', to: 'd4' });
    expect(session.status).toBe('solved');
    expect(session.stats.firstTry).toBe(1);
    expect(guessAccuracy(session.stats)).toBe(50);
  });

  it('runs a guess-single session on a random position and solves on correct move', () => {
    const tree = buildGameTree(SAMPLE_GAME);
    const session = createGuessSingleSession(tree, () => 0.5)!;
    expect(session.mode).toBe('guess-single');
    const targetNode = tree.nodes[tree.mainline[session.targetIndex]!]!;
    expect(session.playerColor).toBe(targetNode.color);

    const solved = submitGuessMove(tree, session, { from: targetNode.from!, to: targetNode.to! });
    expect(solved.status).toBe('solved');
    expect(solved.currentNodeId).toBe(targetNode.id);
    expect(solved.stats.firstTry).toBe(1);
  });

  it('creates and solves a solve-mate session N moves before checkmate from winner side', () => {
    // Scholar's Mate : 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6 4.Qxf7# (4 coups blancs)
    const scholarsMate: LoadedGame = {
      index: 1,
      summary: {
        index: 1,
        white: 'White',
        black: 'Black',
        event: 'Club',
        site: 'Paris',
        date: '2026.01.01',
        round: '1',
        result: '1-0',
      },
      headers: { White: 'White', Black: 'Black', Result: '1-0' },
      moves: [
        { san: 'e4' }, { san: 'e5' },
        { san: 'Qh5' }, { san: 'Nc6' },
        { san: 'Bc4' }, { san: 'Nf6' },
        { san: 'Qxf7#' },
      ],
      result: '1-0',
    };
    const tree = buildGameTree(scholarsMate);
    expect(isTreeEndingInCheckmate(tree)).toEqual({ isMate: true, winner: 'w' });

    // Mat en 1 : doit attendre 4.Qxf7# (index 6)
    const s1 = createSolveMateSession(tree, 1)!;
    expect(s1.playerColor).toBe('w');
    expect(s1.targetIndex).toBe(6);
    expect(s1.mateMovesTotal).toBe(1);
    expect(s1.mateMovesRemaining).toBe(1);

    const solved1 = submitGuessMove(tree, s1, { from: 'h5', to: 'f7' });
    expect(solved1.status).toBe('solved');
    expect(solved1.mateMovesRemaining).toBe(0);

    // Mat en 2 : doit attendre 3.Bc4 (index 4), auto-joue 3...Nf6, puis attend 4.Qxf7# (index 6)
    let s2 = createSolveMateSession(tree, 2)!;
    expect(s2.targetIndex).toBe(4);
    expect(s2.mateMovesRemaining).toBe(2);
    s2 = submitGuessMove(tree, s2, { from: 'f1', to: 'c4' });
    expect(s2.status).toBe('playing');
    expect(s2.targetIndex).toBe(6);
    expect(s2.mateMovesRemaining).toBe(1);
    s2 = submitGuessMove(tree, s2, { from: 'h5', to: 'f7' });
    expect(s2.status).toBe('solved');
    expect(s2.mateMovesRemaining).toBe(0);

    // Partie non terminée par mat -> null
    expect(createSolveMateSession(buildGameTree(SAMPLE_GAME), 1)).toBeNull();
  });

  it('accepts an alternative immediate checkmate in solve-mate mode', () => {
    // Position avec 2 mats en 1 possibles pour les Blancs : Re8# ou Rd8# (FEN custom)
    const dualMate: LoadedGame = {
      index: 2,
      summary: {
        index: 2,
        white: 'W',
        black: 'B',
        event: 'Test',
        site: 'Test',
        date: '2026.01.01',
        round: '1',
        result: '1-0',
      },
      headers: { White: 'W', Black: 'B', Result: '1-0' },
      startFen: '6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
      moves: [{ san: 'Re8#' }],
      result: '1-0',
    };
    const tree = buildGameTree(dualMate);
    const session = createSolveMateSession(tree, 1)!;
    // Le joueur joue Rd8# au lieu de Re8# -> mat alternatif accepté !
    const solved = submitGuessMove(tree, session, { from: 'd1', to: 'd8' });
    expect(solved.status).toBe('solved');
    expect(solved.altMateMove?.san).toBe('Rd8#');
    expect(getGuessBoardView(tree, solved).lastMove).toEqual({ from: 'd1', to: 'd8' });
  });
});
