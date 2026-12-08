import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { LoadedGame } from '@rcg/shared';
import {
  classifyScoreToVerdict,
  CURATED_JUDGE_POSITIONS,
  extractJudgePositionFromLoadedGame,
  scoreJudgeAttempt,
} from '../src/domain/learn/positionJudge';

describe('positionJudge', () => {
  it('classifies centipawn and mate scores from White perspective', () => {
    expect(classifyScoreToVerdict({ kind: 'cp', value: 300 }, 'w')).toBe('white-winning');
    expect(classifyScoreToVerdict({ kind: 'cp', value: 120 }, 'w')).toBe('white-better');
    expect(classifyScoreToVerdict({ kind: 'cp', value: 20 }, 'w')).toBe('equal');
    // Score positif côté trait noir = avantage Noir
    expect(classifyScoreToVerdict({ kind: 'cp', value: 140 }, 'b')).toBe('black-better');
    expect(classifyScoreToVerdict({ kind: 'mate', value: 3 }, 'b')).toBe('black-winning');
    expect(classifyScoreToVerdict({ kind: 'mate', value: -2 }, 'b')).toBe('white-winning');
  });

  it('scores user verdict attempts accurately', () => {
    expect(scoreJudgeAttempt('equal', 'equal')).toBe('exact');
    expect(scoreJudgeAttempt('white-better', 'equal')).toBe('close');
    expect(scoreJudgeAttempt('white-winning', 'black-better')).toBe('miss');
  });

  it('validates all curated judge positions with chess.js', () => {
    expect(CURATED_JUDGE_POSITIONS.length).toBeGreaterThanOrEqual(10);
    for (const pos of CURATED_JUDGE_POSITIONS) {
      const chess = new Chess(pos.fen);
      expect(chess.isGameOver(), `Position already over: ${pos.id}`).toBe(false);
      expect(chess.turn()).toBe(pos.orientation);
    }
  });

  it('extracts a valid middlegame position from a loaded database game', () => {
    const sampleMoves = [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7',
      'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5', 'Bc2', 'c5',
      'd4', 'Qc7', 'Nbd2', 'cxd4', 'cxd4', 'Nc6', 'Nb3', 'a5', 'Be3', 'a4',
    ].map((san) => ({ san }));

    const loaded: LoadedGame = {
      index: 42,
      summary: {
        index: 42,
        white: 'Karpov, A',
        black: 'Kasparov, G',
        whiteElo: 2700,
        blackElo: 2715,
        event: 'WCh',
        site: 'Moscow',
        date: '1984.10.01',
        round: '1',
        result: '1/2-1/2',
        eco: 'C92',
        plyCount: sampleMoves.length,
      },
      headers: {},
      moves: sampleMoves,
      result: '1/2-1/2',
    };

    const extracted = extractJudgePositionFromLoadedGame(loaded, 0.5);
    expect(extracted).not.toBeNull();
    expect(extracted?.source).toBe('si5');
    expect(extracted?.gameIndex).toBe(42);
    expect(extracted?.masterMoveSan).toBeTruthy();
    const chess = new Chess(extracted!.fen);
    expect(chess.isGameOver()).toBe(false);
  });
});
