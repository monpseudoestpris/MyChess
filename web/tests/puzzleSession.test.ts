import { describe, expect, it } from 'vitest';
import type { LichessPuzzle } from '@rcg/shared';
import {
  applyIntroMove,
  applyOpponentReply,
  createPuzzleSession,
  getPuzzleHintArrows,
  getPuzzleHintSquare,
  requestPuzzleHint,
  revealPuzzleSolution,
  submitPuzzleMove,
} from '../src/domain/puzzleSession';

const MATE_IN_1: LichessPuzzle = {
  id: 'pz-mate1',
  fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1',
  moves: ['g8f8', 'd1d8'],
  rating: 900,
  ratingDeviation: 60,
  popularity: 98,
  nbPlays: 1000,
  themes: ['mate', 'mateIn1', 'backRankMate'],
};

const TWO_MOVE_PUZZLE: LichessPuzzle = {
  id: 'pz-2moves',
  fen: '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
  moves: ['d3d6', 'f8d8', 'd6d8', 'f6d8'],
  rating: 1511,
  ratingDeviation: 74,
  popularity: 96,
  nbPlays: 24500,
  themes: ['advantage', 'endgame', 'short'],
};

describe('puzzleSession', () => {
  it('joue le coup d amorce, valide un mat en 1 et résout le puzzle', () => {
    const s0 = createPuzzleSession(MATE_IN_1);
    expect(s0.status).toBe('intro');
    expect(s0.playerColor).toBe('w');

    const s1 = applyIntroMove(s0);
    expect(s1.status).toBe('playing');
    expect(s1.moveIndex).toBe(1);
    expect(s1.game.moves).toHaveLength(1);

    // Mauvais coup : incrémente mistakes sans modifier la position
    const wrong = submitPuzzleMove(s1, 'g2g3');
    expect(wrong.status).toBe('wrong');
    expect(wrong.mistakes).toBe(1);
    expect(wrong.lastWrongSan).toBe('g3');
    expect(wrong.game.moves).toHaveLength(1);

    // Bon coup : résout immédiatement
    const solved = submitPuzzleMove(wrong, 'd1d8');
    expect(solved.status).toBe('solved');
    expect(solved.mistakes).toBe(1);
    expect(solved.game.moves).toHaveLength(2);
  });

  it('gère un puzzle multi-coups avec réponse automatique adverse', () => {
    let s = applyIntroMove(createPuzzleSession(TWO_MOVE_PUZZLE));
    expect(s.playerColor).toBe('b');

    s = submitPuzzleMove(s, 'f8d8');
    expect(s.status).toBe('replying');
    expect(s.moveIndex).toBe(2);

    s = applyOpponentReply(s);
    expect(s.status).toBe('playing');
    expect(s.moveIndex).toBe(3);

    s = submitPuzzleMove(s, 'f6d8');
    expect(s.status).toBe('solved');
    expect(s.game.moves).toHaveLength(4);
  });

  it('accepte un mat alternatif légal même si différent du coup UCI de référence', () => {
    const altMate: LichessPuzzle = {
      id: 'pz-alt-mate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 b - - 0 1',
      moves: ['g8h8', 'd1d8'],
      rating: 800,
      ratingDeviation: 50,
      popularity: 95,
      nbPlays: 500,
      themes: ['mateIn1'],
    };
    const s = applyIntroMove(createPuzzleSession(altMate));
    const solved = submitPuzzleMove(s, 'a1a8');
    expect(solved.status).toBe('solved');
  });

  it('fournit les indices progressifs et révèle la solution complète', () => {
    let s = applyIntroMove(createPuzzleSession(TWO_MOVE_PUZZLE));
    expect(getPuzzleHintSquare(s)).toBeNull();
    expect(getPuzzleHintArrows(s)).toEqual([]);

    s = requestPuzzleHint(s);
    expect(s.hintLevel).toBe(1);
    expect(s.usedHint).toBe(true);
    expect(getPuzzleHintSquare(s)).toBe('f8');
    expect(getPuzzleHintArrows(s)).toEqual([]);

    s = requestPuzzleHint(s);
    expect(s.hintLevel).toBe(2);
    expect(getPuzzleHintArrows(s)).toEqual([{ from: 'f8', to: 'd8', rank: 0 }]);

    const revealed = revealPuzzleSolution(s);
    expect(revealed.status).toBe('failed');
    expect(revealed.game.moves).toHaveLength(4);
  });
});
