import { describe, expect, it } from 'vitest';
import type { PlyEval } from '@rcg/shared';
import { buildCoachMoveFeedback, classifyCoachMove } from '../src/domain/learn/coachAnalysis';

describe('coachAnalysis', () => {
  it('classifies opening moves from ply 1 without hiding mistakes as book', () => {
    expect(classifyCoachMove({ playedUci: 'e2e4', bestMoveUci: 'e2e4', cpLoss: 0, winLoss: 0, allowedMate: false })).toBe('best');
    expect(classifyCoachMove({ playedUci: 'g2g4', bestMoveUci: 'e2e4', cpLoss: 150, winLoss: 11, allowedMate: false })).toBe('mistake');
    expect(classifyCoachMove({ playedUci: 'f2f3', bestMoveUci: 'd2d4', cpLoss: 320, winLoss: 25, allowedMate: true })).toBe('blunder');
  });

  it('builds alternatives (MultiPV) and risk punishment for an opening blunder', () => {
    const fenBefore = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
    // Suppose White played 1.f3 e5 2.g4?? allowing Qh4#
    const fenStart = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
    const evalBefore: PlyEval = {
      ply: 0,
      turn: 'w',
      bestMove: 'e2e4',
      score: { kind: 'cp', value: -40 },
      lines: [
        { rank: 1, score: { kind: 'cp', value: -40 }, pv: ['e2e4', 'g8f6', 'b1c3'] },
        { rank: 2, score: { kind: 'cp', value: -55 }, pv: ['d2d4', 'e5d4', 'd1d4'] },
        { rank: 3, score: { kind: 'cp', value: -60 }, pv: ['b1c3', 'g8f6', 'e2e4'] },
      ],
    };
    const evalAfter: PlyEval = {
      ply: 1,
      turn: 'b',
      bestMove: 'd8h4',
      score: { kind: 'mate', value: 1 },
      lines: [
        { rank: 1, score: { kind: 'mate', value: 1 }, pv: ['d8h4'] },
      ],
    };

    const fb = buildCoachMoveFeedback({
      ply: 3,
      side: 'w',
      playedUci: 'g2g4',
      playedSan: 'g4',
      fenBefore: fenStart,
      fenAfter: fenBefore,
      evalBefore,
      evalAfter,
    });

    expect(fb.verdict).toBe('blunder');
    expect(fb.shouldPause).toBe(true);
    expect(fb.alternatives).toHaveLength(3);
    expect(fb.alternatives[0]?.san).toBe('e4');
    expect(fb.risks.length).toBeGreaterThan(0);
    expect(fb.risks[0]?.severity).toBe('critical');
    expect(fb.risks[0]?.pvSan?.[0]).toBe('Qh4#');
  });
});
