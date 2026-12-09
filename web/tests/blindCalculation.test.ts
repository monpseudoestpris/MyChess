import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { PlyEval } from '@rcg/shared';
import {
  CALCULATION_STUDIES,
  buildCalculationBoardOverlay,
  buildVirtualPosition,
  gradeBlindCalculation,
  replayImaginedPlies,
  resolveVirtualMoveInput,
} from '../src/domain/learn/blindCalculation';

describe('blindCalculation domain (Pack D-T1)', () => {
  it('verifies all 12 curated calculation studies have valid FENs and legal reference lines', () => {
    expect(CALCULATION_STUDIES.length).toBe(12);
    for (const study of CALCULATION_STUDIES) {
      const chess = new Chess(study.fen);
      expect(chess.isGameOver()).toBe(false);
      const replayed = replayImaginedPlies(study.fen, study.referenceLineUci);
      expect(replayed.length).toBeGreaterThanOrEqual(1);
      // Si le 1er coup mat immédiatement (ex: Txd8#), la ligne s'arrête légalement
      const finalSnap = buildVirtualPosition(study.fen, study.referenceLineUci);
      if (!finalSnap.isCheckmate) {
        expect(replayed.length).toBe(study.referenceLineUci.length);
      }
    }
  });

  it('resolves virtual SAN (English & French piece letters) and builds numbered frozen-board arrows', () => {
    const study = CALCULATION_STUDIES.find((s) => s.id === 'real-greek-gift')!;
    const m1 = resolveVirtualMoveInput(study.fen, [], 'Fxh7+');
    expect(m1?.uci).toBe('d3h7');
    const m2 = resolveVirtualMoveInput(study.fen, ['d3h7'], 'Kxh7');
    expect(m2?.uci).toBe('g8h7');
    const m3 = resolveVirtualMoveInput(study.fen, ['d3h7', 'g8h7'], 'Cg5+');
    expect(m3?.uci).toBe('f3g5');

    const plies = replayImaginedPlies(study.fen, ['d3h7', 'g8h7', 'f3g5']);
    const overlay = buildCalculationBoardOverlay(study.fen, ['d3h7', 'h2h4'], plies, 'w');
    expect(overlay.arrows).toHaveLength(3);
    expect(overlay.arrows[0]?.label).toContain('#1');
    expect(overlay.arrows[1]?.tone).toBe('danger');
    expect(overlay.arrows[2]?.label).toContain('#3');
    expect(overlay.squareHighlights.some((h) => h.badge === '#3')).toBe(true);
  });

  it('detects hope-chess when user imagines a cooperative opponent defense instead of best resistance', () => {
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4';
    // Black plays 1...d5 (best), imagines White plays 2.Bb3?! (soft reply) instead of 2.exd5!, then 2...Nxe4
    const plies = replayImaginedPlies(fen, ['d7d5', 'c4b3', 'f6e4']);
    const evals = new Map<number, PlyEval>([
      [
        0,
        {
          ply: 0,
          turn: 'b',
          bestMove: 'd7d5',
          score: { kind: 'cp', value: 10 },
          lines: [{ rank: 1, score: { kind: 'cp', value: 10 }, pv: ['d7d5', 'e4d5', 'c6a5'] }],
        },
      ],
      [
        1,
        {
          ply: 1,
          turn: 'w',
          bestMove: 'e4d5',
          score: { kind: 'cp', value: -10 },
          lines: [{ rank: 1, score: { kind: 'cp', value: -10 }, pv: ['e4d5', 'c6a5'] }],
        },
      ],
      [
        2,
        {
          ply: 2,
          turn: 'b',
          bestMove: 'f6e4',
          // After weak 2.Bb3?!, Black jumps to +180cp => White lost ~17% Win!
          score: { kind: 'cp', value: 180 },
          lines: [{ rank: 1, score: { kind: 'cp', value: 180 }, pv: ['f6e4'] }],
        },
      ],
      [
        3,
        {
          ply: 3,
          turn: 'w',
          bestMove: 'g5e4',
          score: { kind: 'cp', value: -180 },
          lines: [{ rank: 1, score: { kind: 'cp', value: -180 }, pv: ['g5e4'] }],
        },
      ],
    ]);

    const grade = gradeBlindCalculation({
      startFen: fen,
      playerColor: 'b',
      candidateUcis: ['d7d5', 'f8c5'],
      imaginedPlies: plies,
      plyEvals: evals,
    });

    expect(grade.candidateHit).toBe(true);
    expect(grade.verdict).toBe('hope-chess');
    expect(grade.plies[1]?.verdict).toBe('soft-reply');
  });
});
